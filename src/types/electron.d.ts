export interface ElectronFileResult {
  filePath: string;
  name: string;
  size: number;
  lastModified: number;
  data: Uint8Array | number[];
}

export interface ElectronSaveResult {
  success: boolean;
  filePath: string;
}

export interface PdfAssociationStatus {
  supported: boolean;
  isRegisteredOpenWith: boolean;
  isDefaultReader: boolean;
  currentProgId: string;
  exePath?: string;
}

export interface ElectronAPI {
  isTestMode?: boolean;

  minimize: () => Promise<void>;
  maximize: () => Promise<void>;
  close: () => Promise<void>;
  isMaximized: () => Promise<boolean>;
  onMaximizedChange: (callback: (isMax: boolean) => void) => void;

  openPdfDialog: (filePath?: string) => Promise<ElectronFileResult | null>;
  consumeInitialPdf?: () => Promise<ElectronFileResult | null>;
  onOpenPdfFile?: (callback: (payload: ElectronFileResult) => void) => () => void;
  openMultiplePdfsDialog: () => Promise<ElectronFileResult[]>;
  savePdfDialog: (options: { defaultName: string; data: Uint8Array | number[] }) => Promise<ElectronSaveResult | null>;

  saveBackup: (options: { name: string; data: Uint8Array | number[] }) => Promise<{ success: boolean; path?: string; error?: string }>;
  listBackups: () => Promise<Array<{ filename: string; path: string; size: number; mtime: number }>>;
  getAppInfo: () => Promise<{
    isPortable: boolean;
    baseStorageDir: string;
    paths: Record<string, string>;
    version: string;
    platform: string;
    arch: string;
  }>;
  checkFileExists?: (filePath: string) => Promise<{ exists: boolean; filePath: string }>;

  getPdfAssociationStatus?: () => Promise<PdfAssociationStatus>;
  registerOpenWith?: () => Promise<{ success: boolean; error?: string; status?: PdfAssociationStatus }>;
  setDefaultPdfReader?: () => Promise<{
    success: boolean;
    openedWindowsSettings?: boolean;
    error?: string;
    status?: PdfAssociationStatus;
  }>;

  checkOllama: (endpoint?: string) => Promise<{
    available: boolean;
    models: string[];
    latencyMs?: number;
    endpoint?: string;
    version?: string;
    warning?: string;
    error?: string;
  }>;
  generateOllama: (payload: { endpoint?: string; model?: string; prompt: string; systemPrompt?: string }) => Promise<{ success: boolean; response?: string; error?: string }>;

  licenseGetStatus: () => Promise<LicenseStatusPayload>;
  licenseActivate: (payload: { licenseKey: string; portalUrl?: string }) => Promise<{ success: boolean; error?: string; status?: LicenseStatusPayload }>;
  licenseImportOffline: (payload: { token: string }) => Promise<{ success: boolean; error?: string; status?: LicenseStatusPayload }>;
  licenseRefresh: (payload?: { portalUrl?: string }) => Promise<{ success: boolean; error?: string; status?: LicenseStatusPayload }>;
  licenseDeactivate: (payload?: { portalUrl?: string }) => Promise<{ success: boolean; error?: string; status?: LicenseStatusPayload }>;
  licenseSyncTrial: (payload?: { portalUrl?: string }) => Promise<{ success: boolean; expired?: boolean; offline?: boolean; error?: string; status?: LicenseStatusPayload }>;
  licenseSetMode?: (mode: 'FREE' | 'TRIAL') => Promise<LicenseStatusPayload>;
  openExternalUrl: (url: string) => Promise<boolean>;

  updateGetPrefs?: () => Promise<UpdatePreferences>;
  updateSetPrefs?: (patch: Partial<UpdatePreferences>) => Promise<UpdatePreferences>;
  updateSkipVersion?: (version: string | null) => Promise<UpdatePreferences>;
  updateCheck?: (opts?: { manual?: boolean }) => Promise<UpdateCheckResult>;
  updateDownload?: (payload: {
    downloadUrl: string;
    assetName?: string | null;
    expectedSha256?: string | null;
  }) => Promise<UpdateDownloadResult>;
  updateInstall?: (payload: { filePath: string }) => Promise<{
    success: boolean;
    launched?: boolean;
    quitting?: boolean;
    error?: string;
  }>;
  onUpdateDownloadProgress?: (callback: (progress: UpdateDownloadProgress) => void) => () => void;
}

export interface UpdatePreferences {
  autoCheckOnStartup: boolean;
  skippedVersion: string | null;
  lastCheckedAt: string | null;
}

export interface UpdateCheckResult {
  success: boolean;
  offline: boolean;
  currentVersion: string;
  latestVersion?: string;
  releaseName?: string;
  releaseDate?: string;
  releaseNotes?: string[];
  recommended?: boolean;
  updateAvailable: boolean;
  shouldPrompt?: boolean;
  isSkipped?: boolean;
  assetName?: string | null;
  downloadUrl?: string | null;
  sizeBytes?: number;
  expectedSha256?: string | null;
  releasePageUrl?: string;
  error?: string;
  prefs?: UpdatePreferences;
}

export interface UpdateDownloadProgress {
  receivedBytes: number;
  totalBytes: number;
  percent: number;
}

export interface UpdateDownloadResult {
  success: boolean;
  filePath?: string;
  sha256?: string;
  verified?: boolean;
  error?: string;
}

export interface LicenseStatusPayload {
  tier: 'FREE' | 'TRIAL' | 'PRO';
  status: string;
  email?: string;
  plan?: string;
  licenseKeyMasked?: string;
  maxSeats?: number;
  offlineValidUntil?: number;
  currentPeriodEnd?: number;
  portalUrl: string;
  machineFingerprint: string;
  deviceName: string;
  trialDaysRemaining: number;
  trialEndsAt?: number;
  trialExpired?: boolean;
  trialAnchored?: boolean;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}
