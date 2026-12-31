import { Headphones, Music } from 'lucide-react';
import { APP_ICON_URL } from '../config';
import type { LogoAnimation, LogoStyle } from '../types';

interface GlassLogoProps {
  size?: number;
  isPlaying?: boolean;
  logoStyle?: LogoStyle;
  logoAnimation?: LogoAnimation;
  glowColor?: string;
  iconUrl?: string;
}

export function GlassLogo({
  size = 40,
  isPlaying = false,
  logoStyle = 'neon-icon',
  logoAnimation = 'pulse',
  glowColor,
  iconUrl,
}: GlassLogoProps) {
  const animClass =
    logoAnimation === 'pulse'
      ? 'animate-logo-pulse'
      : logoAnimation === 'rotate-slow'
        ? 'animate-logo-rotate'
        : '';

  const waveMoving = logoAnimation === 'wave-move' || isPlaying;
  const resolvedGlow = glowColor || 'var(--logo-glow-color, var(--accent-color))';

  if (logoStyle === 'neon-icon') {
    return (
      <div
        style={{
          width: size,
          height: size,
          boxShadow: `0 0 ${Math.round(size * 0.45)}px -2px ${resolvedGlow}`,
        }}
        className={`relative shrink-0 overflow-hidden rounded-full border border-white/25 transition-shadow duration-500 ${animClass}`}
        aria-hidden="true"
      >
        <img
          src={iconUrl || APP_ICON_URL}
          alt=""
          className="h-full w-full scale-105 object-cover"
        />
      </div>
    );
  }

  return (
    <div
      style={{
        width: size,
        height: size,
        boxShadow: `0 0 ${Math.round(size * 0.45)}px -2px ${resolvedGlow}, inset 0 1px 0 0 rgba(255,255,255,0.34)`,
      }}
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-full liquid-glass transition-shadow duration-500 ${animClass}`}
      aria-hidden="true"
    >
      <div
        className="pointer-events-none absolute inset-[2px] rounded-full"
        style={{
          background:
            'linear-gradient(155deg, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0.04) 48%, rgba(255,255,255,0.14) 100%)',
        }}
      />

      {logoStyle === 'music-note' && (
        <Music
          className="relative"
          style={{ width: size * 0.48, height: size * 0.48, color: 'var(--accent-color)' }}
        />
      )}

      {logoStyle === 'headphone' && (
        <Headphones
          className="relative"
          style={{ width: size * 0.48, height: size * 0.48, color: 'var(--accent-color)' }}
        />
      )}

      {logoStyle === 'letter-e' && (
        <span
          className="font-display relative font-bold leading-none"
          style={{
            fontSize: size * 0.52,
            background: 'var(--accent-gradient)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
          }}
        >
          E
        </span>
      )}

      {logoStyle === 'wave-circle' && (
        <div className="relative flex items-center justify-center gap-[2.5px]">
          <span
            className={`w-[2.5px] rounded-full ${waveMoving ? 'animate-wave-1' : ''}`}
            style={{ height: size * 0.28, backgroundColor: '#22d3ee' }}
          />
          <span
            className={`w-[2.5px] rounded-full ${waveMoving ? 'animate-wave-2' : ''}`}
            style={{ height: size * 0.48, backgroundColor: '#a855f7' }}
          />
          <span
            className={`w-[2.5px] rounded-full ${waveMoving ? 'animate-wave-3' : ''}`}
            style={{ height: size * 0.36, backgroundColor: '#f472b6' }}
          />
          <span
            className={`w-[2.5px] rounded-full ${waveMoving ? 'animate-wave-4' : ''}`}
            style={{ height: size * 0.22, backgroundColor: '#ffffff' }}
          />
        </div>
      )}
    </div>
  );
}
