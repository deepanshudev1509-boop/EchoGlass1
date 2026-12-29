import { ArrowLeft, RotateCcw, Zap } from 'lucide-react';
import { EQ_PRESETS } from '../config';
import type { EqBands, EqPresetKey, EqSettings } from '../types';

interface EqualizerViewProps {
  equalizer: EqSettings;
  isPlaying: boolean;
  onChange: (next: EqSettings) => void;
  onClose: () => void;
}

const BAR_COUNT = 12;

export function EqualizerView({ equalizer, isPlaying, onChange, onClose }: EqualizerViewProps) {
  const selectPreset = (presetKey: EqPresetKey) => {
    const preset = EQ_PRESETS.find((p) => p.key === presetKey);
    if (!preset) return;
    onChange({
      preset: preset.key,
      bands: { ...preset.bands },
      bassBoost: preset.bassBoost,
    });
  };

  const updateBand = (band: keyof EqBands, value: number) => {
    onChange({
      ...equalizer,
      bands: { ...equalizer.bands, [band]: value },
    });
  };

  const toggleBassBoost = () => {
    const nextBoost = !equalizer.bassBoost;
    onChange({
      ...equalizer,
      bassBoost: nextBoost,
      bands: nextBoost
        ? { ...equalizer.bands, bass: Math.max(equalizer.bands.bass, 6) }
        : equalizer.bands,
    });
  };

  const resetFlat = () => selectPreset('flat');

  const getBarHeight = (index: number) => {
    const ratio = index / (BAR_COUNT - 1);
    const { bass, mid, treble } = equalizer.bands;
    const bassBoostExtra = equalizer.bassBoost && ratio < 0.4 ? 5 : 0;

    let gain = mid;
    if (ratio < 0.35) {
      gain = bass + bassBoostExtra;
    } else if (ratio > 0.65) {
      gain = treble;
    } else {
      gain = mid;
    }

    const normalized = Math.max(0.22, Math.min(1, 0.56 + gain / 24));
    return normalized;
  };

  return (
    <div className="animate-fade-in space-y-5 pb-4">
      <header className="flex items-center justify-between pt-2">
        <button
          type="button"
          onClick={onClose}
          className="liquid-glass-button glass-text-primary flex h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back</span>
        </button>
        <h1 className="font-display glass-text-primary text-lg font-bold">Equalizer</h1>
        <button
          type="button"
          onClick={resetFlat}
          aria-label="Reset equalizer"
          className="liquid-glass-button glass-text-primary flex h-10 w-10 items-center justify-center rounded-full"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
      </header>

      {/* Live playback-synced equalizer visualizer */}
      <section className="liquid-glass rounded-[30px] p-5" aria-label="Equalizer visualizer">
        <div className="flex h-36 items-end justify-between gap-2 px-1">
          {Array.from({ length: BAR_COUNT }).map((_, i) => {
            const targetScale = getBarHeight(i);
            const animClass = isPlaying
              ? i % 4 === 0
                ? 'animate-wave-1'
                : i % 4 === 1
                  ? 'animate-wave-2'
                  : i % 4 === 2
                    ? 'animate-wave-3'
                    : 'animate-wave-4'
              : '';
            return (
              <div key={i} className="flex h-full flex-1 items-end">
                <div
                  className={`w-full rounded-full transition-all duration-300 ${animClass}`}
                  style={{
                    height: `${Math.round(targetScale * 100)}%`,
                    transformOrigin: 'bottom center',
                    background:
                      i < 4
                        ? 'var(--accent-color)'
                        : i < 8
                          ? 'rgba(var(--accent-rgb), 0.78)'
                          : 'rgba(255,255,255,0.72)',
                    opacity: isPlaying ? 1 : 0.42,
                    boxShadow: isPlaying ? '0 0 12px rgba(var(--accent-rgb), 0.45)' : 'none',
                  }}
                />
              </div>
            );
          })}
        </div>
        <div className="glass-text-muted mt-3 flex justify-between text-[11px] font-medium">
          <span>Bass</span>
          <span>Mid</span>
          <span>Treble</span>
        </div>
      </section>

      {/* Bass boost toggle */}
      <section className="liquid-glass flex items-center justify-between gap-3 rounded-[28px] p-4">
        <div className="flex items-center gap-3">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition-colors"
            style={{
              background: equalizer.bassBoost
                ? 'rgba(var(--accent-rgb), 0.24)'
                : 'rgba(255,255,255,0.08)',
              color: equalizer.bassBoost ? 'var(--accent-color)' : 'var(--text-secondary)',
            }}
          >
            <Zap className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display glass-text-primary text-[15px] font-semibold">
              Bass Boost
            </h2>
            <p className="glass-text-muted text-xs">
              Extra punch in the low-end response
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={equalizer.bassBoost}
          onClick={toggleBassBoost}
          className="relative h-8 w-14 shrink-0 rounded-full border transition-colors duration-200"
          style={{
            backgroundColor: equalizer.bassBoost ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
            borderColor: equalizer.bassBoost ? 'var(--accent-color)' : 'rgba(255,255,255,0.22)',
          }}
        >
          <span
            className="absolute top-1 left-1 h-5.5 w-5.5 rounded-full bg-white shadow-md transition-transform duration-200"
            style={{
              transform: equalizer.bassBoost ? 'translateX(22px)' : 'translateX(0)',
            }}
          />
        </button>
      </section>

      {/* Presets */}
      <section className="liquid-glass space-y-3 rounded-[28px] p-4">
        <h2 className="font-display glass-text-primary text-[15px] font-semibold">
          Presets
        </h2>
        <div className="grid grid-cols-3 gap-2">
          {EQ_PRESETS.map((preset) => {
            const active = equalizer.preset === preset.key;
            return (
              <button
                key={preset.key}
                type="button"
                onClick={() => selectPreset(preset.key)}
                className="h-11 rounded-2xl border text-xs font-semibold transition-all active:scale-95"
                style={{
                  background: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.08)',
                  color: active ? '#061016' : 'var(--text-primary)',
                  borderColor: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                }}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Bass / Mid / Treble sliders */}
      <section className="liquid-glass space-y-5 rounded-[28px] p-4">
        {(
          [
            { key: 'bass', label: 'Bass' },
            { key: 'mid', label: 'Mid' },
            { key: 'treble', label: 'Treble' },
          ] as Array<{ key: keyof EqBands; label: string }>
        ).map(({ key, label }) => {
          const val = equalizer.bands[key];
          const pct = ((val + 12) / 24) * 100;
          return (
            <div key={key} className="space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor={`eq-${key}`} className="glass-text-primary text-sm font-semibold">
                  {label}
                </label>
                <span className="glass-text-secondary text-xs font-medium tabular-nums">
                  {val > 0 ? `+${val} dB` : `${val} dB`}
                </span>
              </div>
              <input
                id={`eq-${key}`}
                type="range"
                min={-12}
                max={12}
                step={1}
                value={val}
                onChange={(e) => updateBand(key, Number(e.target.value))}
                className="glass-slider w-full"
                style={{
                  background: `linear-gradient(to right, var(--accent-color) ${pct}%, rgba(255,255,255,0.2) ${pct}%)`,
                  height: '6px',
                  borderRadius: '9999px',
                }}
              />
            </div>
          );
        })}
      </section>

      <p className="glass-text-muted px-2 text-center text-[11px] leading-relaxed">
        Audio profiles shape the visual equalizer and bass boost meter in real time. Direct audio EQ filters are limited on embedded YouTube streams.
      </p>
    </div>
  );
}
