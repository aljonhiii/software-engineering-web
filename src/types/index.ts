export type KioskOperatingStatus = 'online' | 'offline' | 'busy' | 'error' | 'maintenance';

export type UserRole = 'superadmin' | 'buyer' | 'owner' | 'admin' | 'public';

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  fullName: string;
  phone?: string | null;
  companyName?: string | null;
  role: UserRole;
  accountStatus?: 'invited' | 'active' | 'deactivated';
  assignedKioskIds?: string[] | null;
  createdAt?: string;
}

export interface PublicKiosk {
  id: string;
  name: string;
  address: string;
  city: string;
  location: string;
  latitude: number | null;
  longitude: number | null;
  hasValidCoordinates: boolean;
  status: KioskOperatingStatus;
  operatingHours: string;
  servicesOffered: string[];
  currentActivity: string;
  lastHeartbeat: string | null;
}

export interface AdminKioskOwnerInfo {
  assignmentId: number;
  buyerId: string;
  fullName: string;
  email: string;
  username: string;
  companyName: string | null;
  isActive: boolean;
  assignedAt: string;
  notes: string | null;
}

/** Shoe Care Station hardware subsystems */
export type HardwarePartCategory = 'consumables' | 'control' | 'actuators' | 'io';

export type HardwarePartStatus = 'optimal' | 'warning' | 'critical';

/** One of the 13 hardware parts reported per kiosk */
export interface HardwarePartHealth {
  key: string;
  name: string;
  shortCode: string;
  category: HardwarePartCategory;
  categoryLabel: string;
  metricLabel: string;
  image: string;
  healthPercent: number;
  status: HardwarePartStatus;
}

/** Shoe type managed in the Web Admin (read by the kiosk and the landing page) */
export interface ShoeType {
  id: string;
  name: string;
  description: string;
  badge: string;
  materialCareNote: string;
  imageKey: string | null;
  imageUrl: string | null;
  isActive: boolean;
  sortOrder: number;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface ShoeTypePayload {
  name: string;
  description?: string;
  badge?: string;
  materialCareNote?: string;
  imageKey?: string | null;
  imageUrl?: string | null;
  isActive?: boolean;
  sortOrder?: number;
}

export interface HourlyActivityBucket {
  label: string;
  rangeLabel: string;
  startHour: number;
  endHour: number;
  orders: number;
  revenue: number;
}

export interface CategoryBreakdownItem {
  id: string;
  name: string;
  count: number;
  revenue: number;
  imageUrl: string | null;
  isActive: boolean;
}

export interface AdminKiosk {
  id: string;
  name: string;
  address: string;
  city: string;
  location: string;
  latitude: number | null;
  longitude: number | null;
  hasValidCoordinates: boolean;
  status: KioskOperatingStatus;
  isActive: boolean;
  isPublic: boolean;
  operatingHours: string;
  servicesOffered: string;
  doorLocked: boolean;
  waterLevelPercent: number;
  soapLevelPercent: number;
  disinfectantLevelPercent?: number;
  deodorizerLevelPercent?: number;
  partsHealth?: HardwarePartHealth[];
  overallHealthPercent?: number;
  currentOrderId: string | null;
  currentActivity: string;
  lastHeartbeat: string | null;
  createdAt: string;
  updatedAt: string;
  owner: AdminKioskOwnerInfo | null;
}

export interface BuyerAssignedKioskSummary {
  id: string;
  name: string;
  city: string;
  address: string;
  status: KioskOperatingStatus;
  isActive: boolean;
  assignedAt: string;
  launcherUrl?: string;
}

export interface AdminBuyer {
  id: string;
  username: string;
  email: string;
  fullName: string;
  phone: string;
  companyName: string;
  role: string;
  isActive: boolean;
  accountStatus: 'invited' | 'active' | 'deactivated';
  isSetupComplete?: boolean;
  setupStatus?: 'done' | 'not_done';
  inviteExpiresAt: string | null;
  assignedKiosksCount: number;
  assignedKiosks: BuyerAssignedKioskSummary[];
  createdAt: string;
  updatedAt: string;
}

/** A Web Admin portal login (role 'superadmin'). fullName is firstName + middleName + lastName. */
export interface AdminSuperAdmin {
  id: string;
  firstName: string;
  middleName: string;
  lastName: string;
  fullName: string;
  username: string;
  email: string;
  phone: string;
  isActive: boolean;
  accountStatus: 'active' | 'deactivated';
  createdAt: string | null;
  updatedAt: string | null;
}

export interface AdminSuperAdminPayload {
  firstName: string;
  middleName?: string;
  lastName: string;
  email: string;
  username?: string;
  phone?: string;
  /** Required when creating; leave out on edit to keep the current password. */
  password?: string;
}

export interface KioskAssignmentRecord {
  id: number;
  kioskId: string;
  kioskName: string;
  kioskCity: string;
  kioskAddress: string;
  kioskStatus: KioskOperatingStatus;
  buyerId: string;
  buyerName: string;
  buyerEmail: string;
  buyerCompany: string;
  buyerIsActive: boolean;
  assignedBy: string;
  notes: string;
  assignedAt: string;
}

export interface AdminOverviewData {
  totalKiosks: number;
  activeKiosks: number;
  inactiveKiosks: number;
  assignedKiosks: number;
  unassignedKiosks: number;
  statusBreakdown: {
    online: number;
    busy: number;
    maintenance: number;
    offline: number;
  };
  totalBuyers: number;
  activeBuyers: number;
  invitedBuyers: number;
  deactivatedBuyers: number;
  kiosks: AdminKiosk[];
  recentBuyers: AdminBuyer[];
  // Live Zamboanga Fleet Telemetry Statistics
  fleetCity?: string;
  totalRevenue?: number;
  totalOrders?: number;
  uptimePct?: number;
  serviceDistribution?: {
    disinfectant: number;
    deodorizer: number;
    combo: number;
    dryerAddon: number;
  };
  /** Orders keyed by shoe type name (Leather Shoes, Canvas Shoes, ... + custom types) */
  categoryDistribution?: Record<string, number>;
  categoryBreakdown?: CategoryBreakdownItem[];
  hourlyActivity?: HourlyActivityBucket[];
  fleetHealthPercent?: number;
  fleetConsumables?: {
    disinfectantPercent?: number;
    deodorizerPercent?: number;
    waterPercent: number;
    soapPercent: number;
  };
  recentActivity?: KioskRecentActivity[];
  pendingInquiriesCount?: number;
}

export interface KioskRecentActivity {
  id: string;
  orderId?: string;
  kioskId: string;
  serviceName: string;
  shoeType: string;
  amount: number;
  paymentMethod: string;
  status: string;
  timestamp: string;
}

export interface CustomerInquiry {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  preferredLocation: string;
  inquiryType: string;
  estimatedPairs?: string;
  message?: string;
  status: 'pending' | 'contacted' | 'completed' | 'cancelled';
  adminNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BuyerInvitationInfo {
  userId: string;
  username: string;
  email: string;
  fullName: string;
  companyName: string | null;
  role: string;
  assignedKioskIds: string[];
  assignedKiosks?: Array<{
    id: string;
    name: string;
    city: string;
    address: string;
    location: string;
    status: string;
    launcherUrl?: string;
  }>;
}
