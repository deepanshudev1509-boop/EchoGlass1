import { useEffect, useRef } from 'react';
import { sampleSongSpectrum } from '../services/audioAnalyser';
import type { VisualizerStyle } from '../types';

export const VISUALIZER_OPTIONS: Array<{ id: VisualizerStyle; label: string }> = [
  { id: 'bars', label: 'Bars' },
  { id: 'wave', label: 'Neon Wave' },
  { id: 'circle', label: 'Pulse Ring' },
  { id: 'radial', label: 'Radial Sun' },
  { id: 'mirror', label: 'Mirror EQ' },
  { id: 'matrix', label: 'LED Matrix' },
  { id: 'peaks', label: 'Peak Meter' },
  { id: 'dna', label: 'DNA Helix' },
  { id: 'aurora', label: 'Aurora' },
  { id: 'particles', label: 'Sparks' },
  { id: 'horizon', label: 'Horizon' },
  { id: 'heartbeat', label: 'Pulse Line' },
  { id: 'pillars', label: 'Pillars' },
  { id: 'orbit', label: 'Orbit Dots' },
  { id: 'flame', label: 'Sound Flame' },
  { id: 'none', label: 'Off' },
];

interface AudioVisualizerProps {
  style: VisualizerStyle;
  isPlaying: boolean;
  compact?: boolean;
  songKey?: string;
  songTitle?: string;
  songArtist?: string;
  currentTime?: number;
  duration?: number;
  isLocalAudio?: boolean;
}

function readThemeColor(varName: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback;
  const val = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  return val || fallback;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
  ctx.fill();
}

export function AudioVisualizer({
  style,
  isPlaying,
  compact = false,
  songKey = 'echoglass',
  songTitle = '',
  songArtist = '',
  currentTime = 0,
  duration = 0,
  isLocalAudio = false,
}: AudioVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef({
    style,
    isPlaying,
    compact,
    songKey,
    songTitle,
    songArtist,
    currentTime,
    duration,
    isLocalAudio,
  });
  propsRef.current = {
    style,
    isPlaying,
    compact,
    songKey,
    songTitle,
    songArtist,
    currentTime,
    duration,
    isLocalAudio,
  };

  useEffect(() => {
    if (style === 'none') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const bins = new Float32Array(32);
    const peaks = new Float32Array(32);
    const sparks = Array.from({ length: 28 }).map((_, i) => ({
      x: (i + 0.5) / 28,
      y: Math.random(),
      vy: 0.18 + Math.random() * 0.42,
      r: 1.4 + Math.random() * 2.2,
      phase: Math.random() * Math.PI * 2,
    }));

    let rafId = 0;
    let lastTime = performance.now();

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth || (compact ? 116 : 260);
      const h = canvas.clientHeight || (compact ? 32 : 52);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w, h };
    };

    const drawFrame = (nowMs: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (nowMs - lastTime) / 1000));
      lastTime = nowMs;

      const p = propsRef.current;
      const { w, h } = resize();
      const cx = w / 2;
      const cy = h / 2;
      const t = nowMs / 1000;

      const accent = readThemeColor('--accent-color', '#22d3ee');
      const gradC1 = readThemeColor('--grad-c1', accent);
      const gradC2 = readThemeColor('--grad-c2', '#ffffff');

      const metrics = sampleSongSpectrum(bins, {
        isPlaying: p.isPlaying && !prefersReduced,
        isLocalAudio: p.isLocalAudio,
        songKey: p.songKey,
        title: p.songTitle,
        artist: p.songArtist,
        currentTime: p.currentTime,
        duration: p.duration,
        wallTimeSec: t,
      });

      // Update floating peak caps
      for (let i = 0; i < bins.length; i++) {
        if (bins[i] > peaks[i]) peaks[i] = bins[i];
        else peaks[i] = Math.max(bins[i], peaks[i] - dt * 0.46);
      }

      ctx.clearRect(0, 0, w, h);

      const linGrad = ctx.createLinearGradient(0, h, w, 0);
      linGrad.addColorStop(0, gradC1);
      linGrad.addColorStop(0.55, accent);
      linGrad.addColorStop(1, '#ffffff');

      const vGrad = ctx.createLinearGradient(0, h, 0, 0);
      vGrad.addColorStop(0, gradC1);
      vGrad.addColorStop(0.6, accent);
      vGrad.addColorStop(1, '#ffffff');

      switch (p.style) {
        case 'bars': {
          const count = p.compact ? 14 : 24;
          const gap = p.compact ? 3 : 4;
          const barW = Math.max(2, (w - gap * (count - 1)) / count);
          ctx.shadowColor = accent;
          ctx.shadowBlur = p.isPlaying ? 8 : 0;
          ctx.fillStyle = vGrad;
          for (let i = 0; i < count; i++) {
            const val = bins[Math.floor((i / count) * bins.length)];
            const bh = Math.max(4, val * (h - 4));
            ctx.globalAlpha = p.isPlaying ? 0.94 : 0.4;
            roundRect(ctx, i * (barW + gap), h - bh, barW, bh, barW / 2);
          }
          break;
        }

        case 'wave': {
          const layers = [
            { color: accent, amp: 0.44, freq: 1.0, phase: t * 3.8, width: 2.5, alpha: 0.95 },
            { color: gradC2, amp: 0.3, freq: 1.45, phase: -t * 2.9, width: 1.6, alpha: 0.68 },
          ];
          ctx.shadowColor = accent;
          ctx.shadowBlur = p.isPlaying ? 10 : 0;
          for (const layer of layers) {
            ctx.beginPath();
            ctx.strokeStyle = layer.color;
            ctx.lineWidth = layer.width;
            ctx.lineCap = 'round';
            ctx.globalAlpha = p.isPlaying ? layer.alpha : 0.35;
            const steps = 64;
            for (let i = 0; i <= steps; i++) {
              const x = (i / steps) * w;
              const norm = i / steps;
              const env = Math.sin(norm * Math.PI);
              const binVal = bins[Math.min(bins.length - 1, Math.floor(norm * bins.length))];
              const y =
                cy +
                Math.sin(norm * Math.PI * 4 * layer.freq + layer.phase) *
                  (h * layer.amp) *
                  env *
                  (0.28 + binVal * 0.95);
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.stroke();
          }
          break;
        }

        case 'circle': {
          const minR = Math.min(w, h) * 0.18;
          const maxR = Math.min(w, h) * 0.48;
          ctx.shadowColor = accent;
          ctx.shadowBlur = p.isPlaying ? 12 : 0;
          for (let rIdx = 0; rIdx < 3; rIdx++) {
            const energy = rIdx === 0 ? metrics.bass : rIdx === 1 ? metrics.mid : metrics.high;
            const r = minR + (maxR - minR) * ((rIdx + 1) / 3) * (0.68 + energy * 0.46);
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.strokeStyle = rIdx % 2 === 0 ? accent : '#ffffff';
            ctx.lineWidth = 2.4 - rIdx * 0.55;
            ctx.globalAlpha = (p.isPlaying ? 0.95 : 0.35) - rIdx * 0.22;
            ctx.stroke();
          }
          ctx.globalAlpha = p.isPlaying ? 1 : 0.5;
          ctx.fillStyle = accent;
          ctx.beginPath();
          ctx.arc(cx, cy, Math.max(3, minR * (0.55 + metrics.bass * 0.45)), 0, Math.PI * 2);
          ctx.fill();
          break;
        }

        case 'radial': {
          const count = p.compact ? 22 : 36;
          const innerR = Math.min(w, h) * 0.2;
          const maxLen = Math.min(w, h) * 0.29;
          ctx.lineCap = 'round';
          ctx.shadowColor = accent;
          ctx.shadowBlur = p.isPlaying ? 8 : 0;
          for (let i = 0; i < count; i++) {
            const angle = (i / count) * Math.PI * 2 + (p.isPlaying ? t * 0.45 : 0);
            const val = bins[i % bins.length];
            const len = 3 + val * maxLen;
            ctx.beginPath();
            ctx.strokeStyle = i % 3 === 0 ? '#ffffff' : accent;
            ctx.lineWidth = p.compact ? 1.8 : 2.2;
            ctx.globalAlpha = p.isPlaying ? 0.92 : 0.35;
            ctx.moveTo(cx + Math.cos(angle) * innerR, cy + Math.sin(angle) * innerR);
            ctx.lineTo(
              cx + Math.cos(angle) * (innerR + len),
              cy + Math.sin(angle) * (innerR + len)
            );
            ctx.stroke();
          }
          break;
        }

        case 'mirror': {
          const count = p.compact ? 14 : 26;
          const gap = p.compact ? 3 : 3.5;
          const barW = Math.max(2, (w - gap * (count - 1)) / count);
          ctx.shadowColor = accent;
          ctx.shadowBlur = p.isPlaying ? 8 : 0;
          ctx.fillStyle = linGrad;
          for (let i = 0; i < count; i++) {
            const distFromCenter = Math.abs(i - (count - 1) / 2) / ((count - 1) / 2);
            const val = bins[Math.min(bins.length - 1, Math.floor(distFromCenter * bins.length))];
            const halfH = Math.max(2, val * (cy - 2));
            ctx.globalAlpha = p.isPlaying ? 0.94 : 0.38;
            roundRect(ctx, i * (barW + gap), cy - halfH, barW, halfH * 2, barW / 2);
          }
          break;
        }

        case 'matrix': {
          const cols = p.compact ? 12 : 20;
          const rows = p.compact ? 6 : 8;
          const gapX = 3;
          const gapY = 2.5;
          const cellW = Math.max(2, (w - gapX * (cols - 1)) / cols);
          const cellH = Math.max(2, (h - gapY * (rows - 1)) / rows);
          for (let c = 0; c < cols; c++) {
            const val = bins[Math.floor((c / cols) * bins.length)];
            const lit = Math.max(1, Math.round(val * rows));
            const peakRow = Math.min(rows - 1, Math.floor(peaks[Math.floor((c / cols) * peaks.length)] * rows));
            for (let r = 0; r < rows; r++) {
              const x = c * (cellW + gapX);
              const y = h - (r + 1) * cellH - r * gapY;
              const isLit = r < lit;
              const isPeak = r === peakRow && p.isPlaying;
              ctx.fillStyle = isPeak
                ? '#ffffff'
                : r >= rows - 2
                  ? '#FF2E63'
                  : accent;
              ctx.globalAlpha = isPeak ? 0.95 : isLit ? (p.isPlaying ? 0.9 : 0.42) : 0.12;
              roundRect(ctx, x, y, cellW, cellH, 1.5);
            }
          }
          break;
        }

        case 'peaks': {
          const count = p.compact ? 14 : 24;
          const gap = p.compact ? 3 : 4;
          const barW = Math.max(2, (w - gap * (count - 1)) / count);
          for (let i = 0; i < count; i++) {
            const idx = Math.floor((i / count) * bins.length);
            const val = bins[idx];
            const bh = Math.max(3, val * (h - 7));
            const x = i * (barW + gap);
            ctx.fillStyle = vGrad;
            ctx.globalAlpha = p.isPlaying ? 0.85 : 0.35;
            roundRect(ctx, x, h - bh, barW, bh, barW / 2);

            const py = Math.max(1, h - peaks[idx] * (h - 7) - 4);
            ctx.fillStyle = '#ffffff';
            ctx.globalAlpha = p.isPlaying ? 0.98 : 0.45;
            roundRect(ctx, x, py, barW, 2.5, 1.5);
          }
          break;
        }

        case 'dna': {
          const count = p.compact ? 12 : 20;
          ctx.shadowColor = accent;
          ctx.shadowBlur = p.isPlaying ? 8 : 0;
          for (let i = 0; i < count; i++) {
            const norm = i / Math.max(1, count - 1);
            const x = 6 + norm * (w - 12);
            const val = bins[Math.floor(norm * bins.length)];
            const phase = norm * Math.PI * 3.2 + (p.isPlaying ? t * 3.4 : 0);
            const amp = (h * 0.34) * (0.45 + val * 0.72);
            const y1 = cy + Math.sin(phase) * amp;
            const y2 = cy - Math.sin(phase) * amp;

            ctx.strokeStyle = 'rgba(255,255,255,0.28)';
            ctx.lineWidth = 1;
            ctx.globalAlpha = p.isPlaying ? 0.55 : 0.25;
            ctx.beginPath();
            ctx.moveTo(x, y1);
            ctx.lineTo(x, y2);
            ctx.stroke();

            ctx.globalAlpha = p.isPlaying ? 0.95 : 0.45;
            ctx.fillStyle = accent;
            ctx.beginPath();
            ctx.arc(x, y1, p.compact ? 2.1 : 2.8, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(x, y2, p.compact ? 1.9 : 2.5, 0, Math.PI * 2);
            ctx.fill();
          }
          break;
        }

        case 'aurora': {
          const ribbons = 3;
          ctx.shadowColor = accent;
          ctx.shadowBlur = p.isPlaying ? 14 : 0;
          for (let r = 0; r < ribbons; r++) {
            ctx.beginPath();
            ctx.moveTo(0, h);
            const steps = 42;
            for (let i = 0; i <= steps; i++) {
              const norm = i / steps;
              const val = bins[Math.min(bins.length - 1, Math.floor(norm * bins.length))];
              const wave =
                Math.sin(norm * Math.PI * (2 + r * 0.7) + (p.isPlaying ? t * (1.8 + r * 0.65) : r)) *
                (h * 0.22);
              const y = h - Math.max(6, (0.28 + val * 0.58) * h * (1 - r * 0.14) + wave * 0.45);
              ctx.lineTo(norm * w, y);
            }
            ctx.lineTo(w, h);
            ctx.closePath();
            const g = ctx.createLinearGradient(0, 0, w, h);
            g.addColorStop(0, r === 1 ? '#ffffff' : gradC1);
            g.addColorStop(1, r === 2 ? '#FF2E63' : accent);
            ctx.fillStyle = g;
            ctx.globalAlpha = (p.isPlaying ? 0.36 : 0.18) + (ribbons - r) * 0.08;
            ctx.fill();
          }
          break;
        }

        case 'particles': {
          ctx.shadowColor = accent;
          ctx.shadowBlur = p.isPlaying ? 10 : 0;
          for (let i = 0; i < sparks.length; i++) {
            const sp = sparks[i];
            const val = bins[i % bins.length];
            if (p.isPlaying && !prefersReduced) {
              sp.y -= dt * sp.vy * (0.45 + val * 1.4 + metrics.bass * 0.7);
              if (sp.y < -0.1) sp.y = 1.08;
            }
            const x = sp.x * w + Math.sin(t * 2 + sp.phase) * 4;
            const y = sp.y * h;
            const rad = sp.r * (0.65 + val * 0.85);
            ctx.globalAlpha = Math.max(0.15, Math.min(1, (1 - Math.abs(sp.y - 0.5)) * (p.isPlaying ? 0.95 : 0.38)));
            ctx.fillStyle = i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? accent : gradC1;
            ctx.beginPath();
            ctx.arc(x, y, rad, 0, Math.PI * 2);
            ctx.fill();
          }
          break;
        }

        case 'horizon': {
          const count = p.compact ? 16 : 26;
          const gap = 3;
          const barW = Math.max(2, (w - gap * (count - 1)) / count);
          // Horizon line
          ctx.fillStyle = 'rgba(255,255,255,0.45)';
          ctx.globalAlpha = 0.7;
          ctx.fillRect(0, cy - 0.5, w, 1);

          for (let i = 0; i < count; i++) {
            const val = bins[Math.floor((i / count) * bins.length)];
            const upH = Math.max(2, val * (cy - 3));
            const x = i * (barW + gap);
            ctx.fillStyle = accent;
            ctx.globalAlpha = p.isPlaying ? 0.95 : 0.4;
            roundRect(ctx, x, cy - upH - 1, barW, upH, 1.5);
            ctx.fillStyle = gradC1;
            ctx.globalAlpha = p.isPlaying ? 0.38 : 0.16;
            roundRect(ctx, x, cy + 2, barW, upH * 0.72, 1.5);
          }
          break;
        }

        case 'heartbeat': {
          ctx.shadowColor = accent;
          ctx.shadowBlur = p.isPlaying ? 10 : 0;
          ctx.strokeStyle = accent;
          ctx.lineWidth = p.compact ? 1.9 : 2.4;
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          ctx.globalAlpha = p.isPlaying ? 0.96 : 0.4;
          ctx.beginPath();
          const steps = 60;
          for (let i = 0; i <= steps; i++) {
            const norm = i / steps;
            const x = norm * w;
            const travel = (norm * 2.5 - (p.isPlaying ? t * 1.1 : 0)) % 1;
            const phase = travel < 0 ? travel + 1 : travel;
            let spike = 0;
            if (phase > 0.38 && phase < 0.44) spike = -0.35;
            else if (phase >= 0.44 && phase < 0.5) spike = 1;
            else if (phase >= 0.5 && phase < 0.56) spike = -0.68;
            else if (phase >= 0.56 && phase < 0.62) spike = 0.28;
            const amp = (h * 0.42) * (0.28 + metrics.bass * 0.92);
            const y = cy - spike * amp;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
          break;
        }

        case 'pillars': {
          const count = p.compact ? 7 : 12;
          const gap = p.compact ? 5 : 7;
          const barW = Math.max(6, (w - gap * (count - 1)) / count);
          ctx.shadowColor = accent;
          ctx.shadowBlur = p.isPlaying ? 12 : 0;
          for (let i = 0; i < count; i++) {
            const val = bins[Math.floor((i / count) * bins.length)];
            const bh = Math.max(8, val * (h - 4));
            const x = i * (barW + gap);
            const y = (h - bh) / 2;
            const pg = ctx.createLinearGradient(x, y, x, y + bh);
            pg.addColorStop(0, '#ffffff');
            pg.addColorStop(0.5, accent);
            pg.addColorStop(1, gradC1);
            ctx.fillStyle = pg;
            ctx.globalAlpha = p.isPlaying ? 0.84 : 0.34;
            roundRect(ctx, x, y, barW, bh, barW / 2);
          }
          break;
        }

        case 'orbit': {
          const count = p.compact ? 10 : 16;
          const rx = w * 0.4;
          const ry = h * 0.34;
          ctx.shadowColor = accent;
          ctx.shadowBlur = p.isPlaying ? 10 : 0;
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(255,255,255,0.18)';
          ctx.lineWidth = 1;
          ctx.globalAlpha = 0.7;
          ctx.stroke();

          for (let i = 0; i < count; i++) {
            const angle = (i / count) * Math.PI * 2 + (p.isPlaying ? t * (1.2 + metrics.mid * 0.6) : 0);
            const val = bins[i % bins.length];
            const px = cx + Math.cos(angle) * rx * (0.72 + val * 0.38);
            const py = cy + Math.sin(angle) * ry * (0.72 + val * 0.38);
            const rad = (p.compact ? 2.1 : 2.8) + val * 2.4;
            ctx.fillStyle = i % 3 === 0 ? '#ffffff' : accent;
            ctx.globalAlpha = p.isPlaying ? 0.92 : 0.38;
            ctx.beginPath();
            ctx.arc(px, py, rad, 0, Math.PI * 2);
            ctx.fill();
          }
          break;
        }

        case 'flame': {
          const count = p.compact ? 14 : 24;
          const barW = w / count;
          ctx.shadowColor = '#fb923c';
          ctx.shadowBlur = p.isPlaying ? 12 : 0;
          for (let i = 0; i < count; i++) {
            const norm = i / Math.max(1, count - 1);
            const env = 0.42 + 0.58 * Math.sin(norm * Math.PI);
            const val = bins[Math.floor(norm * bins.length)] * env;
            const fh = Math.max(5, val * (h - 2));
            const x = i * barW + barW / 2;
            const fg = ctx.createLinearGradient(x, h, x, h - fh);
            fg.addColorStop(0, accent);
            fg.addColorStop(0.55, '#fb923c');
            fg.addColorStop(1, '#fef08a');
            ctx.fillStyle = fg;
            ctx.globalAlpha = p.isPlaying ? 0.9 : 0.35;
            ctx.beginPath();
            ctx.moveTo(x - barW * 0.52, h);
            ctx.quadraticCurveTo(x - barW * 0.25, h - fh * 0.65, x, h - fh);
            ctx.quadraticCurveTo(x + barW * 0.25, h - fh * 0.65, x + barW * 0.52, h);
            ctx.closePath();
            ctx.fill();
          }
          break;
        }
      }

      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    rafId = window.requestAnimationFrame(drawFrame);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [style, compact]);

  if (style === 'none') return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`block ${compact ? 'h-8 w-28' : 'h-[48px] w-full max-w-[300px]'}`}
    />
  );
}
