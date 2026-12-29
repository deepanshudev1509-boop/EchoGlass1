interface GlassLogoProps {
  size?: number;
  isPlaying?: boolean;
}

export function GlassLogo({ size = 38, isPlaying = false }: GlassLogoProps) {
  return (
    <div
      style={{
        width: size,
        height: size,
        boxShadow:
          '0 0 18px -2px var(--logo-glow-color, var(--accent-color)), inset 0 1px 0 0 rgba(255,255,255,0.34)',
      }}
      className="relative flex shrink-0 items-center justify-center overflow-hidden rounded-full liquid-glass transition-shadow duration-500"
      aria-hidden="true"
    >
      {/* Inner specular glass rim */}
      <div
        className="pointer-events-none absolute inset-[2px] rounded-full"
        style={{
          background:
            'linear-gradient(155deg, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0.04) 48%, rgba(255,255,255,0.14) 100%)',
        }}
      />
      {/* Music wave inside the glass circle */}
      <div className="relative flex items-center justify-center gap-[2.5px]">
        <span
          className={`w-[2.5px] rounded-full transition-all ${isPlaying ? 'animate-wave-1' : ''}`}
          style={{ height: size * 0.28, backgroundColor: 'var(--accent-color)' }}
        />
        <span
          className={`w-[2.5px] rounded-full transition-all ${isPlaying ? 'animate-wave-2' : ''}`}
          style={{ height: size * 0.48, backgroundColor: 'var(--text-primary)' }}
        />
        <span
          className={`w-[2.5px] rounded-full transition-all ${isPlaying ? 'animate-wave-3' : ''}`}
          style={{ height: size * 0.36, backgroundColor: 'var(--accent-color)' }}
        />
        <span
          className={`w-[2.5px] rounded-full transition-all ${isPlaying ? 'animate-wave-4' : ''}`}
          style={{ height: size * 0.22, backgroundColor: 'var(--text-primary)' }}
        />
      </div>
    </div>
  );
}
