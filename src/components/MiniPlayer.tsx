import { Pause, Play, SkipForward } from 'lucide-react';
import type { MiniPlayerStyle, Song, SongChangeAnimation } from '../types';
import { getSongChangeAnimationClass } from '../utils/haptics';
import { Artwork } from './Artwork';

interface MiniPlayerProps {
  song: Song;
  isPlaying: boolean;
  progress: number; // 0 to 1
  miniStyle?: MiniPlayerStyle;
  songChangeAnimation?: SongChangeAnimation;
  songChangeDirection?: 'next' | 'prev';
  onOpen: () => void;
  onTogglePlay: () => void;
  onNext: () => void;
}

export function MiniPlayer({
  song,
  isPlaying,
  progress,
  miniStyle = 'floating-glass',
  songChangeAnimation = 'slide',
  songChangeDirection = 'next',
  onOpen,
  onTogglePlay,
  onNext,
}: MiniPlayerProps) {
  const pct = Math.max(0, Math.min(100, progress * 100));
  const animClass = getSongChangeAnimationClass(songChangeAnimation, songChangeDirection);

  if (miniStyle === 'circle-bubble') {
    return (
      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(max(14px,env(safe-area-inset-bottom))+76px)] z-30 mx-auto flex w-full max-w-[430px] justify-end px-4">
        <div className="pointer-events-auto relative flex items-center gap-2">
          <button
            type="button"
            onClick={onOpen}
            aria-label={`Open player for ${song.title}`}
            className="liquid-glass-strong relative h-16 w-16 overflow-hidden rounded-full p-1 shadow-2xl transition-transform active:scale-95"
            style={{
              borderColor: 'rgba(var(--accent-rgb), 0.6)',
              boxShadow: isPlaying
                ? '0 8px 28px -4px rgba(var(--accent-rgb), 0.55)'
                : undefined,
            }}
          >
            <div key={song.id} className={`h-full w-full ${animClass}`}>
              <div
                className={`h-full w-full overflow-hidden rounded-full ${isPlaying ? 'animate-vinyl' : 'animate-vinyl-paused'}`}
              >
                <Artwork
                  src={song.thumbnail}
                  fallbackSrc={song.fallbackCover}
                  alt={song.title}
                  className="h-full w-full rounded-full"
                />
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="accent-button absolute -top-1 -left-2 flex h-7 w-7 items-center justify-center rounded-full shadow-lg"
          >
            {isPlaying ? (
              <Pause className="h-3 w-3 fill-current" />
            ) : (
              <Play className="ml-0.5 h-3 w-3 fill-current" />
            )}
          </button>
        </div>
      </div>
    );
  }

  if (miniStyle === 'bottom-bar') {
    return (
      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(max(14px,env(safe-area-inset-bottom))+62px)] z-30 flex justify-center">
        <div className="pointer-events-auto liquid-glass-strong relative w-full max-w-[430px] overflow-hidden border-x-0">
          <div className="flex items-center gap-2.5 px-3 py-2">
            <button
              type="button"
              onClick={onOpen}
              className="flex min-w-0 flex-1 items-center gap-3 overflow-hidden text-left"
              aria-label={`Open player for ${song.title}`}
            >
              <div key={song.id} className={`flex min-w-0 flex-1 items-center gap-3 ${animClass}`}>
                <Artwork
                  src={song.thumbnail}
                  fallbackSrc={song.fallbackCover}
                  alt={song.title}
                  className="h-10 w-10 shrink-0 rounded-xl"
                />
                <div className="min-w-0 flex-1">
                  <p className="glass-text-primary truncate text-[13px] font-semibold leading-tight">
                    {song.title}
                  </p>
                  <p className="glass-text-secondary truncate text-[11px]">{song.artist}</p>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="flex h-10 w-10 items-center justify-center rounded-full glass-text-primary"
            >
              {isPlaying ? (
                <Pause className="h-[18px] w-[18px] fill-current" />
              ) : (
                <Play className="ml-0.5 h-[18px] w-[18px] fill-current" />
              )}
            </button>
            <button
              type="button"
              onClick={onNext}
              aria-label="Next song"
              className="flex h-10 w-10 items-center justify-center rounded-full glass-text-primary"
            >
              <SkipForward className="h-[18px] w-[18px] fill-current" />
            </button>
          </div>
          <div className="h-[2.5px] w-full bg-white/15">
            <div
              className="h-full transition-[width] duration-300 ease-linear"
              style={{ width: `${pct}%`, backgroundColor: 'var(--accent-color)' }}
            />
          </div>
        </div>
      </div>
    );
  }

  // Default: Floating Glass
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(max(14px,env(safe-area-inset-bottom))+72px)] z-30 flex justify-center px-4">
      <div className="pointer-events-auto liquid-glass-strong relative w-full max-w-[398px] overflow-hidden rounded-[26px]">
        <div className="flex items-center gap-2.5 p-2 pr-2.5">
          <button
            type="button"
            onClick={onOpen}
            className="flex min-w-0 flex-1 items-center gap-3 overflow-hidden text-left focus-visible:outline-none"
            aria-label={`Open player for ${song.title}`}
          >
            <div key={song.id} className={`flex min-w-0 flex-1 items-center gap-3 ${animClass}`}>
              <Artwork
                src={song.thumbnail}
                fallbackSrc={song.fallbackCover}
                alt={song.title}
                className="h-11 w-11 shrink-0 rounded-[16px] shadow-md"
              />
              <div className="min-w-0 flex-1">
                <p className="glass-text-primary truncate text-[13.5px] font-semibold leading-tight">
                  {song.title}
                </p>
                <p className="glass-text-secondary mt-0.5 truncate text-xs leading-tight">
                  {song.artist}
                </p>
              </div>
            </div>
          </button>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="flex h-10 w-10 items-center justify-center rounded-full glass-text-primary transition-transform active:scale-90"
            >
              {isPlaying ? (
                <Pause className="h-[19px] w-[19px] fill-current" />
              ) : (
                <Play className="ml-0.5 h-[19px] w-[19px] fill-current" />
              )}
            </button>
            <button
              type="button"
              onClick={onNext}
              aria-label="Next song"
              className="flex h-10 w-10 items-center justify-center rounded-full glass-text-primary transition-transform active:scale-90"
            >
              <SkipForward className="h-[19px] w-[19px] fill-current" />
            </button>
          </div>
        </div>

        {/* Hairline progress bar */}
        <div className="h-[2.5px] w-full bg-white/15">
          <div
            className="h-full transition-[width] duration-300 ease-linear"
            style={{ width: `${pct}%`, backgroundColor: 'var(--accent-color)' }}
          />
        </div>
      </div>
    </div>
  );
}
