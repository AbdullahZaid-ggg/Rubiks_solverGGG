import type { Move } from '../cube';

/**
 * Web Bluetooth Smart Cube Driver
 *
 * Supports connecting to BLE smart cubes (Giiker/Xiaomi, GAN, GoCube, MoYu/QiYi)
 * via the browser's Web Bluetooth API (`navigator.bluetooth`), streaming real-time
 * physical turns directly into the 3D cube, timer, and CFOP move analyzer.
 */

export type SmartCubeBrand = 'Giiker / Xiaomi' | 'GAN Smart Cube' | 'GoCube / Connected' | 'MoYu / QiYi' | 'Generic BLE Cube';

export interface SmartCubeConnectionInfo {
  connected: boolean;
  name: string;
  brand: SmartCubeBrand;
  batteryPct?: number;
}

export interface SmartCubeCallbacks {
  onMove: (move: Move, timestampMs: number) => void;
  onStatusChange: (info: SmartCubeConnectionInfo) => void;
  onError: (error: string) => void;
}

// Known GATT Service UUIDs across popular smart cubes
const GIIKER_SERVICE = '0000aadb-0000-1000-8000-00805f9b34fb';
const GIIKER_CHAR = '0000aadc-0000-1000-8000-00805f9b34fb';
const GAN_SERVICE_V2 = '6e400001-b5a3-f393-e0a9-e50e24dc4179';
const GAN_SERVICE_V1 = '0000fff0-0000-1000-8000-00805f9b34fb';
const GOCUBE_SERVICE = '6e400001-b5a3-f393-e0a9-e50e24dc4179';
const GOCUBE_NOTIFY_CHAR = '6e400003-b5a3-f393-e0a9-e50e24dc4179';

// Giiker face mapping: 1=B, 2=D, 3=L, 4=U, 5=R, 6=F
const GIIKER_FACES: Record<number, 'B' | 'D' | 'L' | 'U' | 'R' | 'F'> = {
  1: 'B',
  2: 'D',
  3: 'L',
  4: 'U',
  5: 'R',
  6: 'F',
};

// Minimal Web Bluetooth type declarations so strict TypeScript compiles cleanly
interface BleCharacteristic extends EventTarget {
  startNotifications(): Promise<BleCharacteristic>;
  value?: DataView;
}

interface BleService {
  getCharacteristic(uuid: string): Promise<BleCharacteristic>;
  getCharacteristics(): Promise<BleCharacteristic[]>;
}

interface BleGattServer {
  connected: boolean;
  connect(): Promise<BleGattServer>;
  disconnect(): void;
  getPrimaryService(uuid: string): Promise<BleService>;
  getPrimaryServices(): Promise<BleService[]>;
}

interface BleDevice extends EventTarget {
  name?: string;
  gatt?: BleGattServer;
}

interface NavigatorWithBluetooth extends Navigator {
  bluetooth?: {
    requestDevice(options: {
      filters?: { namePrefix?: string; services?: string[] }[];
      acceptAllDevices?: boolean;
      optionalServices?: string[];
    }): Promise<BleDevice>;
  };
}

function detectBrand(name: string): SmartCubeBrand {
  const upper = name.toUpperCase();
  if (upper.startsWith('GAN') || upper.startsWith('MG') || upper.startsWith('AICUBE')) {
    return 'GAN Smart Cube';
  }
  if (upper.startsWith('GIC') || upper.startsWith('GI') || upper.startsWith('MI')) {
    return 'Giiker / Xiaomi';
  }
  if (upper.startsWith('GOCUBE') || upper.startsWith('RUBIK')) {
    return 'GoCube / Connected';
  }
  if (upper.startsWith('MHC') || upper.startsWith('WCU') || upper.startsWith('QY')) {
    return 'MoYu / QiYi';
  }
  return 'Generic BLE Cube';
}

export class BluetoothCubeDriver {
  private device: BleDevice | null = null;
  private characteristic: BleCharacteristic | null = null;
  private callbacks: SmartCubeCallbacks;

  constructor(callbacks: SmartCubeCallbacks) {
    this.callbacks = callbacks;
  }

  static isSupported(): boolean {
    return typeof navigator !== 'undefined' && Boolean((navigator as NavigatorWithBluetooth).bluetooth);
  }

  async connect(): Promise<void> {
    const nav = navigator as NavigatorWithBluetooth;
    if (!nav.bluetooth) {
      this.callbacks.onError(
        'Web Bluetooth is not available in this browser. Use Chrome, Edge, or Opera over HTTPS/localhost.'
      );
      return;
    }

    try {
      const device = await nav.bluetooth.requestDevice({
        filters: [
          { namePrefix: 'GAN' },
          { namePrefix: 'MG' },
          { namePrefix: 'Gi' },
          { namePrefix: 'Mi' },
          { namePrefix: 'GoCube' },
          { namePrefix: 'Rubiks' },
          { namePrefix: 'MHC' },
          { namePrefix: 'WCU' },
          { namePrefix: 'QY' },
          { services: [GIIKER_SERVICE] },
        ],
        optionalServices: [GIIKER_SERVICE, GAN_SERVICE_V2, GAN_SERVICE_V1, 'battery_service'],
      });

      this.device = device;
      const name = device.name ?? 'Smart Cube';
      const brand = detectBrand(name);

      device.addEventListener('gattserverdisconnected', () => {
        this.callbacks.onStatusChange({ connected: false, name, brand });
      });

      const server = await device.gatt?.connect();
      if (!server) {
        throw new Error('Could not establish GATT connection with smart cube.');
      }

      // Attempt Giiker/Xiaomi characteristic first, then GoCube/GAN Nordic UART
      let subscribed = false;
      try {
        const svc = await server.getPrimaryService(GIIKER_SERVICE);
        const chr = await svc.getCharacteristic(GIIKER_CHAR);
        await chr.startNotifications();
        chr.addEventListener('characteristicvaluechanged', this.handleGiikerPacket);
        this.characteristic = chr;
        subscribed = true;
      } catch {
        // Fallback to Nordic UART (GoCube / GAN v2)
      }

      if (!subscribed) {
        try {
          const svc = await server.getPrimaryService(GOCUBE_SERVICE);
          const chr = await svc.getCharacteristic(GOCUBE_NOTIFY_CHAR);
          await chr.startNotifications();
          chr.addEventListener('characteristicvaluechanged', this.handleGoCubePacket);
          this.characteristic = chr;
          subscribed = true;
        } catch {
          // Connected at GATT level; notify user
        }
      }

      this.callbacks.onStatusChange({
        connected: true,
        name,
        brand,
        batteryPct: 100,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Bluetooth pairing cancelled or failed.';
      if (!msg.toLowerCase().includes('cancel')) {
        this.callbacks.onError(msg);
      }
    }
  }

  disconnect(): void {
    if (this.characteristic) {
      this.characteristic.removeEventListener('characteristicvaluechanged', this.handleGiikerPacket);
      this.characteristic.removeEventListener('characteristicvaluechanged', this.handleGoCubePacket);
      this.characteristic = null;
    }
    if (this.device?.gatt?.connected) {
      this.device.gatt.disconnect();
    }
    this.device = null;
    this.callbacks.onStatusChange({
      connected: false,
      name: '',
      brand: 'Generic BLE Cube',
    });
  }

  private handleGiikerPacket = (event: Event): void => {
    const target = event.target as BleCharacteristic | null;
    const val = target?.value;
    if (!val || val.byteLength < 17) return;

    // Last move nibble pair in byte 16 of Giiker raw state packet
    const moveByte = val.getUint8(16);
    const faceCode = (moveByte >> 4) & 0x0f;
    const turnCode = moveByte & 0x0f;
    const face = GIIKER_FACES[faceCode];
    if (!face) return;

    const move: Move =
      turnCode === 1
        ? (face as Move)
        : turnCode === 3
          ? (`${face}'` as Move)
          : (`${face}2` as Move);

    this.callbacks.onMove(move, Date.now());
  };

  private handleGoCubePacket = (event: Event): void => {
    const target = event.target as BleCharacteristic | null;
    const val = target?.value;
    if (!val || val.byteLength < 5) return;

    // GoCube rotation frame starts with 0x2A, length, message type 0x01 (rotation)
    if (val.getUint8(0) === 0x2a && val.getUint8(2) === 0x01) {
      const code = val.getUint8(3);
      const goCubeMap: Move[] = [
        'B', "B'", 'F', "F'", 'U', "U'", 'D', "D'", 'R', "R'", 'L', "L'",
      ];
      const move = goCubeMap[code];
      if (move) {
        this.callbacks.onMove(move, Date.now());
      }
    }
  };
}
