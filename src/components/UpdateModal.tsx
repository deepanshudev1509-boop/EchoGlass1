import { Check, Download } from 'lucide-react';
import { useEffect } from 'react';
import { sanitizeApkUrl, type UpdateManifest } from '../services/updateCheck';
import type { LogoAnimation, LogoStyle } from '../types';
import { GlassLogo } from './GlassLogo';

interface UpdateModalProps {
  manifest: UpdateManifest;
  force: boolean;
  iconUrl?: string;
  logoStyle?: LogoStyle;
  logoAnimation?: LogoAnimation;
  glowColor?: string;
  onLater: () => void;
}

export function UpdateModal({
  manifest,
  force,
  iconUrl,
  logoStyle = 'neon-icon',
  logoAnimation = 'pulse',
  glowColor,
  onLater,
}: UpdateModalProps) {
  const safeUrl = sanitizeApkUrl(manifest.downloadUrl || manifest.apkUrl);
  const changesList = manifest.changes.length > 0 ? manifest.changes : [manifest.notes];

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
      className="fixed inset-0 z-[120] flex items-center justify-center overscroll-none bg-black/70 p-5 backdrop-blur-md"
      style={{ touchAction: 'none' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-modal-title"
      onClick={() => {
        if (!force) onLater();
      }}
    >
      <div
        className="animate-zoom-in liquid-glass-strong w-full max-w-[348px] space-y-5 rounded-[30px] border border-white/25 p-6 text-center shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* EchoGlass icon with soft glow */}
        <div className="relative mx-auto flex h-20 w-20 items-center justify-center">
          <div
            className="pointer-events-none absolute inset-0 rounded-full blur-xl opacity-75"
            style={{
              background: glowColor || 'var(--accent-color)',
            }}
            aria-hidden="true"
          />
          <div className="relative z-10">
            <GlassLogo
              size={72}
              isPlaying
              logoStyle={logoStyle}
              logoAnimation={logoAnimation}
              glowColor={glowColor}
              iconUrl={iconUrl}
            />
          </div>
        </div>

        {/* Title and version headline */}
        <div className="space-y-1">
          <h2
            id="update-modal-title"
            className="font-display glass-text-primary text-xl font-bold tracking-tight"
          >
            {manifest.title || 'New Update Available'}
          </h2>
          <p className="text-sm font-semibold" style={{ color: 'var(--accent-color)' }}>
            Version {manifest.latestVersion} is here
          </p>
        </div>

        {/* What's new checklist */}
        {changesList.length > 0 && (
          <div className="liquid-glass-subtle rounded-2xl border border-white/10 p-3.5 text-left">
            <p className="glass-text-muted mb-2.5 text-[11px] font-semibold uppercase tracking-[0.08em]">
              What&apos;s new
            </p>
            <ul className="eg-scrollable no-scrollbar max-h-40 space-y-2">
              {changesList.map((item, idx) => (
                <li key={`${idx}-${item}`} className="flex items-start gap-2.5 text-xs leading-relaxed">
                  <span
                    className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full"
                    style={{
                      backgroundColor: 'rgba(var(--accent-rgb), 0.2)',
                      color: 'var(--accent-color)',
                    }}
                  >
                    <Check className="h-2.5 w-2.5 stroke-[3]" />
                  </span>
                  <span className="glass-text-primary">{item}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Action buttons */}
        <div className="space-y-2 pt-0.5">
          <button
            type="button"
            onClick={handleUpdateClick}
            disabled={!safeUrl}
            className="accent-button flex h-12 w-full items-center justify-center gap-2 rounded-full text-sm font-bold shadow-lg disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            <span>Update Now</span>
          </button>

          {!force && (
            <button
              type="button"
              onClick={onLater}
              className="mx-auto flex h-9 items-center justify-center rounded-full px-5 text-xs font-medium text-white/70 transition-colors hover:text-white active:scale-95"
            >
              Later
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
