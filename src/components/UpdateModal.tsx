import React from 'react';
import {
  X,
  Download,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { useUpdateStore } from '../stores/updateStore';
import { useEditorStore } from '../stores/editorStore';

function formatBytes(bytes?: number) {
  if (!bytes || bytes <= 0) return '';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const UpdateModal: React.FC = () => {
  const {
    isModalOpen,
    closeUpdateModal,
    appVersion,
    platform,
    checkResult,
    isDownloading,
    downloadProgress,
    downloadResult,
    isInstalling,
    lastError,
    downloadUpdate,
    installUpdate,
    skipUpdate,
  } = useUpdateStore();
  const { isDirty } = useEditorStore();

  if (!isModalOpen || !checkResult) return null;

  const isMac = platform === 'darwin';
  const verifiedReady = Boolean(downloadResult?.success && downloadResult.filePath);

  return (
    <div className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 select-none">
      <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl overflow-hidden text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/60">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-500/20 border border-sky-500/30 flex items-center justify-center text-sky-400">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-sm font-bold text-white">Software Update Available</h3>
                {checkResult.recommended && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    Recommended
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 font-mono">
                v{appVersion} → v{checkResult.latestVersion}
                {checkResult.sizeBytes ? ` • ${formatBytes(checkResult.sizeBytes)}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeUpdateModal}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            aria-label="Close update dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {/* License preservation guarantee */}
          <div className="flex items-start space-x-2.5 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-200">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-emerald-300">License Key &amp; Validity Preserved</p>
              <p className="text-[11px] text-emerald-200/80 mt-0.5">
                Updating keeps your activated Pro license key, remaining validity period, local settings, and backups completely intact. You choose when to update.
              </p>
            </div>
          </div>

          {/* Unsaved work warning */}
          {isDirty && (
            <div className="flex items-start space-x-2.5 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <p className="text-[11px]">
                You currently have unsaved edits in your open PDF. Please save your document before installing the update.
              </p>
            </div>
          )}

          {/* Release Notes */}
          {checkResult.releaseNotes && checkResult.releaseNotes.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                What&apos;s New in v{checkResult.latestVersion}
              </p>
              <div className="max-h-36 overflow-y-auto rounded-xl bg-slate-950/70 border border-slate-800 p-3 space-y-1 text-xs text-slate-300">
                {checkResult.releaseNotes.map((line, idx) => (
                  <p key={idx} className="leading-relaxed">
                    {line}
                  </p>
                ))}
              </div>
            </div>
          )}

          {/* Download Progress */}
          {isDownloading && downloadProgress && (
            <div className="space-y-2 p-3 rounded-xl bg-slate-950/70 border border-slate-800">
              <div className="flex items-center justify-between text-xs">
                <span className="text-sky-300 font-medium flex items-center space-x-1.5">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Downloading &amp; verifying SHA-256…</span>
                </span>
                <span className="font-mono text-slate-300">{downloadProgress.percent}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-sky-500 transition-all duration-200"
                  style={{ width: `${downloadProgress.percent}%` }}
                />
              </div>
              <p className="text-[10px] font-mono text-slate-500">
                {formatBytes(downloadProgress.receivedBytes)}
                {downloadProgress.totalBytes ? ` / ${formatBytes(downloadProgress.totalBytes)}` : ''}
              </p>
            </div>
          )}

          {/* Verified Ready */}
          {verifiedReady && (
            <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-500/30 space-y-1 text-xs">
              <div className="flex items-center space-x-1.5 text-sky-300 font-semibold">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>
                  {downloadResult?.verified
                    ? 'Installer Downloaded & SHA-256 Verified'
                    : 'Installer Downloaded & Ready'}
                </span>
              </div>
              {downloadResult?.sha256 && (
                <p className="text-[10px] font-mono text-slate-400 break-all">
                  SHA-256: {downloadResult.sha256}
                </p>
              )}
              {isMac && (
                <p className="text-[11px] text-slate-300 pt-1">
                  Clicking Install will open the verified <code className="text-sky-300">.dmg</code>. Drag NovaPDFPro into Applications to replace the app — your license stays active.
                </p>
              )}
            </div>
          )}

          {/* Error */}
          {lastError && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
              {lastError}
            </div>
          )}
        </div>

        {/* Footer Decision Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 border-t border-slate-800 bg-slate-950/60">
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={() => void skipUpdate()}
              disabled={isDownloading || isInstalling}
              className="px-3 py-1.5 rounded-lg text-xs text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors disabled:opacity-40"
            >
              Skip This Version
            </button>
            {checkResult.releasePageUrl && (
              <button
                type="button"
                onClick={() => window.electronAPI?.openExternalUrl(checkResult.releasePageUrl!)}
                className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs text-slate-400 hover:text-sky-300 transition-colors"
              >
                <span>Release Page</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={closeUpdateModal}
              disabled={isDownloading || isInstalling}
              className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors disabled:opacity-40"
            >
              Remind Me Later
            </button>

            {verifiedReady ? (
              <button
                type="button"
                onClick={() => void installUpdate()}
                disabled={isInstalling}
                className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow transition-colors disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isInstalling ? 'Launching…' : isMac ? 'Open Verified DMG' : 'Install & Restart'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void downloadUpdate()}
                disabled={isDownloading || !checkResult.downloadUrl}
                className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold shadow transition-colors disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isDownloading ? 'Downloading…' : 'Download Update'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
