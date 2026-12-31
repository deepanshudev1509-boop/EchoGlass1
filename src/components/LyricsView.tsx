import { Loader2, Mic2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchLyricsForSong } from '../services/lyrics';
import type { LyricsAlign, LyricsHighlightStyle, LyricsResult, Song } from '../types';

interface LyricsViewProps {
  song: Song;
  currentTime: number;
  fontSize?: number;
  lyricsColor?: string;
  highlightColor?: string;
  highlightStyle?: LyricsHighlightStyle;
  align?: LyricsAlign;
  onSeek: (seconds: number) => void;
  onClose: () => void;
}

export function LyricsView({
  song,
  currentTime,
  fontSize = 18,
  lyricsColor = 'rgba(255,255,255,0.68)',
  highlightColor,
  highlightStyle = 'glow',
  align = 'left',
  onSeek,
  onClose,
}: LyricsViewProps) {
  const [lyrics, setLyrics] = useState<LyricsResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [karaoke, setKaraoke] = useState(false);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);

  const activeColor = highlightColor || 'var(--accent-color)';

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
  const resolvedAlign = karaoke ? 'center' : align;

  return (
    <div className="absolute inset-0 z-20 flex flex-col overflow-hidden overscroll-none bg-black/85 backdrop-blur-2xl">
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
              backgroundColor: karaoke ? activeColor : 'rgba(255,255,255,0.12)',
              borderColor: karaoke ? activeColor : 'rgba(255,255,255,0.22)',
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

      <div className="eg-scrollable no-scrollbar flex-1 px-6 py-8">
        {loading ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-white/70">
            <Loader2 className="h-6 w-6 animate-spin" style={{ color: activeColor }} />
            <p className="text-sm">Finding lyrics…</p>
          </div>
        ) : hasSynced && lyrics ? (
          <div
            className={`space-y-4 pb-28 ${resolvedAlign === 'center' ? 'text-center' : 'text-left'}`}
          >
            {lyrics.synced.map((line, i) => {
              const isActive = i === activeIndex;
              const isPast = i < activeIndex;
              const computedSize = karaoke
                ? isActive
                  ? Math.max(26, fontSize + 10)
                  : Math.max(16, fontSize - 1)
                : isActive
                  ? highlightStyle === 'big-bold'
                    ? fontSize + 8
                    : fontSize + 4
                  : fontSize;

              return (
                <button
                  key={`${line.time}-${i}`}
                  ref={isActive ? activeLineRef : undefined}
                  type="button"
                  onClick={() => onSeek(line.time)}
                  className={`block w-full rounded-2xl transition-all duration-300 ${
                    resolvedAlign === 'center' ? 'text-center' : 'text-left'
                  } ${isActive && highlightStyle === 'pill' ? 'px-4 py-2' : ''}`}
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontSize: `${computedSize}px`,
                    fontWeight: isActive ? 700 : 500,
                    lineHeight: 1.35,
                    color: isActive ? (karaoke ? '#ffffff' : activeColor) : lyricsColor,
                    opacity: isActive ? 1 : isPast ? 0.38 : 0.62,
                    backgroundColor:
                      isActive && highlightStyle === 'pill'
                        ? 'rgba(255,255,255,0.14)'
                        : 'transparent',
                    textShadow:
                      isActive && karaoke
                        ? `0 0 22px ${activeColor}, 0 0 10px rgba(255,255,255,0.65)`
                        : isActive && highlightStyle === 'glow'
                          ? `0 0 22px ${activeColor}`
                          : 'none',
                  }}
                >
                  {line.text}
                </button>
              );
            })}
          </div>
        ) : hasPlain && lyrics?.plain ? (
          <div
            className={`pb-24 whitespace-pre-wrap leading-relaxed ${
              resolvedAlign === 'center' ? 'text-center' : 'text-left'
            }`}
            style={{ fontSize: `${fontSize}px`, color: lyricsColor }}
          >
            {lyrics.plain}
          </div>
        ) : (
          <div className="flex h-full flex-col items-center justify-center px-4 text-center">
            <Mic2 className="mb-3 h-10 w-10 text-white/40" />
            <p className="font-display text-lg font-semibold text-white">Lyrics not available</p>
            <p className="mt-1 text-xs text-white/60">
              We couldn't find synced or plain lyrics for this track right now.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
