import { useMemo } from 'react';

const BAR_COUNT = 38;

/** Deterministic pseudo-random waveform heights seeded by song id/title. */
function buildSongWaveform(seed: string): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < BAR_COUNT; i++) {
    hash ^= i * 131 + 17;
    hash = Math.imul(hash, 16777619);
    const norm = ((hash >>> 0) % 1000) / 1000;
    // Shape with a gentle song envelope so intros/outros taper naturally
    const env = 0.58 + 0.42 * Math.sin((i / (BAR_COUNT - 1)) * Math.PI);
    const height = Math.round((24 + norm * 72) * env);
    bars.push(Math.max(20, Math.min(96, height)));
  }
  return bars;
}

export function LiveWaveformSeekbar({
  songKey,
  currentTime,
  duration,
  isPlaying,
  onSeek,
  accentColor = 'var(--accent-color)',
}: {
  songKey: string;
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  onSeek: (seconds: number) => void;
  accentColor?: string;
}) {
  const safeDuration = Math.max(1, duration);
  const progressPct = Math.max(0, Math.min(100, (currentTime / safeDuration) * 100));
  const bars = useMemo(() => buildSongWaveform(songKey || 'echoglass'), [songKey]);

  return (
    <div className="relative flex h-10 items-center">
      <div className="flex h-full w-full items-center justify-between gap-[2.5px]">
        {bars.map((baseHeight, idx) => {
          const barPct = ((idx + 0.5) / bars.length) * 100;
          const active = barPct <= progressPct;
          const nearPlayhead = Math.abs(barPct - progressPct) < 6;
          return (
            <span
              key={idx}
              className={`flex-1 rounded-full transition-[background-color,opacity,box-shadow] duration-150 ${
                isPlaying && active ? 'eg-wave-bar-live' : ''
              }`}
              style={{
                height: `${baseHeight}%`,
                background: active
                  ? 'var(--accent-gradient, var(--accent-color))'
                  : 'rgba(255,255,255,0.22)',
                opacity: active ? (nearPlayhead ? 1 : 0.92) : 0.65,
                boxShadow:
                  active && nearPlayhead && isPlaying
                    ? `0 0 10px ${accentColor}`
                    : 'none',
                animationDelay: `${(idx % 9) * 95}ms`,
                animationDuration: `${0.85 + (idx % 5) * 0.14}s`,
              }}
            />
          );
        })}
      </div>

      {/* Glowing vertical playhead cursor */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 h-8 w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white transition-[left] duration-100 ease-linear"
        style={{
          left: `${progressPct}%`,
          boxShadow: isPlaying
            ? `0 0 12px 1px ${accentColor}`
            : '0 0 6px rgba(255,255,255,0.55)',
        }}
      />

      {/* Accessible touch/mouse scrub input */}
      <input
        type="range"
        min={0}
        max={safeDuration}
        step={0.5}
        value={Math.min(currentTime, safeDuration)}
        onChange={(e) => onSeek(Number(e.target.value))}
        aria-label="Seek song position"
        className="eg-slider-touch absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </div>
  );
}
