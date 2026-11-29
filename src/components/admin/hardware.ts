import type { AdminKiosk, HardwarePartCategory, HardwarePartHealth, ShoeType } from '../../types';

/** Canonical order of the 13 Shoe Care Station parts (matches the backend contract). */
export const PART_ORDER = [
  'disinfectantReservoir',
  'deodorizerReservoir',
  'esp32',
  'relayModule',
  'disinfectantPump',
  'deodorizerPump',
  'mistNozzles',
  'dcFan',
  'heatingElement',
  'doorLock',
  'coinAcceptor',
  'qrScanner',
  'powerSupply',
] as const;

const PART_META: Record<
  string,
  { name: string; shortCode: string; category: HardwarePartCategory; metricLabel: string; image: string }
> = {
  disinfectantReservoir: { name: 'Disinfectant Solution Tank', shortCode: 'TKS', category: 'consumables', metricLabel: 'Tank S solution level', image: '/hardware-parts/reservoir-tank.png' },
  deodorizerReservoir: { name: 'Deodorizer Solution Tank', shortCode: 'TKD', category: 'consumables', metricLabel: 'Tank D solution level', image: '/hardware-parts/reservoir-tank.png' },
  esp32: { name: 'ESP32 Microcontroller', shortCode: 'ESP', category: 'control', metricLabel: 'Firmware, Wi-Fi and I/O self-check', image: '/hardware-parts/esp32.png' },
  relayModule: { name: '4-Ch Relay / MOSFET Driver', shortCode: 'RLY', category: 'control', metricLabel: 'Switching channel response', image: '/hardware-parts/relay-module.png' },
  powerSupply: { name: '12V DC Power Supply', shortCode: 'PSU', category: 'control', metricLabel: 'Output voltage stability', image: '/hardware-parts/power-supply.png' },
  disinfectantPump: { name: 'Disinfectant DC Pump', shortCode: 'P-S', category: 'actuators', metricLabel: 'Pump S flow rate', image: '/hardware-parts/dc-pump.png' },
  deodorizerPump: { name: 'Deodorizer DC Pump', shortCode: 'P-D', category: 'actuators', metricLabel: 'Pump D flow rate', image: '/hardware-parts/dc-pump.png' },
  mistNozzles: { name: 'Fine-Mist Nozzles (×4)', shortCode: 'NZL', category: 'actuators', metricLabel: 'Spray pattern and clog check', image: '/hardware-parts/mist-nozzle.png' },
  dcFan: { name: 'DC Drying Fan', shortCode: 'FAN', category: 'actuators', metricLabel: 'Airflow and bearing condition', image: '/hardware-parts/dc-fan.png' },
  heatingElement: { name: 'PTC Heating Element', shortCode: 'HTR', category: 'actuators', metricLabel: 'Warm-air heating output', image: '/hardware-parts/heater-coil.png' },
  doorLock: { name: 'Electronic Door Latch', shortCode: 'LCK', category: 'io', metricLabel: 'Latch actuation and door sensor', image: '/hardware-parts/door-lock.png' },
  coinAcceptor: { name: 'Coin Acceptor', shortCode: 'CIN', category: 'io', metricLabel: 'Coin validation accuracy', image: '/hardware-parts/coin-acceptor.png' },
  qrScanner: { name: 'QR Code Scanner & Screen', shortCode: 'QRS', category: 'io', metricLabel: 'Scan success and touch response', image: '/hardware-parts/qr-scanner.png' },
};

export const CATEGORY_LABELS: Record<HardwarePartCategory, string> = {
  consumables: 'Consumables',
  control: 'Control & Power',
  actuators: 'Fluid & Air',
  io: 'Payment I/O',
};

export const SUBSYSTEM_FILTERS: { id: 'all' | HardwarePartCategory; label: string }[] = [
  { id: 'all', label: 'All Parts' },
  { id: 'consumables', label: 'Consumables' },
  { id: 'control', label: 'Control & Power' },
  { id: 'actuators', label: 'Fluid & Air' },
  { id: 'io', label: 'Payment I/O' },
];

/** cobalt >= 80, amber 50-79, rose < 50 */
export function healthTone(percent: number) {
  if (percent >= 80) {
    return { label: 'Optimal', color: '#5B6CF0', soft: '#EEF0FE', text: '#3F4BC4', ring: 'rgba(91,108,240,0.28)' };
  }
  if (percent >= 50) {
    return { label: 'Attention', color: '#F59E0B', soft: '#FEF5E6', text: '#B45309', ring: 'rgba(245,158,11,0.3)' };
  }
  return { label: 'Critical', color: '#F43F5E', soft: '#FFEEF1', text: '#BE123C', ring: 'rgba(244,63,94,0.3)' };
}

function statusFor(percent: number): HardwarePartHealth['status'] {
  if (percent >= 80) return 'optimal';
  if (percent >= 50) return 'warning';
  return 'critical';
}

/**
 * The kiosk's 13 parts in canonical order. Falls back to the tank levels (and 100% for the
 * rest) when talking to an older backend that does not send partsHealth yet.
 */
export function getKioskParts(kiosk: AdminKiosk | null | undefined): HardwarePartHealth[] {
  if (!kiosk) return [];
  const byKey = new Map((kiosk.partsHealth || []).map((p) => [p.key, p]));
  return PART_ORDER.map((key) => {
    const existing = byKey.get(key);
    if (existing) return existing;
    const meta = PART_META[key];
    const pct =
      key === 'disinfectantReservoir'
        ? kiosk.disinfectantLevelPercent ?? kiosk.waterLevelPercent ?? 100
        : key === 'deodorizerReservoir'
        ? kiosk.deodorizerLevelPercent ?? kiosk.soapLevelPercent ?? 100
        : 100;
    return {
      key,
      ...meta,
      categoryLabel: CATEGORY_LABELS[meta.category],
      healthPercent: pct,
      status: statusFor(pct),
    };
  });
}

export function getOverallHealth(kiosk: AdminKiosk | null | undefined): number {
  if (!kiosk) return 0;
  if (typeof kiosk.overallHealthPercent === 'number') return kiosk.overallHealthPercent;
  const parts = getKioskParts(kiosk);
  return parts.length ? Math.round(parts.reduce((s, p) => s + p.healthPercent, 0) / parts.length) : 0;
}

/**
 * Hotspot pins on the rendered Shoe Care Station image, in % of the image box.
 * Positions come from projecting each part of the 3D prototype with the render camera,
 * so the exterior and cutaway renders share them.
 */
export const STAGE_HOTSPOTS: { key: string; x: number; y: number; label: string }[] = [
  { key: 'mistNozzles', x: 36.8, y: 22.1, label: 'Mist nozzles' },
  { key: 'qrScanner', x: 61.9, y: 39.8, label: 'QR scanner' },
  { key: 'coinAcceptor', x: 61.8, y: 49.8, label: 'Coin acceptor' },
  { key: 'esp32', x: 68.2, y: 64.9, label: 'ESP32' },
  { key: 'disinfectantReservoir', x: 34.3, y: 66.2, label: 'Disinfectant tank' },
  { key: 'deodorizerReservoir', x: 41.1, y: 66.8, label: 'Deodorizer tank' },
  { key: 'heatingElement', x: 53.1, y: 67.8, label: 'Heater' },
  { key: 'dcFan', x: 50.1, y: 80.6, label: 'Drying fan' },
];

/** The 4 approved shoe types, used when the backend is unreachable. */
export const DEFAULT_SHOE_TYPES: ShoeType[] = [
  { id: 'leather', name: 'Leather Shoes', description: 'Dress shoes, leather sneakers, school shoes', badge: 'Gentle Mist Care', materialCareNote: 'Low-moisture fine mist keeps leather linings fresh without soaking.', imageKey: 'leather', imageUrl: '/shoes/leather.png', isActive: true, sortOrder: 1 },
  { id: 'canvas', name: 'Canvas Shoes', description: 'Canvas sneakers, casual shoes', badge: 'Breathable Mist Care', materialCareNote: 'Breathable canvas takes the mist evenly and dries quickly with warm air.', imageKey: 'canvas', imageUrl: '/shoes/canvas.png', isActive: true, sortOrder: 2 },
  { id: 'mesh', name: 'Mesh Shoes', description: 'Running shoes, basketball shoes', badge: 'Airflow Mist Care', materialCareNote: 'Open mesh lets mist and warm air circulate through the whole shoe.', imageKey: 'mesh', imageUrl: '/shoes/mesh.png', isActive: true, sortOrder: 3 },
  { id: 'synthetic', name: 'Synthetic Shoes', description: 'PU leather sneakers, sports shoes', badge: 'Surface Safe Mist', materialCareNote: 'Synthetic uppers stay dry outside while the mist treats the inside.', imageKey: 'synthetic', imageUrl: '/shoes/synthetic.png', isActive: true, sortOrder: 4 },
];

/** Preset images an admin can pick for a shoe type. */
export const SHOE_IMAGE_PRESETS = [
  { key: 'leather', url: '/shoes/leather.png', label: 'Leather' },
  { key: 'canvas', url: '/shoes/canvas.png', label: 'Canvas' },
  { key: 'mesh', url: '/shoes/mesh.png', label: 'Mesh' },
  { key: 'synthetic', url: '/shoes/synthetic.png', label: 'Synthetic' },
];

export function shoeImageFor(shoe: Pick<ShoeType, 'imageUrl' | 'imageKey' | 'id'>): string {
  if (shoe.imageUrl) return shoe.imageUrl;
  const preset = SHOE_IMAGE_PRESETS.find((p) => p.key === (shoe.imageKey || shoe.id));
  return preset ? preset.url : '/shoes/synthetic.png';
}

export function kioskStatusLabel(kiosk: AdminKiosk | null | undefined, overall: number): string {
  if (!kiosk) return 'No kiosk selected';
  if (!kiosk.isActive) return 'Deactivated';
  switch (kiosk.status) {
    case 'busy':
      return 'Busy · Running Cycle';
    case 'maintenance':
      return 'Maintenance';
    case 'error':
      return 'Error · Check Hardware';
    case 'offline':
      return 'Offline';
    default:
      return overall >= 80 ? 'Online · Nominal' : 'Online · Attention';
  }
}
