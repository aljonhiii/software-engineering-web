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

export type StageView = 'exterior' | 'internal';

export interface PartCameraTarget {
  /** Focal point in % of the render box (0-100) */
  xPct: number;
  yPct: number;
  /** 2.15-2.65: close enough to read the part, wide enough to keep context */
  zoomScale: number;
  /** Layer that shows the part (internal parts are only visible in the cutaway) */
  preferredView: StageView;
}

/**
 * Camera targets for all 13 parts on /machine/*.png (1400 x 1640).
 * Coordinates come from projecting each part of the 3D prototype with the render camera,
 * so they hold for both the exterior and the cutaway image.
 */
export const PART_CAMERA_TARGETS: Record<string, PartCameraTarget> = {
  disinfectantReservoir: { xPct: 27.4, yPct: 71.2, zoomScale: 2.35, preferredView: 'internal' },
  deodorizerReservoir: { xPct: 34.3, yPct: 71.0, zoomScale: 2.35, preferredView: 'internal' },
  disinfectantPump: { xPct: 27.5, yPct: 83.4, zoomScale: 2.6, preferredView: 'internal' },
  deodorizerPump: { xPct: 32.3, yPct: 83.2, zoomScale: 2.6, preferredView: 'internal' },
  mistNozzles: { xPct: 40.5, yPct: 21.8, zoomScale: 2.45, preferredView: 'internal' },
  dcFan: { xPct: 52.6, yPct: 81.1, zoomScale: 2.45, preferredView: 'internal' },
  heatingElement: { xPct: 53.7, yPct: 69.6, zoomScale: 2.55, preferredView: 'internal' },
  esp32: { xPct: 66.8, yPct: 64.6, zoomScale: 2.65, preferredView: 'internal' },
  relayModule: { xPct: 66.8, yPct: 72.0, zoomScale: 2.6, preferredView: 'internal' },
  powerSupply: { xPct: 67.5, yPct: 80.5, zoomScale: 2.45, preferredView: 'internal' },
  doorLock: { xPct: 59.9, yPct: 38.9, zoomScale: 2.6, preferredView: 'exterior' },
  coinAcceptor: { xPct: 71.7, yPct: 48.7, zoomScale: 2.5, preferredView: 'exterior' },
  qrScanner: { xPct: 71.7, yPct: 36.7, zoomScale: 2.5, preferredView: 'exterior' },
};

export interface SimulatedChamberAssembly {
  key: string;
  shortCode: string;
  name: string;
  subtitle: string;
  statusLabel: string;
  target: PartCameraTarget;
}

/**
 * Visual-only chamber assemblies added to the updated 3D Shoe Care Station architecture.
 * Kept strictly separate from PART_ORDER and live telemetry so simulated tray, brush, wash,
 * and drainage assemblies are never misrepresented as physically connected hardware sensors.
 */
export const SIMULATED_CHAMBER_ASSEMBLIES: SimulatedChamberAssembly[] = [
  {
    key: 'sim-soft-brushes',
    shortCode: 'BRS',
    name: 'Fixed-Beam Soft Brushes (×3)',
    subtitle: '3 preserved upright plush microfiber brushes mounted on the fixed stainless cross-beam',
    statusLabel: 'Simulated · Visual Only',
    target: { xPct: 41.7, yPct: 42.2, zoomScale: 2.15, preferredView: 'internal' },
  },
  {
    key: 'sim-moving-tray',
    shortCode: 'TRY',
    name: 'Moving Tray, Clamps & Hoods',
    subtitle: 'Rack-driven slotted drainage tray holding flat toe-forward shoes, 4 end clamps and collar hoods',
    statusLabel: 'Simulated · Visual Only',
    target: { xPct: 48.4, yPct: 48.6, zoomScale: 2.2, preferredView: 'internal' },
  },
  {
    key: 'sim-wash-nozzles',
    shortCode: 'WSH',
    name: 'Low Side-Wall Wash Nozzles (×10)',
    subtitle: '5 flat-fan nozzles per sidewall spraying cleaning solution and rinse water below shoe openings',
    statusLabel: 'Simulated · Visual Only',
    target: { xPct: 25.5, yPct: 48.3, zoomScale: 2.25, preferredView: 'internal' },
  },
  {
    key: 'sim-drain-waste',
    shortCode: 'WST',
    name: 'Drip Tray, Strainer & Waste Tank',
    subtitle: 'Under-grate drip basin draining through an inline mesh strainer to the float-monitored waste tank',
    statusLabel: 'Simulated · Visual Only',
    target: { xPct: 46.5, yPct: 72.0, zoomScale: 2.35, preferredView: 'internal' },
  },
];

/** Parts that get a hotspot pin on the full-machine view (all 13 are zoomable). */
export const STAGE_HOTSPOT_KEYS = [
  'mistNozzles',
  'qrScanner',
  'coinAcceptor',
  'doorLock',
  'esp32',
  'disinfectantReservoir',
  'deodorizerReservoir',
  'heatingElement',
  'dcFan',
] as const;

/** The 3 default footwear categories, used when the backend is unreachable. */
export const DEFAULT_SHOE_TYPES: ShoeType[] = [
  { id: 'sports', name: 'Sports Footwear', description: 'Running shoes, basketball shoes, athletic trainers', badge: 'Active Mesh Care', materialCareNote: 'Soft-brush cleaning and sanitizing mist keep breathable athletic shoes fresh.', imageKey: 'sports', imageUrl: '/shoes/sports.png', isActive: true, sortOrder: 1 },
  { id: 'leather', name: 'Leather Footwear', description: 'Dress shoes, leather sneakers, school shoes', badge: 'Gentle Leather Care', materialCareNote: 'Gentle soft bristles and low-moisture sanitizing mist clean leather without soaking.', imageKey: 'leather', imageUrl: '/shoes/leather.png', isActive: true, sortOrder: 2 },
  { id: 'non-leather', name: 'Non-Leather Footwear', description: 'Canvas, mesh, synthetic, suede, and casual shoes', badge: 'Everyday Fabric Care', materialCareNote: 'Balanced soft-brush and sanitizing mist care tailored for fabric and synthetic shoes.', imageKey: 'canvas', imageUrl: '/shoes/canvas.png', isActive: true, sortOrder: 3 },
];

/** Preset images an admin can pick for a shoe type. */
export const SHOE_IMAGE_PRESETS = [
  { key: 'sports', url: '/shoes/sports.png', label: 'Sports' },
  { key: 'leather', url: '/shoes/leather.png', label: 'Leather' },
  { key: 'canvas', url: '/shoes/canvas.png', label: 'Non-Leather' },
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
