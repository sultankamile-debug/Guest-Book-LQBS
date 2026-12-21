export type AppRole = 'SUPER_ADMIN' | 'ADMIN_TU' | 'KEPALA_SEKOLAH';

export type VisitStatus = 'SEDANG BERKUNJUNG' | 'SELESAI BERKUNJUNG';

export interface AppUser {
  id: number;
  uid: string | null;
  username: string | null;
  email: string;
  name: string;
  role: AppRole;
  phone: string;
  department: string;
  isActive: boolean;
  hasPassword?: boolean;
  lastLoginAt?: string | null;
  createdAt?: string;
}

export interface GuestCategory {
  id: number;
  name: string;
  description: string;
  sortOrder: number;
  isActive: boolean;
}

export interface VisitPurpose {
  id: number;
  name: string;
  description: string;
  sortOrder: number;
  isActive: boolean;
}

export interface SchoolDepartment {
  id: number;
  name: string;
  headName: string;
  whatsappNumber: string;
  isActive: boolean;
}

export interface ApplicationSettings {
  id?: number;
  schoolName: string;
  schoolShortName: string;
  tagline: string;
  logoUrl: string;
  address: string;
  phone: string;
  whatsapp: string;
  email: string;
  operatingHours: string;
  principalName: string;
  receptionistName: string;
  visitNumberPrefix: string;
  visitNumberSeparator: string;
  visitNumberPadding: number;
  welcomeMessage: string;
  blessingMessage: string;
  thankYouMessage: string;
  enableGuestPhoto: boolean;
  enableWhatsappNotif: boolean;
  qrTargetUrl: string;
  whatsappEnvConfigured?: boolean;
}

export interface PublicConfig {
  settings: Omit<ApplicationSettings, 'whatsappEnvConfigured'>;
  categories: GuestCategory[];
  purposes: VisitPurpose[];
  departments: SchoolDepartment[];
}

export interface VisitReceipt {
  visitNumber: string;
  receiptToken: string;
  visitDate: string;
  checkInTime: string;
  guestName: string;
  gender: string;
  whatsapp: string;
  institution: string;
  categoryName: string;
  purposeName: string;
  personToMeet: string;
  departmentName: string;
  partySize: number;
  notes: string;
  status: VisitStatus;
  thankYouMessage: string;
  schoolName: string;
  schoolAddress: string;
  schoolLogoUrl: string;
}

export interface AdminVisitRow {
  id: number;
  visitNumber: string;
  visitDate: string;
  checkInTime: string;
  checkOutTime: string | null;
  durationMinutes: number | null;
  status: VisitStatus;
  guestId: number;
  guestName: string;
  gender: string;
  whatsapp: string;
  institution: string;
  address: string;
  email: string;
  categoryId: number;
  categoryName: string;
  purposeId: number;
  purposeName: string;
  departmentId: number | null;
  departmentName: string;
  personToMeet: string;
  notes: string;
  partySize: number;
  photoDataUrl: string;
  receiptToken: string;
}

export interface NotificationItem {
  id: number;
  visitId: number;
  title: string;
  message: string;
  guestName: string;
  purposeName: string;
  personToMeet: string;
  whatsappStatus: string;
  isRead: boolean;
  createdAt: string;
}

export interface AuditLogItem {
  id: number;
  userId: number | null;
  userEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

export interface DashboardData {
  stats: {
    todayCount: number;
    monthCount: number;
    yearCount: number;
    activeNowCount: number;
    parentCount: number;
    institutionCount: number;
    publicCount: number;
    unreadNotifCount: number;
  };
  dailySeries: { date: string; label: string; count: number }[];
  monthlySeries: { month: string; count: number }[];
  categorySeries: { name: string; count: number }[];
  purposeSeries: { name: string; count: number }[];
  recentVisits: AdminVisitRow[];
  notifications: NotificationItem[];
}

export interface ReportSummary {
  periodLabel: string;
  totalVisits: number;
  totalGuestsCount: number;
  activeCount: number;
  completedCount: number;
  avgDurationMinutes: number;
  byCategory: { name: string; count: number }[];
  byPurpose: { name: string; count: number }[];
  byInstitution: { name: string; count: number }[];
  byPerson: { name: string; count: number }[];
  visits: AdminVisitRow[];
}
