export type InstallSource = 'play_store' | 'pwa' | 'web';
export type AppLanguage = 'es' | 'en' | 'pt';

export interface ElitePlanConfig {
  status: 'active' | 'inactive' | 'pending';
  planType: string;
  expiresAt?: string;
  activatedAt?: string;
  activatedBy?: string;
  adminNotes?: string;
}

export interface RegisteredUser {
  id: string;
  fullName: string;
  idNumber: string;
  email: string;
  phone?: string;
  country: string;
  specialty: string;
  subspecialty?: string;
  workplace?: string;
  medicalLicenseNumber?: string;
  collegeRegistration?: string;
  role?: 'admin' | 'user';
  isAdmin?: boolean;
  device?: string;
  platform?: 'android' | 'ios' | 'pc';
  isInstalledPWA?: boolean;
  installSource?: InstallSource;
  appLanguage?: AppLanguage;
  appVersion?: string;
  syncedFrom?: string;
  recoveredFrom?: string;
  verified?: boolean;
  registeredAt: string;
  createdAt?: string;
  deviceInfo?: string;
  lastActiveAt?: string;
  updatedAt?: string;
  isPro?: boolean;
  avatarUrl?: string;
  digitalSignatureUrl?: string;
  digitalStampUrl?: string;
  hasDigitalSignature?: boolean;
  hasDigitalStamp?: boolean;
  autoSendConfig?: {
    autoSendWhatsApp?: boolean;
    autoSendEmail?: boolean;
    defaultRecipientPhone?: string;
    defaultRecipientEmail?: string;
  };
  elitePlan?: ElitePlanConfig;
}

export interface RegistrationStatsSummary {
  totalUsers: number;
  realDoctors: number;
  standardDoctors: number;
  adminCount: number;
  eliteUsers: number;
  activeElite: number;
  pendingElite: number;
  inactiveElite: number;
  activeToday: number;
  newLast7Days: number;
  playStoreUsers: number;
  countriesCount: Record<string, number>;
  specialtiesCount?: Record<string, number>;
  lastRegistration?: string;
  cloudStatus?: 'cloud' | 'server_cache' | 'local_cache' | 'quota_limited';
  hasMore?: boolean;
  error?: string;
}

export type DoctorUser = RegisteredUser;
