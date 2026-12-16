/**
 * Clean, Non-Ducking WCA Inspection Audio Alerts
 *
 * Uses soft-envelope pure Web Audio sine chimes (no harsh clicks, no Windows SpeechSynthesis
 * session ducking that could disturb Realtek Stackmat mic input!).
 */

let sharedCtx: AudioContext | null = null;

function getAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined' || typeof AudioContext === 'undefined') return null;
  if (!sharedCtx) {
    sharedCtx = new AudioContext({ latencyHint: 'playback' });
  }
  if (sharedCtx.state === 'suspended') {
    void sharedCtx.resume();
  }
  return sharedCtx;
}

function playSoftChime(freq: number, durationSec: number, delaySec = 0, peakGain = 0.16): void {
  const ctx = getAudioCtx();
  if (!ctx) return;

  const start = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, start);

  // Smooth 12ms fade-in and exponential fade-out so there is ZERO speaker click or pop
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(peakGain, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + durationSec + 0.02);
}

export function playInspectionStartSound(): void {
  playSoftChime(660, 0.09, 0, 0.14);
  playSoftChime(880, 0.11, 0.09, 0.14);
}

export function playEightSecondsAlert(): void {
  // Clean single bright chime at 8 seconds
  playSoftChime(880, 0.16, 0, 0.18);
}

export function playTwelveSecondsAlert(): void {
  // Clean double chime at 12 seconds
  playSoftChime(1046.5, 0.12, 0, 0.2);
  playSoftChime(1046.5, 0.16, 0.14, 0.2);
}

export function playPlusTwoAlert(): void {
  playSoftChime(523.25, 0.2, 0, 0.2);
}

export function playDnfAlert(): void {
  playSoftChime(330, 0.28, 0, 0.22);
}
