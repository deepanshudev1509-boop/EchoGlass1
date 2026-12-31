import { useEffect, useRef } from 'react';
import { DEFAULT_WALLPAPER } from '../config';
import { getSeasonalTheme, getThemePreset } from '../data/themes';
import type { AppSettings, BackgroundMode, Song } from '../types';

interface LiveBackgroundProps {
  settings: AppSettings;
  currentSong: Song | null;
}

type ParticleKind = 'stars' | 'snow' | 'bubbles' | 'rain' | 'confetti' | 'diyas' | 'hearts';

function ParticleCanvas({ mode }: { mode: ParticleKind }) {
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

    const confettiColors = ['#ec4899', '#22d3ee', '#fbbf24', '#a855f7', '#4ade80'];
    const count =
      mode === 'stars' ? 75 : mode === 'rain' ? 68 : mode === 'snow' ? 52 : mode === 'confetti' ? 42 : 24;

    const particles = Array.from({ length: count }).map((_, i) => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r:
        mode === 'stars'
          ? 0.8 + Math.random() * 1.8
          : mode === 'snow'
            ? 1.4 + Math.random() * 2.8
            : mode === 'rain'
              ? 10 + Math.random() * 14
              : mode === 'diyas'
                ? 3 + Math.random() * 5
                : mode === 'hearts'
                  ? 5 + Math.random() * 7
                  : mode === 'confetti'
                    ? 4 + Math.random() * 5
                    : 5 + Math.random() * 15,
      vx:
        mode === 'rain'
          ? -1.2
          : mode === 'bubbles' || mode === 'diyas' || mode === 'hearts'
            ? (Math.random() - 0.5) * 0.35
            : (Math.random() - 0.5) * 0.4,
      vy:
        mode === 'stars'
          ? 0
          : mode === 'rain'
            ? 6.5 + Math.random() * 3.5
            : mode === 'snow' || mode === 'confetti'
              ? 0.55 + Math.random() * 1.1
              : -(0.4 + Math.random() * 0.7),
      phase: Math.random() * Math.PI * 2,
      alpha: mode === 'bubbles' ? 0.14 + Math.random() * 0.22 : 0.4 + Math.random() * 0.55,
      color: confettiColors[i % confettiColors.length],
    }));

    const render = (time: number) => {
      if (document.hidden) {
        rafId = window.requestAnimationFrame(render);
        return;
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (const p of particles) {
        if (!prefersReduced) {
          p.x += p.vx + (mode !== 'stars' && mode !== 'rain' ? Math.sin(time * 0.0008 + p.phase) * 0.2 : 0);
          p.y += p.vy;
        }

        if (p.y > canvas.height + 24) {
          p.y = -14;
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
          ctx.fillStyle = `rgba(241, 245, 249, ${p.alpha * 0.78})`;
          ctx.fill();
        } else if (mode === 'rain') {
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - 3, p.y + p.r);
          ctx.strokeStyle = `rgba(186, 230, 253, ${p.alpha * 0.5})`;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        } else if (mode === 'confetti') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(time * 0.002 + p.phase);
          ctx.fillStyle = p.color;
          ctx.globalAlpha = p.alpha * 0.7;
          ctx.fillRect(-p.r / 2, -p.r / 2, p.r, p.r * 0.65);
          ctx.restore();
        } else if (mode === 'diyas') {
          const glow = 0.55 + 0.45 * Math.sin(time * 0.004 + p.phase);
          const grad = ctx.createRadialGradient(p.x, p.y, 0.5, p.x, p.y, p.r * 2.8);
          grad.addColorStop(0, `rgba(254, 240, 138, ${0.9 * glow})`);
          grad.addColorStop(0.5, `rgba(251, 146, 60, ${0.42 * glow})`);
          grad.addColorStop(1, 'rgba(251, 146, 60, 0)');
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 2.8, 0, Math.PI * 2);
          ctx.fillStyle = grad;
          ctx.fill();
        } else if (mode === 'hearts') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.globalAlpha = p.alpha * 0.65;
          ctx.fillStyle = '#fb7185';
          const s = p.r * 0.14;
          ctx.beginPath();
          ctx.moveTo(0, 3 * s);
          ctx.bezierCurveTo(0, -1 * s, -6 * s, -1 * s, -6 * s, 3 * s);
          ctx.bezierCurveTo(-6 * s, 7 * s, 0, 10 * s, 0, 12 * s);
          ctx.bezierCurveTo(0, 10 * s, 6 * s, 7 * s, 6 * s, 3 * s);
          ctx.bezierCurveTo(6 * s, -1 * s, 0, -1 * s, 0, 3 * s);
          ctx.fill();
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 255, 255, ${p.alpha * 0.24})`;
          ctx.fill();
          ctx.strokeStyle = `rgba(255, 255, 255, ${p.alpha * 0.85})`;
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(p.x - p.r * 0.3, p.y - p.r * 0.3, p.r * 0.22, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 255, 255, ${p.alpha})`;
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

const PARTICLE_MODES: BackgroundMode[] = ['stars', 'snow', 'bubbles', 'rain', 'confetti', 'diyas', 'hearts'];

export function LiveBackground({ settings, currentSong }: LiveBackgroundProps) {
  const preset = getThemePreset(settings.themePreset);
  const seasonal = getSeasonalTheme(settings.seasonalTheme);
  const photoSrc = settings.backgroundImage || DEFAULT_WALLPAPER;
  const blurFilter = settings.bgBlur > 0 ? `blur(${settings.bgBlur}px)` : undefined;
  const darknessAlpha = Math.max(0, Math.min(0.85, settings.bgDarkness / 100));

  const effectiveMode: BackgroundMode = seasonal ? seasonal.bgMode : settings.bgMode;
  const baseGradient = seasonal
    ? seasonal.gradient
    : settings.gradientEnabled
      ? `linear-gradient(145deg, ${settings.gradientColor1}55 0%, #060a14 52%, ${settings.gradientColor2}55 100%)`
      : settings.bgMode === 'animated-gradient'
        ? preset.animatedGradient
        : preset.gradient;

  const isAnimatedGrad =
    !seasonal && (settings.bgMode === 'animated-gradient' || (settings.gradientEnabled && settings.gradientAnimated));

  const useFlatPresetBg = !settings.customBackgroundOverride && !seasonal && !settings.gradientEnabled;

  if (preset.id === 'amoled-pure' && useFlatPresetBg) {
    return (
      <div
        className="pointer-events-none fixed inset-y-0 left-1/2 w-full max-w-[430px] -translate-x-1/2"
        style={{ backgroundColor: '#000000' }}
        aria-hidden="true"
      />
    );
  }

  if (preset.id === 'cyberpunk-hud' && useFlatPresetBg) {
    return (
      <div
        className="hud-grid-bg pointer-events-none fixed inset-y-0 left-1/2 w-full max-w-[430px] -translate-x-1/2 overflow-hidden"
        style={{ backgroundColor: '#050A12' }}
        aria-hidden="true"
      >
        <div
          className="eg-parallax-bg absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 12% 0%, rgba(0, 229, 255, 0.08), transparent 45%), radial-gradient(circle at 92% 18%, rgba(255, 46, 99, 0.06), transparent 42%)',
          }}
        />
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-y-0 left-1/2 w-full max-w-[430px] -translate-x-1/2 overflow-hidden">
      <div
        className={`eg-parallax-bg absolute inset-0 transition-all duration-700 ${isAnimatedGrad ? 'animate-gradient-flow' : ''}`}
        style={{ background: baseGradient, filter: blurFilter }}
      />

      {effectiveMode === 'photo' && !seasonal && (
        <img
          src={photoSrc}
          alt=""
          className="eg-parallax-bg absolute inset-0 h-full w-full object-cover transition-all duration-500"
          style={{ filter: blurFilter }}
        />
      )}

      {effectiveMode === 'cover-blur' && !seasonal && currentSong && (
        <img
          src={currentSong.thumbnail}
          alt=""
          referrerPolicy="no-referrer"
          onError={(e) => {
            const img = e.currentTarget as HTMLImageElement;
            if (img.dataset.fallbackApplied === currentSong.id) return;
            img.dataset.fallbackApplied = currentSong.id;
            img.src = currentSong.fallbackCover;
          }}
          className="eg-parallax-bg absolute inset-0 h-full w-full object-cover saturate-150 transition-all duration-700"
          style={{ filter: `blur(${Math.max(22, settings.bgBlur)}px)` }}
        />
      )}

      {PARTICLE_MODES.includes(effectiveMode) && (
        <ParticleCanvas mode={effectiveMode as ParticleKind} />
      )}

      <div
        className="absolute inset-0 transition-all duration-500"
        style={{
          background:
            settings.themeMode === 'light'
              ? preset.id === 'gameboy' || preset.id === 'sakura'
                ? 'linear-gradient(180deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0) 60%, rgba(0,0,0,0.04) 100%)'
                : `linear-gradient(180deg, rgba(255,255,255,${Math.max(0.18, 0.55 - darknessAlpha * 0.45)}) 0%, rgba(var(--accent-rgb), 0.14) 55%, rgba(15,23,42,${darknessAlpha * 0.4}) 100%)`
              : `linear-gradient(180deg, rgba(var(--accent-rgb), 0.1) 0%, rgba(6,10,18,${darknessAlpha}) 58%, rgba(4,6,12,${Math.min(0.86, darknessAlpha + 0.18)}) 100%)`,
        }}
      />
    </div>
  );
}
