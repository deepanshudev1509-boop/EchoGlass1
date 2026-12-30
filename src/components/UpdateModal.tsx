import { Download, Sparkles } from 'lucide-react';
import { useEffect } from 'react';
import { sanitizeApkUrl, type UpdateManifest } from '../services/updateCheck';

interface UpdateModalProps {
  manifest: UpdateManifest;
  force: boolean;
  onLater: () => void;
}

export function UpdateModal({ manifest, force, onLater }: UpdateModalProps) {
  const safeUrl = sanitizeApkUrl(manifest.apkUrl);

  // Prevent Escape closing when force update is required
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !force) {
        onLater();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [force, onLater]);

  const handleUpdateClick = () => {
    if (!safeUrl) return;
    const anchor = document.createElement('a');
    anchor.href = safeUrl;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 p-5 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-modal-title"
      onClick={() => {
        if (!force) onLater();
      }}
    >
      <div
        className="animate-zoom-in liquid-glass-strong w-full max-w-[340px] space-y-4 rounded-[30px] border border-white/25 p-6 text-center shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="mx-auto flex h-14 w-14 items-center justify-center rounded-full"
          style={{
            background: 'rgba(var(--accent-rgb), 0.2)',
            color: 'var(--accent-color)',
            boxShadow: '0 0 26px -4px rgba(var(--accent-rgb), 0.6)',
          }}
        >
          <Sparkles className="h-7 w-7" />
        </div>

        <div className="space-y-1.5">
          <h2
            id="update-modal-title"
            className="font-display glass-text-primary text-xl font-bold tracking-tight"
          >
            New Update Available
          </h2>
          <p className="text-xs font-semibold" style={{ color: 'var(--accent-color)' }}>
            Version {manifest.latestVersion} is ready
          </p>
        </div>

        <p className="glass-text-secondary text-sm leading-relaxed">
          {force ? 'Please update EchoGlass to continue.' : manifest.notes}
        </p>

        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={handleUpdateClick}
            disabled={!safeUrl}
            className="accent-button flex h-12 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            <span>Update Now</span>
          </button>

          {!force && (
            <button
              type="button"
              onClick={onLater}
              className="liquid-glass-button glass-text-primary flex h-11 w-full items-center justify-center rounded-full text-sm font-semibold"
            >
              Later
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
