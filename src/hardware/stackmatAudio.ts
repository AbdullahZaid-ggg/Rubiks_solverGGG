/**
 * Ultra-Low-Latency Direct Audio-Jack Stackmat Timer Decoder (Gen2 / Gen3 / Gen4 / Gen5)
 *
 * - Uses Web Audio `AudioWorkletNode` (128-sample hardware quantum = ~2.67ms at 48kHz)
 *   running off the main thread for ZERO clicks, ZERO noise, and ZERO speaker output.
 * - Falls back automatically to a 0-gain muted ScriptProcessorNode(256) if AudioWorklet is unavailable.
 * - Decodes both Left/Right channels and both normal/inverted RS-232 polarity simultaneously.
 */

export type StackmatStatusCode =
  | 'I' // Idle / Reset
  | 'A' // Ready (both hands on pads, green light)
  | ' ' // Running
  | 'S' // Stopped
  | 'L' // Left hand on pad
  | 'R' // Right hand on pad
  | 'C' // Both hands on pad (arming)
  | '?';

export type StackmatConnectionState =
  | 'disconnected'
  | 'listening_no_signal'
  | 'cable_locked';

export interface StackmatPacket {
  status: StackmatStatusCode;
  timeMs: number;
  running: boolean;
  ready: boolean;
  leftHand: boolean;
  rightHand: boolean;
  generation: 'Gen3' | 'Gen4/5';
  polarity: 'normal' | 'inverted';
  rawText: string;
}

export interface StackmatTelemetry {
  state: StackmatConnectionState;
  rms: number;
  packetsPerSec: number;
  latencyMs: number;
  activeDeviceLabel: string;
  activeDeviceRole: 'main_mic' | 'external_cable' | 'stereo_mix' | 'unknown';
  generation?: 'Gen3' | 'Gen4/5';
  polarity?: 'normal' | 'inverted';
}

export interface ClassifiedAudioInput {
  deviceId: string;
  label: string;
  role: 'main_mic' | 'external_cable' | 'stereo_mix' | 'unknown';
  tag: string;
}

export interface StackmatCallbacks {
  onPacket: (packet: StackmatPacket) => void;
  onTelemetry: (telemetry: StackmatTelemetry) => void;
  onDevicesChanged?: (devices: ClassifiedAudioInput[]) => void;
  onError: (message: string) => void;
}

const VALID_HEADERS = new Set(['I', 'A', ' ', 'S', 'L', 'R', 'C']);

// Inline AudioWorklet processor: captures raw 128-sample input blocks silently (never writes to output!)
const WORKLET_CODE = `
class StackmatCaptureProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const input = inputs[0];
    if (input && input.length > 0 && input[0] && input[0].length > 0) {
      const ch0 = new Float32Array(input[0]);
      const ch1 = input.length > 1 && input[1] ? new Float32Array(input[1]) : null;
      if (ch1) {
        this.port.postMessage({ ch0, ch1 }, [ch0.buffer, ch1.buffer]);
      } else {
        this.port.postMessage({ ch0, ch1: null }, [ch0.buffer]);
      }
    }
    return true;
  }
}
registerProcessor('stackmat-capture-processor', StackmatCaptureProcessor);
`;

export function classifyAudioInput(device: MediaDeviceInfo, index: number): ClassifiedAudioInput {
  const rawLabel = device.label?.trim() || `Audio Input #${index + 1}`;
  const lower = rawLabel.toLowerCase();

  if (lower.includes('stereo mix') || lower.includes('what u hear') || lower.includes('wave out')) {
    return {
      deviceId: device.deviceId,
      label: rawLabel,
      role: 'stereo_mix',
      tag: 'Stereo Mix',
    };
  }

  const isInternal =
    lower.includes('array') ||
    lower.includes('internal') ||
    lower.includes('built-in') ||
    lower.includes('integrated') ||
    lower.includes('intel smart sound') ||
    lower.includes('amd audio');

  const isExternal =
    lower.includes('jack') ||
    lower.includes('headset') ||
    lower.includes('external') ||
    lower.includes('line in') ||
    lower.includes('line-in') ||
    lower.includes('mic in') ||
    lower.includes('front mic') ||
    lower.includes('usb') ||
    lower.includes('aux') ||
    (lower.includes('microphone') && !isInternal);

  if (isExternal && !isInternal) {
    return {
      deviceId: device.deviceId,
      label: rawLabel,
      role: 'external_cable',
      tag: '3.5mm Jack / Stackmat Cable',
    };
  }

  if (isInternal) {
    return {
      deviceId: device.deviceId,
      label: rawLabel,
      role: 'main_mic',
      tag: 'Laptop Main Mic',
    };
  }

  return {
    deviceId: device.deviceId,
    label: rawLabel,
    role: 'unknown',
    tag: 'Audio Input',
  };
}

class UartChannelDecoder {
  private bitBuffer: number[] = [];
  private byteBuffer: number[] = [];
  private lastBit = 0;
  private sampleAccum = 0;
  readonly polarity: 'normal' | 'inverted';

  constructor(polarity: 'normal' | 'inverted') {
    this.polarity = polarity;
  }

  reset(): void {
    this.bitBuffer = [];
    this.byteBuffer = [];
    this.lastBit = 0;
    this.sampleAccum = 0;
  }

  feedSample(sample: number, threshold: number, samplesPerBit: number): StackmatPacket | null {
    const val = this.polarity === 'inverted' ? -sample : sample;
    const bit = val > threshold ? 1 : val < -threshold ? 0 : this.lastBit;
    let decoded: StackmatPacket | null = null;

    if (bit !== this.lastBit) {
      if (this.sampleAccum > samplesPerBit * 0.3) {
        const count = Math.round(this.sampleAccum / samplesPerBit);
        for (let b = 0; b < Math.min(count, 16); b++) {
          const pkt = this.pushBit(this.lastBit);
          if (pkt) decoded = pkt;
        }
        this.sampleAccum = 0;
      }
      this.lastBit = bit;
    }

    this.sampleAccum++;
    if (this.sampleAccum >= samplesPerBit * 12) {
      for (let b = 0; b < 10; b++) {
        const pkt = this.pushBit(this.lastBit);
        if (pkt) decoded = pkt;
      }
      this.sampleAccum = 0;
    }

    return decoded;
  }

  private pushBit(bit: number): StackmatPacket | null {
    this.bitBuffer.push(bit);
    if (this.bitBuffer.length > 10) {
      this.bitBuffer.shift();
    }

    if (this.bitBuffer.length === 10 && this.bitBuffer[0] === 0 && this.bitBuffer[9] === 1) {
      let byte = 0;
      for (let i = 0; i < 8; i++) {
        byte |= this.bitBuffer[1 + i] << i;
      }
      this.bitBuffer = [];
      return this.pushByte(byte);
    }
    return null;
  }

  private pushByte(byte: number): StackmatPacket | null {
    this.byteBuffer.push(byte);
    if (this.byteBuffer.length > 10) {
      this.byteBuffer.shift();
    }

    const len = this.byteBuffer.length;
    const end2 = len >= 2 ? this.byteBuffer[len - 2] : 0;
    const end1 = len >= 1 ? this.byteBuffer[len - 1] : 0;
    const isTerminator =
      (end2 === 0x0a && end1 === 0x0d) || (end2 === 0x0d && end1 === 0x0a);

    if (len >= 9 && isTerminator) {
      if (len === 10) {
        const p6 = this.tryParsePacket(this.byteBuffer, 6);
        if (p6) {
          this.byteBuffer = [];
          return p6;
        }
      }
      const p5 = this.tryParsePacket(this.byteBuffer.slice(len - 9), 5);
      if (p5) {
        this.byteBuffer = [];
        return p5;
      }
    }
    return null;
  }

  private tryParsePacket(bytes: number[], digitCount: 5 | 6): StackmatPacket | null {
    const header = String.fromCharCode(bytes[0]) as StackmatStatusCode;
    if (!VALID_HEADERS.has(header)) return null;

    const digits: number[] = [];
    let digitSum = 0;
    for (let i = 1; i <= digitCount; i++) {
      const d = bytes[i] - 48;
      if (d < 0 || d > 9) return null;
      digits.push(d);
      digitSum += d;
    }

    const checksum = bytes[1 + digitCount];
    if (checksum !== digitSum + 64) return null;

    const minutes = digits[0];
    const seconds = digits[1] * 10 + digits[2];
    const ms =
      digitCount === 6
        ? digits[3] * 100 + digits[4] * 10 + digits[5]
        : digits[3] * 100 + digits[4] * 10;

    return {
      status: header,
      timeMs: minutes * 60000 + seconds * 1000 + ms,
      running: header === ' ',
      ready: header === 'A',
      leftHand: header === 'L' || header === 'C' || header === 'A',
      rightHand: header === 'R' || header === 'C' || header === 'A',
      generation: digitCount === 6 ? 'Gen4/5' : 'Gen3',
      polarity: this.polarity,
      rawText: `${header}${digits.join('')}`,
    };
  }
}

export class StackmatAudioDriver {
  private audioCtx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private processor: ScriptProcessorNode | null = null;
  private muteGain: GainNode | null = null;
  private workletUrl: string | null = null;
  private callbacks: StackmatCallbacks;

  private normalDecoder = new UartChannelDecoder('normal');
  private invertedDecoder = new UartChannelDecoder('inverted');
  private agcPeak = 0.03;
  private samplesPerBit = 40;
  private latencyMs = 2.7;
  private isConnecting = false;

  private activeDeviceLabel = '';
  private activeDeviceRole: 'main_mic' | 'external_cable' | 'stereo_mix' | 'unknown' = 'unknown';
  private packetTimestamps: number[] = [];
  private lastValidPacketAt = 0;
  private lastGeneration: 'Gen3' | 'Gen4/5' | undefined;
  private lastPolarity: 'normal' | 'inverted' | undefined;
  private lastTelemetryEmit = 0;

  private simTimer: number | null = null;
  private deviceChangeHandler: (() => void) | null = null;

  constructor(callbacks: StackmatCallbacks) {
    this.callbacks = callbacks;
  }

  async listInputDevices(): Promise<ClassifiedAudioInput[]> {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'audioinput')
      .map((d, idx) => classifyAudioInput(d, idx));
  }

  async connect(deviceId?: string): Promise<void> {
    if (this.isConnecting) return;
    this.isConnecting = true;
    this.disconnect();

    if (!navigator.mediaDevices?.getUserMedia) {
      this.isConnecting = false;
      this.callbacks.onError('Web Audio microphone access is not supported in this browser.');
      return;
    }

    try {
      const audioConstraints: MediaTrackConstraints = {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      };
      if (deviceId) {
        audioConstraints.deviceId = { exact: deviceId };
      }

      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: audioConstraints,
        video: false,
      });

      const track = this.stream.getAudioTracks()[0];
      const devices = await this.listInputDevices();
      this.callbacks.onDevicesChanged?.(devices);

      const matched = devices.find(
        (d) =>
          (deviceId && d.deviceId === deviceId) ||
          d.deviceId === track?.getSettings().deviceId ||
          (track?.label && d.label === track.label)
      );
      this.activeDeviceLabel = matched?.label || track?.label || 'Default Audio Input';
      this.activeDeviceRole = matched?.role || 'unknown';

      this.audioCtx = new AudioContext({ latencyHint: 'interactive' });
      if (this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume();
      }
      this.samplesPerBit = this.audioCtx.sampleRate / 1200;
      this.source = this.audioCtx.createMediaStreamSource(this.stream);

      // Prefer 128-sample AudioWorklet (~2.67ms @ 48kHz): completely silent, zero output, zero clicks!
      let workletReady = false;
      if (this.audioCtx.audioWorklet) {
        try {
          const blob = new Blob([WORKLET_CODE], { type: 'application/javascript' });
          this.workletUrl = URL.createObjectURL(blob);
          await this.audioCtx.audioWorklet.addModule(this.workletUrl);
          this.workletNode = new AudioWorkletNode(this.audioCtx, 'stackmat-capture-processor', {
            numberOfInputs: 1,
            numberOfOutputs: 0,
          });
          this.workletNode.port.onmessage = (e: MessageEvent<{ ch0: Float32Array; ch1: Float32Array | null }>) => {
            this.processAudioChunk(e.data.ch0, e.data.ch1);
          };
          this.source.connect(this.workletNode);
          this.latencyMs = Math.round((128 / this.audioCtx.sampleRate) * 1000 * 10) / 10;
          workletReady = true;
        } catch {
          workletReady = false;
        }
      }

      // Clean muted fallback if AudioWorklet is unavailable
      if (!workletReady) {
        const bufferSize = 256;
        this.latencyMs = Math.round((bufferSize / this.audioCtx.sampleRate) * 1000 * 10) / 10;
        this.processor = this.audioCtx.createScriptProcessor(bufferSize, 2, 1);
        this.muteGain = this.audioCtx.createGain();
        this.muteGain.gain.value = 0;

        this.processor.onaudioprocess = (event) => {
          const ch0 = event.inputBuffer.getChannelData(0);
          const ch1 =
            event.inputBuffer.numberOfChannels > 1 ? event.inputBuffer.getChannelData(1) : null;
          this.processAudioChunk(ch0, ch1);
        };

        this.source.connect(this.processor);
        this.processor.connect(this.muteGain);
        this.muteGain.connect(this.audioCtx.destination);
      }

      if (track) {
        track.onended = () => {
          this.callbacks.onError(
            `Audio stream ended by Windows (${this.activeDeviceLabel}). Click Listen to reconnect.`
          );
          this.disconnect();
        };
      }

      if (navigator.mediaDevices?.addEventListener) {
        this.deviceChangeHandler = () => {
          void this.listInputDevices().then((list) => this.callbacks.onDevicesChanged?.(list));
        };
        navigator.mediaDevices.addEventListener('devicechange', this.deviceChangeHandler);
      }

      this.isConnecting = false;
      this.emitTelemetry(0, true);
    } catch (err) {
      this.isConnecting = false;
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not open audio input. Check microphone permissions.';
      this.callbacks.onError(msg);
      this.disconnect();
    }
  }

  disconnect(): void {
    if (this.simTimer !== null) {
      window.clearInterval(this.simTimer);
      this.simTimer = null;
    }
    if (this.deviceChangeHandler && navigator.mediaDevices?.removeEventListener) {
      navigator.mediaDevices.removeEventListener('devicechange', this.deviceChangeHandler);
      this.deviceChangeHandler = null;
    }
    if (this.workletNode) {
      this.workletNode.port.onmessage = null;
      this.workletNode.disconnect();
      this.workletNode = null;
    }
    if (this.workletUrl) {
      URL.revokeObjectURL(this.workletUrl);
      this.workletUrl = null;
    }
    if (this.processor) {
      this.processor.disconnect();
      this.processor.onaudioprocess = null;
      this.processor = null;
    }
    if (this.muteGain) {
      this.muteGain.disconnect();
      this.muteGain = null;
    }
    if (this.source) {
      this.source.disconnect();
      this.source = null;
    }
    if (this.audioCtx) {
      void this.audioCtx.close();
      this.audioCtx = null;
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.onended = null;
        track.stop();
      }
      this.stream = null;
    }

    this.normalDecoder.reset();
    this.invertedDecoder.reset();
    this.packetTimestamps = [];
    this.lastValidPacketAt = 0;
    this.lastGeneration = undefined;
    this.lastPolarity = undefined;

    this.callbacks.onTelemetry({
      state: 'disconnected',
      rms: 0,
      packetsPerSec: 0,
      latencyMs: 0,
      activeDeviceLabel: '',
      activeDeviceRole: 'unknown',
    });
  }

  startSimulation(): void {
    this.disconnect();
    let elapsed = 0;
    let phase: 'idle' | 'ready' | 'running' | 'stopped' = 'idle';
    let ticks = 0;
    this.activeDeviceLabel = 'Simulated Stackmat Gen4';
    this.activeDeviceRole = 'external_cable';
    this.latencyMs = 2.7;

    this.simTimer = window.setInterval(() => {
      ticks++;
      if (ticks === 8) phase = 'ready';
      else if (ticks === 16) {
        phase = 'running';
        elapsed = 0;
      } else if (phase === 'running') {
        elapsed += 80;
        if (elapsed >= 6840) phase = 'stopped';
      } else if (ticks === 112) {
        ticks = 0;
        phase = 'idle';
        elapsed = 0;
      }

      const status: StackmatStatusCode =
        phase === 'idle' ? 'I' : phase === 'ready' ? 'A' : phase === 'running' ? ' ' : 'S';

      this.lastValidPacketAt = Date.now();
      this.lastGeneration = 'Gen4/5';
      this.lastPolarity = 'normal';

      this.callbacks.onPacket({
        status,
        timeMs: elapsed,
        running: phase === 'running',
        ready: phase === 'ready',
        leftHand: phase === 'ready',
        rightHand: phase === 'ready',
        generation: 'Gen4/5',
        polarity: 'normal',
        rawText: `${status}${String(elapsed).padStart(6, '0')}`,
      });

      this.callbacks.onTelemetry({
        state: 'cable_locked',
        rms: 0.62,
        packetsPerSec: 12,
        latencyMs: 2.7,
        activeDeviceLabel: this.activeDeviceLabel,
        activeDeviceRole: 'external_cable',
        generation: 'Gen4/5',
        polarity: 'normal',
      });
    }, 80);
  }

  private processAudioChunk(ch0: Float32Array, ch1: Float32Array | null): void {
    let sum0 = 0;
    let max0 = 0;
    for (let i = 0; i < ch0.length; i++) {
      const v = ch0[i];
      sum0 += v * v;
      const a = Math.abs(v);
      if (a > max0) max0 = a;
    }

    let samples = ch0;
    let rms = Math.sqrt(sum0 / ch0.length);
    let maxAbs = max0;

    if (ch1) {
      let sum1 = 0;
      let max1 = 0;
      for (let i = 0; i < ch1.length; i++) {
        const v = ch1[i];
        sum1 += v * v;
        const a = Math.abs(v);
        if (a > max1) max1 = a;
      }
      if (sum1 > sum0 * 1.15) {
        samples = ch1;
        rms = Math.sqrt(sum1 / ch1.length);
        maxAbs = max1;
      }
    }

    this.agcPeak = Math.max(0.01, this.agcPeak * 0.99, maxAbs);
    const threshold = this.agcPeak * 0.15;

    if (rms >= 0.002) {
      for (let i = 0; i < samples.length; i++) {
        const s = samples[i];
        const pktNormal = this.normalDecoder.feedSample(s, threshold, this.samplesPerBit);
        if (pktNormal) this.handleValidPacket(pktNormal);
        const pktInv = this.invertedDecoder.feedSample(s, threshold, this.samplesPerBit);
        if (pktInv) this.handleValidPacket(pktInv);
      }
    }

    this.emitTelemetry(Math.min(1, rms * 4.5), false);
  }

  private handleValidPacket(pkt: StackmatPacket): void {
    const now = Date.now();
    this.lastValidPacketAt = now;
    this.lastGeneration = pkt.generation;
    this.lastPolarity = pkt.polarity;
    this.packetTimestamps.push(now);
    while (this.packetTimestamps.length > 0 && now - this.packetTimestamps[0] > 1000) {
      this.packetTimestamps.shift();
    }
    this.callbacks.onPacket(pkt);
  }

  private emitTelemetry(rms: number, force: boolean): void {
    const now = Date.now();
    if (!force && now - this.lastTelemetryEmit < 100) return;
    this.lastTelemetryEmit = now;

    while (this.packetTimestamps.length > 0 && now - this.packetTimestamps[0] > 1000) {
      this.packetTimestamps.shift();
    }

    const isLocked = this.lastValidPacketAt > 0 && now - this.lastValidPacketAt < 3000;
    const state: StackmatConnectionState = isLocked ? 'cable_locked' : 'listening_no_signal';

    this.callbacks.onTelemetry({
      state,
      rms,
      packetsPerSec: this.packetTimestamps.length,
      latencyMs: this.latencyMs,
      activeDeviceLabel: this.activeDeviceLabel,
      activeDeviceRole: this.activeDeviceRole,
      generation: isLocked ? this.lastGeneration : undefined,
      polarity: isLocked ? this.lastPolarity : undefined,
    });
  }
}
