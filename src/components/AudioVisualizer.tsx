import type { VisualizerStyle } from '../types';

interface AudioVisualizerProps {
  style: VisualizerStyle;
  isPlaying: boolean;
  compact?: boolean;
}

const BAR_ANIM = ['animate-wave-1', 'animate-wave-2', 'animate-wave-3', 'animate-wave-4'];

export function AudioVisualizer({ style, isPlaying, compact = false }: AudioVisualizerProps) {
  if (style === 'none') return null;

  if (style === 'bars') {
    const count = compact ? 9 : 16;
    return (
      <div
        className={`flex items-end justify-center gap-1 ${compact ? 'h-6' : 'h-8'}`}
        aria-hidden="true"
      >
        {Array.from({ length: count }).map((_, i) => {
          const base = 0.35 + Math.abs(Math.sin(i * 0.72)) * 0.65;
          return (
            <span
              key={i}
              className={`w-1 rounded-full transition-opacity duration-300 ${
                isPlaying ? BAR_ANIM[i % BAR_ANIM.length] : ''
              }`}
              style={{
                height: `${Math.round(base * 100)}%`,
                transformOrigin: 'bottom center',
                backgroundColor: i % 3 === 0 ? '#ffffff' : 'var(--accent-color)',
                opacity: isPlaying ? 0.9 : 0.32,
                boxShadow: isPlaying ? '0 0 8px rgba(var(--accent-rgb), 0.55)' : 'none',
              }}
            />
          );
        })}
      </div>
    );
  }

  if (style === 'wave') {
    return (
      <div
        className={`flex items-center justify-center overflow-hidden ${compact ? 'h-6 w-28' : 'h-8 w-full max-w-[240px]'}`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 240 40" className="h-full w-full overflow-visible">
          <path
            d="M0 20 Q 15 4, 30 20 T 60 20 T 90 20 T 120 20 T 150 20 T 180 20 T 210 20 T 240 20"
            fill="none"
            stroke="var(--accent-color)"
            strokeWidth="2.5"
            strokeLinecap="round"
            className={isPlaying ? 'animate-wave-2' : ''}
            style={{
              opacity: isPlaying ? 0.95 : 0.35,
              transformOrigin: 'center',
              filter: isPlaying ? 'drop-shadow(0 0 6px rgba(var(--accent-rgb), 0.6))' : 'none',
            }}
          />
          <path
            d="M0 20 Q 15 34, 30 20 T 60 20 T 90 20 T 120 20 T 150 20 T 180 20 T 210 20 T 240 20"
            fill="none"
            stroke="rgba(255,255,255,0.65)"
            strokeWidth="1.6"
            strokeLinecap="round"
            className={isPlaying ? 'animate-wave-3' : ''}
            style={{
              opacity: isPlaying ? 0.72 : 0.25,
              transformOrigin: 'center',
            }}
          />
        </svg>
      </div>
    );
  }

  // Circle visualizer
  return (
    <div
      className={`relative flex items-center justify-center ${compact ? 'h-7 w-7' : 'h-9 w-9'}`}
      aria-hidden="true"
    >
      <span
        className={`absolute inset-0 rounded-full border-2 ${isPlaying ? 'animate-circle-pulse' : ''}`}
        style={{
          borderColor: 'var(--accent-color)',
          boxShadow: isPlaying ? '0 0 14px rgba(var(--accent-rgb), 0.6)' : 'none',
          opacity: isPlaying ? 0.95 : 0.35,
        }}
      />
      <span
        className={`absolute inset-1.5 rounded-full border ${isPlaying ? 'animate-circle-pulse' : ''}`}
        style={{
          borderColor: 'rgba(255,255,255,0.72)',
          animationDelay: '240ms',
          opacity: isPlaying ? 0.8 : 0.3,
        }}
      />
      <span
        className="h-2 w-2 rounded-full"
        style={{ backgroundColor: 'var(--accent-color)' }}
      />
    </div>
  );
}
