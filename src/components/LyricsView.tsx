import { Loader2, Mic2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchLyricsForSong } from '../services/lyrics';
import type { LyricsResult, Song } from '../types';

interface LyricsViewProps {
  song: Song;
  currentTime: number;
  onSeek: (seconds: number) => void;
  onClose: () => void;
}

export function LyricsView({ song, currentTime, onSeek, onClose }: LyricsViewProps) {
  const [lyrics, setLyrics] = useState<LyricsResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [karaoke, setKaraoke] = useState(false);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLyrics(null);

    fetchLyricsForSong(song).then((result) => {
      if (!active) return;
      setLyrics(result);
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [song.id]);

  const activeIndex = useMemo(() => {
    if (!lyrics || lyrics.synced.length === 0) return -1;
    let idx = 0;
    for (let i = 0; i < lyrics.synced.length; i++) {
      if (currentTime >= lyrics.synced[i].time - 0.15) {
        idx = i;
      } else {
        break;
      }
    }
    return idx;
  }, [lyrics, currentTime]);

  // Smoothly auto-scroll active line into view
  useEffect(() => {
    if (activeIndex >= 0 && activeLineRef.current) {
      activeLineRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [activeIndex, karaoke]);

  const hasSynced = Boolean(lyrics && lyrics.synced.length > 0);
  const hasPlain = Boolean(lyrics && lyrics.plain);

  return (
    <div className="absolute inset-0 z-20 flex flex-col overflow-hidden bg-black/55 backdrop-blur-2xl">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-5 pt-[max(18px,env(safe-area-inset-top))] pb-3">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-medium text-white/60">
            {hasSynced ? 'Synced lyrics' : hasPlain ? 'Plain lyrics' : 'Lyrics'}
          </p>
          <p className="font-display truncate text-base font-bold text-white">{song.title}</p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setKaraoke((prev) => !prev)}
            aria-pressed={karaoke}
            className="flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-all active:scale-95"
            style={{
              backgroundColor: karaoke ? 'var(--accent-color)' : 'rgba(255,255,255,0.12)',
              borderColor: karaoke ? 'var(--accent-color)' : 'rgba(255,255,255,0.22)',
              color: karaoke ? '#061016' : '#ffffff',
            }}
          >
            <Mic2 className="h-3.5 w-3.5" />
            <span>Karaoke</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close lyrics"
            className="liquid-glass-button flex h-10 w-10 items-center justify-center rounded-full text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Lyrics body */}
      <div className="no-scrollbar flex-1 overflow-y-auto px-6 py-8">
        {loading ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-white/70">
            <Loader2 className="h-6 w-6 animate-spin" style={{ color: 'var(--accent-color)' }} />
            <p className="text-sm">Finding lyrics…</p>
          </div>
        ) : hasSynced && lyrics ? (
          <div className={`space-y-5 pb-28 ${karaoke ? 'text-center' : 'text-left'}`}>
            {lyrics.synced.map((line, i) => {
              const isActive = i === activeIndex;
              const isPast = i < activeIndex;
              return (
                <button
                  key={`${line.time}-${i}`}
                  ref={isActive ? activeLineRef : undefined}
                  type="button"
                  onClick={() => onSeek(line.time)}
                  className={`block w-full transition-all duration-300 ${
                    karaoke ? 'text-center' : 'text-left'
                  }`}
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: karaoke
                      ? isActive
                        ? 'clamp(1.85rem, 7vw, 2.3rem)'
                        : '1.2rem'
                      : isActive
                        ? '1.45rem'
                        : '1.08rem',
                    fontWeight: isActive ? 700 : 500,
                    lineHeight: karaoke ? 1.28 : 1.4,
                    color: isActive
                      ? 'var(--accent-color)'
                      : isPast
                        ? 'rgba(255,255,255,0.45)'
                        : 'rgba(255,255,255,0.68)',
                    transform: isActive ? 'scale(1.02)' : 'scale(1)',
                    textShadow:
                      isActive && karaoke ? '0 0 28px rgba(var(--accent-rgb), 0.55)' : 'none',
                  }}
                >
                  {line.text}
                </button>
              );
            })}
          </div>
        ) : hasPlain && lyrics?.plain ? (
          <div
            className={`space-y-4 pb-24 whitespace-pre-wrap leading-relaxed text-white/85 ${
              karaoke ? 'text-center font-display text-xl font-semibold' : 'text-left text-[15px]'
            }`}
          >
            {lyrics.plain}
          </div>
        ) : (
          <div className="flex h-full flex-col items-center justify-center px-4 text-center">
            <Mic2 className="mb-3 h-10 w-10 text-white/40" />
            <p className="font-display text-lg font-semibold text-white">
              Lyrics not available
            </p>
            <p className="mt-1 text-xs text-white/60">
              We couldn't find synced or plain lyrics for this track right now.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
