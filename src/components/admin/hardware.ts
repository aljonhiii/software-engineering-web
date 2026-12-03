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
 * Where all 13 parts sit on the static renders in /machine (1400 x 1640), used until the live 3D
 * view is ready or when WebGL is unavailable. Regenerate with getProjectedTargets() in
 * station3d/createStationScene.ts whenever the layout changes.
 */
export const PART_CAMERA_TARGETS: Record<string, PartCameraTarget> = {
  disinfectantReservoir: { xPct: 27.1, yPct: 62.3, zoomScale: 2.35, preferredView: 'internal' },
  deodorizerReservoir: { xPct: 34, yPct: 62.2, zoomScale: 2.35, preferredView: 'internal' },
  disinfectantPump: { xPct: 28.5, yPct: 69.7, zoomScale: 2.6, preferredView: 'internal' },
  deodorizerPump: { xPct: 35.6, yPct: 69.5, zoomScale: 2.6, preferredView: 'internal' },
  mistNozzles: { xPct: 46, yPct: 27.4, zoomScale: 2.45, preferredView: 'internal' },
  dcFan: { xPct: 53.7, yPct: 81.4, zoomScale: 2.45, preferredView: 'internal' },
  heatingElement: { xPct: 53.5, yPct: 69.3, zoomScale: 2.55, preferredView: 'internal' },
  esp32: { xPct: 67.4, yPct: 64.6, zoomScale: 2.65, preferredView: 'internal' },
  relayModule: { xPct: 67.4, yPct: 72, zoomScale: 2.6, preferredView: 'internal' },
  powerSupply: { xPct: 68, yPct: 80.4, zoomScale: 2.45, preferredView: 'internal' },
  doorLock: { xPct: 62.4, yPct: 43.6, zoomScale: 2.6, preferredView: 'exterior' },
  coinAcceptor: { xPct: 72.3, yPct: 48.8, zoomScale: 2.5, preferredView: 'exterior' },
  qrScanner: { xPct: 72.4, yPct: 36.8, zoomScale: 2.5, preferredView: 'exterior' },
};

export type AssemblyGroup = 'Shoe support' | 'Brush carriage' | 'Water & air' | 'Tanks & pumps';

export interface SimulatedChamberAssembly {
  key: string;
  shortCode: string;
  name: string;
  subtitle: string;
  group: AssemblyGroup;
  /** Also marked on the dashboard card; the rest appear in Full View */
  featured: boolean;
  target: PartCameraTarget;
}

const assembly = (
  key: string,
  shortCode: string,
  name: string,
  subtitle: string,
  group: AssemblyGroup,
  xPct: number,
  yPct: number,
  featured = false
): SimulatedChamberAssembly => ({
  key,
  shortCode,
  name,
  subtitle,
  group,
  featured,
  target: { xPct, yPct, zoomScale: 2.3, preferredView: 'internal' },
});

/**
 * Visual-only wash bay hardware (Design A). Kept strictly separate from PART_ORDER and live
 * telemetry, so these assemblies are never shown as connected sensors.
 */
export const SIMULATED_CHAMBER_ASSEMBLIES: SimulatedChamberAssembly[] = [
  assembly('sim-drip-tray', 'TRY', 'Sloped Drip Tray & Strainer', 'Catches dirty water and slopes to a corner, where a pull-out strainer basket stops debris before the drain hose.', 'Shoe support', 47.6, 53.7),
  assembly('sim-grate', 'GRT', 'Fixed Drainage Grate', '13 stainless bars hold both shoes still. The slots let water fall through and let the sole roller reach up.', 'Shoe support', 43.1, 49.2, true),
  assembly('sim-toe-clamps', 'CLT', 'Toe Clamps (×2)', 'Motorised padded V-cups that press on the sole edge, never on the upper.', 'Shoe support', 38.3, 48.5),
  assembly('sim-heel-clamps', 'CLH', 'Heel Clamps (×2)', 'Hold each shoe against brush friction. Short guide stubs stop a shoe from sitting sideways.', 'Shoe support', 44.2, 47.3),
  assembly('sim-brush-left', 'BRL', 'Left Soft Brush', 'Scrubs the outer side of the left shoe. Its top stays below the collar.', 'Brush carriage', 30.1, 45.3),
  assembly('sim-brush-center', 'BRC', 'Center Soft Brush (Shared)', 'Cleans the inner side of both shoes and turns opposite to the outer brushes.', 'Brush carriage', 41.8, 45.3, true),
  assembly('sim-brush-right', 'BRR', 'Right Soft Brush', 'Scrubs the outer side of the right shoe.', 'Brush carriage', 53.2, 45.2),
  assembly('sim-sole-roller', 'ROL', 'Under-Grate Sole Roller', 'A horizontal brush on the same carriage that scrubs the soles through the grate slots.', 'Brush carriage', 41.6, 50),
  assembly('sim-brush-motors', 'BMT', 'Brush Gear Motors (×3)', '12V DC gear motors on top of the beam, above the splash zone.', 'Brush carriage', 41.3, 31.7),
  assembly('sim-carriage', 'CAR', 'Sweep Carriage', 'A gantry that carries every brush from toe to heel while the shoes stay still.', 'Brush carriage', 34.6, 34, true),
  assembly('sim-sweep-drive', 'SWP', 'Sweep Motor, Belt & Limit Switches', 'An H-bridge motor and belt move the carriage. Four red limit switches mark the ends of travel.', 'Brush carriage', 59.1, 32.6),
  assembly('sim-low-row', 'NZ1', 'Low Side Wash Rows', 'Flat-fan jets along the full shoe, aimed at the sole, midsole and lower sidewall.', 'Water & air', 26.8, 48.1, true),
  assembly('sim-toe-row', 'NZ2', 'Front Toe Rows', 'Front half only, aimed down and forward so water runs away from the opening.', 'Water & air', 57.6, 45.2),
  assembly('sim-center-row', 'NZ3', 'Center Manifold', 'A low pipe between the shoes that sprays sideways onto both inner sides.', 'Water & air', 43.1, 48.8),
  assembly('sim-under-row', 'NZ4', 'Under-Grate Sole Manifolds', 'Two pipes below the grate that spray up through the slots beside the roller.', 'Water & air', 38.1, 52.7),
  assembly('sim-air-bars', 'AIR', 'Outer Blow-Dry Bars', 'Side air nozzles, fed by the drying fan, that dry the outside after the rinse.', 'Water & air', 25.5, 46.1),
  assembly('sim-head-arms', 'HED', 'Head Arms, Caps & Hoods (×2)', 'A soft cap seals the opening and a clear hood covers the laces during the wash. Each head then lowers further to reach inside.', 'Water & air', 34.9, 24.8, true),
  assembly('sim-water-tank', 'TKW', 'Clean Water Tank', 'Feeds the wash pump only. It never mixes with the disinfectant or deodorizer.', 'Tanks & pumps', 30, 77.1),
  assembly('sim-soap-tank', 'TKC', 'Cleaning Solution Tank', 'Soap for the wash step. The rinse uses plain water.', 'Tanks & pumps', 37.3, 76.9),
  assembly('sim-wash-pump', 'P-W', 'Wash Pump', 'Sends water up the braided line to every wash manifold.', 'Tanks & pumps', 30.3, 85),
  assembly('sim-dosing-pump', 'P-C', 'Dosing Pump', 'Adds soap to the wash line during Wash only.', 'Tanks & pumps', 37.7, 84.9),
  assembly('sim-waste-tank', 'WST', 'Waste Tank & Float Switch', 'Collects dirty water. The red float switch stops the wash before the tank is full.', 'Tanks & pumps', 44.5, 82.2, true),
];

export const ASSEMBLY_GROUPS: AssemblyGroup[] = ['Shoe support', 'Brush carriage', 'Water & air', 'Tanks & pumps'];

/** Safety inputs the ESP32 checks around the wash bay (shown in Full View; not live readings). */
export const WASH_BAY_SENSORS: { name: string; detail: string }[] = [
  { name: 'Door switch', detail: 'Treatment only starts with the door closed and locked' },
  { name: 'Clamp position', detail: 'Catches a missing, sideways or wrongly sized shoe' },
  { name: 'Limit switches (×4)', detail: 'Reverse the carriage at both ends of its travel' },
  { name: 'Cap seated', detail: 'No wash water until both openings are sealed' },
  { name: 'Waste float', detail: 'Stops the wash before the waste tank is full' },
  { name: 'Motor current', detail: 'Detects a jammed brush or a tight clamp' },
];

export const SAFETY_INTERLOCKS: string[] = [
  'Shoes clamped and caps seated before any wash spray',
  'Wash water never shares a line with the mist lanes',
  'Every spray stops before the interior drying fan starts',
  'Drying Only never runs a pump',
  'The door stays locked for the whole treatment',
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
