import { useEffect, useRef } from 'react';
import { DEFAULT_WALLPAPER } from '../config';
import { getThemePreset } from '../data/themes';
import type { AppSettings, Song } from '../types';

interface LiveBackgroundProps {
  settings: AppSettings;
  currentSong: Song | null;
}

function ParticleCanvas({ mode }: { mode: 'stars' | 'snow' | 'bubbles' }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    const resize = () => {
      canvas.width = canvas.offsetWidth || 430;
      canvas.height = canvas.offsetHeight || 860;
    };
    resize();
    window.addEventListener('resize', resize);

    const count = mode === 'stars' ? 75 : mode === 'snow' ? 52 : 28;
    const particles = Array.from({ length: count }).map(() => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r:
        mode === 'stars'
          ? 0.8 + Math.random() * 1.8
          : mode === 'snow'
            ? 1.2 + Math.random() * 2.8
            : 5 + Math.random() * 16,
      vx: mode === 'bubbles' ? (Math.random() - 0.5) * 0.35 : (Math.random() - 0.5) * 0.28,
      vy:
        mode === 'stars'
          ? 0
          : mode === 'snow'
            ? 0.45 + Math.random() * 0.9
            : -(0.35 + Math.random() * 0.75),
      phase: Math.random() * Math.PI * 2,
      alpha: mode === 'bubbles' ? 0.14 + Math.random() * 0.22 : 0.4 + Math.random() * 0.6,
    }));

    const render = (time: number) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (const p of particles) {
        if (!prefersReduced) {
          p.x += p.vx + (mode !== 'stars' ? Math.sin(time * 0.0008 + p.phase) * 0.15 : 0);
          p.y += p.vy;
        }

        if (p.y > canvas.height + 24) {
          p.y = -12;
          p.x = Math.random() * canvas.width;
        } else if (p.y < -28) {
          p.y = canvas.height + 20;
          p.x = Math.random() * canvas.width;
        }
        if (p.x > canvas.width + 24) p.x = -12;
        if (p.x < -24) p.x = canvas.width + 12;

        if (mode === 'stars') {
          const twinkle = 0.45 + 0.55 * Math.sin(time * 0.002 + p.phase);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 255, 255, ${p.alpha * twinkle})`;
          ctx.fill();
        } else if (mode === 'snow') {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(241, 245, 249, ${p.alpha * 0.75})`;
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 255, 255, ${p.alpha * 0.24})`;
          ctx.fill();
          ctx.strokeStyle = `rgba(255, 255, 255, ${p.alpha * 0.85})`;
          ctx.lineWidth = 1;
          ctx.stroke();
          // Tiny bubble specular highlight
          ctx.beginPath();
          ctx.arc(p.x - p.r * 0.3, p.y - p.r * 0.3, p.r * 0.22, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 255, 255, ${p.alpha * 1.1})`;
          ctx.fill();
        }
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [mode]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
    />
  );
}

export function LiveBackground({ settings, currentSong }: LiveBackgroundProps) {
  const preset = getThemePreset(settings.themePreset);
  const photoSrc = settings.backgroundImage || DEFAULT_WALLPAPER;
  const blurFilter = settings.bgBlur > 0 ? `blur(${settings.bgBlur}px)` : undefined;
  const darknessAlpha = Math.max(0, Math.min(0.85, settings.bgDarkness / 100));

  return (
    <div className="pointer-events-none fixed inset-y-0 left-1/2 w-full max-w-[430px] -translate-x-1/2 overflow-hidden">
      {/* Base theme gradient always present underneath */}
      <div
        className={`absolute inset-0 transition-all duration-700 ${
          settings.bgMode === 'animated-gradient' ? 'animate-gradient-flow' : ''
        }`}
        style={{
          background:
            settings.bgMode === 'animated-gradient' ? preset.animatedGradient : preset.gradient,
          filter: blurFilter,
        }}
      />

      {/* User photo or default wallpaper */}
      {settings.bgMode === 'photo' && (
        <img
          src={photoSrc}
          alt=""
          className="absolute inset-0 h-full w-full scale-105 object-cover transition-all duration-500"
          style={{ filter: blurFilter }}
        />
      )}

      {/* Playing song cover blur */}
      {settings.bgMode === 'cover-blur' && currentSong && (
        <img
          src={currentSong.thumbnail}
          alt=""
          referrerPolicy="no-referrer"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).src = currentSong.fallbackCover;
          }}
          className="absolute inset-0 h-full w-full scale-125 object-cover saturate-150 transition-all duration-700"
          style={{ filter: `blur(${Math.max(22, settings.bgBlur)}px)` }}
        />
      )}

      {/* Live canvas particles */}
      {(settings.bgMode === 'stars' ||
        settings.bgMode === 'snow' ||
        settings.bgMode === 'bubbles') && <ParticleCanvas mode={settings.bgMode} />}

      {/* Darkness + theme glow tint overlay */}
      <div
        className="absolute inset-0 transition-all duration-500"
        style={{
          background:
            settings.themeMode === 'light'
              ? `linear-gradient(180deg, rgba(255,255,255,${Math.max(0.18, 0.55 - darknessAlpha * 0.45)}) 0%, rgba(var(--accent-rgb), 0.14) 55%, rgba(15,23,42,${darknessAlpha * 0.4}) 100%)`
              : `linear-gradient(180deg, rgba(var(--accent-rgb), 0.14) 0%, rgba(6,10,18,${darknessAlpha}) 58%, rgba(4,6,12,${Math.min(0.92, darknessAlpha + 0.24)}) 100%)`,
        }}
      />
    </div>
  );
}
