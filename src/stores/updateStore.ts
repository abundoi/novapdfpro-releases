import { create } from 'zustand';
import type {
  UpdateCheckResult,
  UpdateDownloadProgress,
  UpdateDownloadResult,
  UpdatePreferences,
} from '../types/electron';

interface UpdateState {
  appVersion: string;
  platform: string;
  arch: string;
  prefs: UpdatePreferences;
  checkResult: UpdateCheckResult | null;
  isChecking: boolean;
  isDownloading: boolean;
  downloadProgress: UpdateDownloadProgress | null;
  downloadResult: UpdateDownloadResult | null;
  isInstalling: boolean;
  isModalOpen: boolean;
  lastError: string | null;

  initUpdateState: () => Promise<void>;
  checkForUpdates: (manual?: boolean) => Promise<UpdateCheckResult | null>;
  downloadUpdate: () => Promise<UpdateDownloadResult | null>;
  installUpdate: () => Promise<{ success: boolean; error?: string }>;
  skipUpdate: () => Promise<void>;
  setAutoCheck: (enabled: boolean) => Promise<void>;
  openUpdateModal: () => void;
  closeUpdateModal: () => void;
}

const DEFAULT_PREFS: UpdatePreferences = {
  autoCheckOnStartup: true,
  skippedVersion: null,
  lastCheckedAt: null,
};

const CHECK_COOLDOWN_MS = 24 * 60 * 60 * 1000;

export const useUpdateStore = create<UpdateState>((set, get) => ({
  appVersion: '1.33.0',
  platform: 'win32',
  arch: 'x64',
  prefs: DEFAULT_PREFS,
  checkResult: null,
  isChecking: false,
  isDownloading: false,
  downloadProgress: null,
  downloadResult: null,
  isInstalling: false,
  isModalOpen: false,
  lastError: null,

  initUpdateState: async () => {
    if (!window.electronAPI) return;
    try {
      const [info, prefs] = await Promise.all([
        window.electronAPI.getAppInfo?.(),
        window.electronAPI.updateGetPrefs?.(),
      ]);
      const resolvedPrefs = prefs || DEFAULT_PREFS;
      set({
        appVersion: info?.version || '1.32.0',
        platform: info?.platform || 'win32',
        arch: info?.arch || 'x64',
        prefs: resolvedPrefs,
      });

      // Respect user's autoCheckOnStartup preference & 24h cooldown
      if (resolvedPrefs.autoCheckOnStartup && window.electronAPI.updateCheck) {
        const lastMs = resolvedPrefs.lastCheckedAt ? Date.parse(resolvedPrefs.lastCheckedAt) : 0;
        const shouldCheckNow = !lastMs || Date.now() - lastMs > CHECK_COOLDOWN_MS;
        if (shouldCheckNow) {
          void get().checkForUpdates(false);
        }
      }
    } catch {
      // Non-fatal in offline/browser mode
    }
  },

  checkForUpdates: async (manual = false) => {
    if (!window.electronAPI?.updateCheck) return null;
    set({ isChecking: true, lastError: null });
    try {
      const result = await window.electronAPI.updateCheck({ manual });
      set({
        checkResult: result,
        prefs: result.prefs || get().prefs,
        isChecking: false,
        lastError: result.success ? null : result.error || null,
        isModalOpen: manual && result.updateAvailable ? true : get().isModalOpen,
      });
      return result;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to check for updates';
      set({ isChecking: false, lastError: msg });
      return null;
    }
  },

  downloadUpdate: async () => {
    const { checkResult } = get();
    if (!window.electronAPI?.updateDownload || !checkResult?.downloadUrl) {
      return null;
    }
    set({
      isDownloading: true,
      downloadProgress: { receivedBytes: 0, totalBytes: checkResult.sizeBytes || 0, percent: 0 },
      downloadResult: null,
      lastError: null,
    });

    const unsubscribe = window.electronAPI.onUpdateDownloadProgress?.((progress) => {
      set({ downloadProgress: progress });
    });

    try {
      const res = await window.electronAPI.updateDownload({
        downloadUrl: checkResult.downloadUrl,
        assetName: checkResult.assetName,
        expectedSha256: checkResult.expectedSha256,
      });
      set({
        isDownloading: false,
        downloadResult: res,
        lastError: res.success ? null : res.error || 'Download failed',
      });
      return res;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Update download failed';
      set({ isDownloading: false, lastError: msg });
      return { success: false, error: msg };
    } finally {
      if (typeof unsubscribe === 'function') unsubscribe();
    }
  },

  installUpdate: async () => {
    const { downloadResult } = get();
    if (!window.electronAPI?.updateInstall || !downloadResult?.filePath) {
      return { success: false, error: 'No verified update file ready to install.' };
    }
    set({ isInstalling: true, lastError: null });
    try {
      const res = await window.electronAPI.updateInstall({ filePath: downloadResult.filePath });
      set({ isInstalling: false, lastError: res.success ? null : res.error || 'Could not launch installer' });
      return res;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Installer launch failed';
      set({ isInstalling: false, lastError: msg });
      return { success: false, error: msg };
    }
  },

  skipUpdate: async () => {
    const latest = get().checkResult?.latestVersion || null;
    if (window.electronAPI?.updateSkipVersion && latest) {
      const nextPrefs = await window.electronAPI.updateSkipVersion(latest);
      set((state) => ({
        prefs: nextPrefs,
        isModalOpen: false,
        checkResult: state.checkResult
          ? { ...state.checkResult, isSkipped: true, shouldPrompt: false }
          : null,
      }));
    } else {
      set({ isModalOpen: false });
    }
  },

  setAutoCheck: async (enabled) => {
    if (!window.electronAPI?.updateSetPrefs) return;
    const nextPrefs = await window.electronAPI.updateSetPrefs({ autoCheckOnStartup: enabled });
    set({ prefs: nextPrefs });
  },

  openUpdateModal: () => set({ isModalOpen: true, lastError: null }),
  closeUpdateModal: () => set({ isModalOpen: false }),
}));
