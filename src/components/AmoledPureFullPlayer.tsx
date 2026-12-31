import {
  Check,
  ChevronDown,
  Download,
  GripVertical,
  Heart,
  Info,
  ListMusic,
  Loader2,
  Mic2,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Radio,
  Repeat,
  Repeat1,
  RotateCcw,
  Share2,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  ThumbsDown,
  Timer,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { formatTime } from '../data/catalog';
import { extractSongAccentColor } from '../utils/colorExtractor';
import { fetchLyricsForSong } from '../services/lyrics';
import { shareLocalSongFile } from '../services/localSongs';
import type { LyricsResult, RepeatMode, SleepTimerOption, Song } from '../types';
import { useBackLayer } from '../utils/backStack';
import { useBodyScrollLock } from '../utils/scrollLock';
import { Artwork } from './Artwork';
import type { DownloadState } from './DownloadButton';

const SLEEP_OPTIONS: Array<{ id: SleepTimerOption; label: string }> = [
  { id: 'off', label: 'Off' },
  { id: '5', label: '5 min' },
  { id: '10', label: '10 min' },
  { id: '15', label: '15 min' },
  { id: '30', label: '30 min' },
  { id: '45', label: '45 min' },
  { id: '60', label: '60 min' },
  { id: 'end', label: 'End of Song' },
];

interface AmoledPureFullPlayerProps {
  song: Song;
  queue: Song[];
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  shuffle: boolean;
  repeat: RepeatMode;
  isLiked: boolean;
  sleepTimer: SleepTimerOption;
  sleepRemainingSec: number | null;
  downloadState?: DownloadState;
  isOfflineSong?: boolean;
  onClose: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (seconds: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleLike: () => void;
  onOpenPlaylistPicker: () => void;
  onSelectFromQueue: (song: Song) => void;
  onReorderQueue: (nextQueue: Song[]) => void;
  onClearQueue: () => void;
  onSelectSleepTimer: (option: SleepTimerOption) => void;
  onOpenEqualizer: () => void;
  onViewArtist: (artist: string) => void;
  onStartRadio: (song: Song) => void;
  onDownloadSong?: (song: Song) => void;
  onRemoveDownload?: (songId: string) => void;
}

/** White scalloped flower-shape SVG backing for the center play/pause button. */
function ScallopedFlowerShape() {
  const path = useMemo(() => {
    const cx = 50;
    const cy = 50;
    const lobes = 10;
    const outer = 47;
    const inner = 39;
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < lobes * 2; i++) {
      const angle = (Math.PI * i) / lobes - Math.PI / 2;
      const r = i % 2 === 0 ? outer : inner;
      pts.push([cx + r * Math.cos(angle), cy + r * Math.sin(angle)]);
    }
    let d = `M ${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
    for (let i = 0; i < pts.length; i++) {
      const next = pts[(i + 1) % pts.length];
      const midX = (pts[i][0] + next[0]) / 2;
      const midY = (pts[i][1] + next[1]) / 2;
      d += ` Q ${pts[i][0].toFixed(2)} ${pts[i][1].toFixed(2)} ${midX.toFixed(2)} ${midY.toFixed(2)}`;
    }
    return d + ' Z';
  }, []);

  return (
    <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden="true">
      <path d={path} fill="#FFFFFF" />
    </svg>
  );
}

/** Animated wavy seekbar reflecting playback progress. */
function WavySeekbar({
  progressPct,
  isPlaying,
  onSeekRatio,
}: {
  progressPct: number;
  isPlaying: boolean;
  onSeekRatio: (ratio: number) => void;
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);

  const handlePointer = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    onSeekRatio(ratio);
  };

  // Smooth repeating sine path spanning 420px
  const wavePath =
    'M0 10 Q 6 3 12 10 T 24 10 T 36 10 T 48 10 T 60 10 T 72 10 T 84 10 T 96 10 T 108 10 T 120 10 T 132 10 T 144 10 T 156 10 T 168 10 T 180 10 T 192 10 T 204 10 T 216 10 T 228 10 T 240 10 T 252 10 T 264 10 T 276 10 T 288 10 T 300 10 T 312 10 T 324 10 T 336 10 T 348 10 T 360 10 T 372 10 T 384 10 T 396 10 T 408 10 T 420 10';

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label="Seek progress"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progressPct)}
      onClick={(e) => handlePointer(e.clientX)}
      onTouchMove={(e) => {
        const x = e.touches[0]?.clientX;
        if (typeof x === 'number') handlePointer(x);
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') onSeekRatio(Math.min(1, (progressPct + 5) / 100));
        if (e.key === 'ArrowLeft') onSeekRatio(Math.max(0, (progressPct - 5) / 100));
      }}
      className="eg-slider-touch relative flex h-7 w-full cursor-pointer items-center select-none"
    >
      {/* Remaining straight track */}
      <div className="h-[3px] w-full rounded-full bg-white/30" />

      {/* Played wavy clip */}
      <div
        className="pointer-events-none absolute top-1/2 left-0 h-5 -translate-y-1/2 overflow-hidden"
        style={{ width: `${progressPct}%` }}
      >
        <svg
          viewBox="0 0 420 20"
          preserveAspectRatio="none"
          className={`h-full w-[420px] ${isPlaying ? 'animate-amoled-wave' : ''}`}
        >
          <path d={wavePath} fill="none" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      </div>

      {/* Playhead thumb */}
      <span
        className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white"
        style={{ left: `${progressPct}%` }}
      />
    </div>
  );
}

export function AmoledPureFullPlayer({
  song,
  queue,
  isPlaying,
  currentTime,
  duration,
  shuffle,
  repeat,
  isLiked,
  sleepTimer,
  sleepRemainingSec,
  downloadState,
  isOfflineSong = false,
  onClose,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onToggleShuffle,
  onCycleRepeat,
  onToggleLike,
  onOpenPlaylistPicker,
  onSelectFromQueue,
  onReorderQueue,
  onClearQueue,
  onSelectSleepTimer,
  onOpenEqualizer,
  onViewArtist,
  onStartRadio,
  onDownloadSong,
  onRemoveDownload,
}: AmoledPureFullPlayerProps) {
  const [modePill, setModePill] = useState<'song' | 'best-part'>('song');
  const [showQueue, setShowQueue] = useState(false);
  const [showLyrics, setShowLyrics] = useState(false);
  const [forceLandscape, setForceLandscape] = useState(false);
  const [isDeviceLandscape, setIsDeviceLandscape] = useState(
    () => typeof window !== 'undefined' && window.innerWidth > window.innerHeight
  );
  const [showMenu, setShowMenu] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [showSleep, setShowSleep] = useState(false);
  const [albumTint, setAlbumTint] = useState('#1DB954');
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [lyrics, setLyrics] = useState<LyricsResult | null>(null);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDraggingClose, setIsDraggingClose] = useState(false);
  const dragStartYRef = useRef<number | null>(null);
  const dragStartXRef = useRef<number | null>(null);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);

  useBodyScrollLock(true);
  useBackLayer(showLyrics, 'amoled-lyrics', () => {
    setShowLyrics(false);
    setForceLandscape(false);
  });
  useBackLayer(showQueue, 'amoled-queue', () => setShowQueue(false));
  useBackLayer(showMenu, 'amoled-menu', () => setShowMenu(false));
  useBackLayer(showDetails, 'amoled-details', () => setShowDetails(false));
  useBackLayer(showSleep, 'amoled-sleep', () => setShowSleep(false));

  const shouldIgnoreSwipe = (target: EventTarget | null) => {
    if (!(target instanceof Element)) return false;
    return Boolean(
      target.closest('input, textarea, select, [role="slider"], .eg-scrollable, .eg-slider-touch')
    );
  };

  const handlePlayerTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (showLyrics || showQueue || showMenu || showDetails || showSleep) return;
    if (e.touches.length !== 1) return;
    if (shouldIgnoreSwipe(e.target)) return;
    dragStartYRef.current = e.touches[0].clientY;
    dragStartXRef.current = e.touches[0].clientX;
    setIsDraggingClose(true);
  };

  const handlePlayerTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null || dragStartXRef.current === null) return;
    if (e.touches.length !== 1) return;
    const dy = e.touches[0].clientY - dragStartYRef.current;
    const dx = Math.abs(e.touches[0].clientX - dragStartXRef.current);
    if (dy > 0 && dy > dx) {
      setDragOffsetY(Math.min(dy, 260));
    } else if (dy <= 0) {
      setDragOffsetY(0);
    }
  };

  const handlePlayerTouchEnd = () => {
    if (dragStartYRef.current === null) return;
    const finalOffset = dragOffsetY;
    dragStartYRef.current = null;
    dragStartXRef.current = null;
    setIsDraggingClose(false);
    if (finalOffset > 90) {
      setDragOffsetY(0);
      onClose();
    } else {
      setDragOffsetY(0);
    }
  };

  const safeDuration = Math.max(duration || song.duration || 200, 1);
  const progressPct = Math.max(0, Math.min(100, (currentTime / safeDuration) * 100));
  const isDownloaded = downloadState?.status === 'downloaded' || Boolean(song.isDownloaded);
  const isDownloading = downloadState?.status === 'downloading';

  useEffect(() => {
    let active = true;
    extractSongAccentColor(song).then((color) => {
      if (active && color) setAlbumTint(color);
    });
    return () => {
      active = false;
    };
  }, [song.id]);

  useEffect(() => {
    const onResize = () => setIsDeviceLandscape(window.innerWidth > window.innerHeight);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!showLyrics) return;
    let active = true;
    setLyricsLoading(true);
    fetchLyricsForSong(song).then((res) => {
      if (!active) return;
      setLyrics(res);
      setLyricsLoading(false);
    });
    return () => {
      active = false;
    };
  }, [showLyrics, song.id]);

  const activeLyricIdx = useMemo(() => {
    if (!lyrics || lyrics.synced.length === 0) return -1;
    let idx = 0;
    for (let i = 0; i < lyrics.synced.length; i++) {
      if (currentTime >= lyrics.synced[i].time - 0.15) idx = i;
      else break;
    }
    return idx;
  }, [lyrics, currentTime]);

  useEffect(() => {
    if (showLyrics && activeLyricIdx >= 0 && activeLineRef.current) {
      activeLineRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [showLyrics, activeLyricIdx]);

  const showToast = (msg: string) => {
    setShareNote(msg);
    window.setTimeout(() => setShareNote((prev) => (prev === msg ? null : prev)), 2500);
  };

  const handleShare = async () => {
    if (song.isLocal) {
      const ok = await shareLocalSongFile(song);
      showToast(ok ? 'Share sheet opened' : 'Share not available');
      return;
    }
    const shareUrl = `https://www.youtube.com/watch?v=${song.id}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: song.title, text: `${song.title} — ${song.artist}`, url: shareUrl });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    try {
      await navigator.clipboard?.writeText(shareUrl);
      showToast('Link copied');
    } catch {
      showToast('Could not copy link');
    }
  };

  const moveQueueItem = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || toIdx < 0 || toIdx >= queue.length) return;
    const next = [...queue];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    onReorderQueue(next);
  };

  const landscapeActive = showLyrics && (isDeviceLandscape || forceLandscape);

  const sleepBadge =
    sleepTimer === 'end'
      ? 'End'
      : sleepRemainingSec !== null && sleepRemainingSec > 0
        ? formatTime(sleepRemainingSec)
        : null;

  return (
    <div
      className="eg-fullscreen-overlay z-[100] flex items-center justify-center bg-black"
      role="dialog"
      aria-modal="true"
      aria-label="Full music player"
    >
      <div
        onTouchStart={handlePlayerTouchStart}
        onTouchMove={handlePlayerTouchMove}
        onTouchEnd={handlePlayerTouchEnd}
        onTouchCancel={handlePlayerTouchEnd}
        style={{
          transform: dragOffsetY > 0 ? `translate3d(0, ${dragOffsetY}px, 0)` : undefined,
          transition: isDraggingClose ? 'none' : 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
        className={`relative flex h-[100dvh] w-full flex-col overflow-hidden bg-black ${
          landscapeActive ? 'max-w-full' : 'max-w-[430px]'
        }`}
      >
        {/* Full-screen cover art background */}
        <div className="pointer-events-none absolute inset-0">
          <img
            src={song.thumbnail}
            alt=""
            referrerPolicy="no-referrer"
            onError={(e) => {
              const img = e.currentTarget as HTMLImageElement;
              if (img.dataset.fallbackApplied === song.id) return;
              img.dataset.fallbackApplied = song.id;
              img.src = song.fallbackCover;
            }}
            className="h-full w-full object-cover"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0.12) 32%, rgba(0,0,0,0.72) 66%, rgba(0,0,0,0.96) 100%)',
            }}
          />
        </div>

        {/* Top bar */}
        <div className="relative z-10 flex items-center justify-between px-4 pt-[max(14px,env(safe-area-inset-top))] pb-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close player"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-black/45 text-white"
          >
            <ChevronDown className="h-6 w-6" />
          </button>

          {/* Small pills: Song / Best Part */}
          <div className="flex items-center gap-1 rounded-full bg-black/50 p-1">
            <button
              type="button"
              onClick={() => setModePill('song')}
              className="rounded-full px-3.5 py-1 text-[11px] font-semibold transition-all"
              style={{
                backgroundColor: modePill === 'song' ? '#FFFFFF' : 'transparent',
                color: modePill === 'song' ? '#000000' : '#FFFFFF',
              }}
            >
              Song
            </button>
            <button
              type="button"
              onClick={() => {
                setModePill('best-part');
                onSeek(Math.round(safeDuration * 0.35));
              }}
              className="rounded-full px-3.5 py-1 text-[11px] font-semibold transition-all"
              style={{
                backgroundColor: modePill === 'best-part' ? '#1DB954' : 'transparent',
                color: modePill === 'best-part' ? '#000000' : '#FFFFFF',
              }}
            >
              Best Part
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowMenu(true)}
            aria-label="Song menu"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-black/45 text-white"
          >
            <MoreHorizontal className="h-5 w-5" />
          </button>
        </div>

        {/* Share / status toast */}
        {shareNote && (
          <div className="pointer-events-none fixed top-20 inset-x-0 z-50 flex justify-center">
            <span className="rounded-full bg-[#1A1A1A] px-4 py-1.5 text-xs font-semibold text-white">
              {shareNote}
            </span>
          </div>
        )}

        {/* Spacer pushes controls to bottom */}
        <div className="flex-1" />

        {/* Bottom Player Dock */}
        <div className="relative z-10 space-y-4 px-5 pb-[max(22px,env(safe-area-inset-bottom))]">
          {/* Title + Artist + Right 3 white square buttons */}
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0 flex-1">
              {isOfflineSong && (
                <span className="mb-1.5 inline-block rounded-full bg-[#1DB954] px-2.5 py-0.5 text-[10px] font-bold text-black">
                  Offline
                </span>
              )}
              <h1 className="truncate text-[26px] font-bold leading-tight text-white">
                {song.title}
              </h1>
              <button
                type="button"
                onClick={() => {
                  onViewArtist(song.artist);
                  onClose();
                }}
                className="mt-0.5 block truncate text-sm font-medium text-[#B3B3B3] hover:text-white"
              >
                {song.artist}
              </button>
            </div>

            {/* 3 white square buttons: download, dislike, heart */}
            <div className="flex shrink-0 items-center gap-2">
              {onDownloadSong && !song.isLocal && (
                <button
                  type="button"
                  onClick={() => onDownloadSong(song)}
                  aria-label={isDownloaded ? 'Downloaded' : 'Download song'}
                  className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-white text-black transition-transform active:scale-90"
                >
                  {isDownloading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : isDownloaded ? (
                    <Check className="h-5 w-5 text-[#1DB954] stroke-[2.8]" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={onNext}
                aria-label="Dislike and skip"
                className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-white text-black transition-transform active:scale-90"
              >
                <ThumbsDown className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onToggleLike}
                aria-label={isLiked ? 'Unlike song' : 'Like song'}
                className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-white text-black transition-transform active:scale-90"
              >
                <Heart
                  className="h-4 w-4"
                  style={{
                    color: isLiked ? '#1DB954' : '#000000',
                    fill: isLiked ? '#1DB954' : 'none',
                  }}
                />
              </button>
            </div>
          </div>

          {/* Wavy Seekbar + times */}
          <div className="space-y-1">
            <WavySeekbar
              progressPct={progressPct}
              isPlaying={isPlaying}
              onSeekRatio={(ratio) => onSeek(ratio * safeDuration)}
            />
            <div className="flex items-center justify-between text-[11px] font-medium tabular-nums text-[#B3B3B3]">
              <span>{formatTime(currentTime)}</span>
              <span>{formatTime(safeDuration)}</span>
            </div>
          </div>

          {/* Big controls: grey rounded square prev/next + white scalloped flower play/pause */}
          <div className="flex items-center justify-center gap-6 py-1">
            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous song"
              className="flex h-16 w-16 items-center justify-center rounded-[20px] bg-[#1A1A1A] text-white transition-transform active:scale-90"
            >
              <SkipBack className="h-6 w-6 fill-current" />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="relative flex h-[84px] w-[84px] items-center justify-center text-black transition-transform active:scale-90"
            >
              <ScallopedFlowerShape />
              <span className="relative z-10 flex items-center justify-center">
                {isPlaying ? (
                  <Pause className="h-8 w-8 fill-current" />
                ) : (
                  <Play className="ml-1 h-8 w-8 fill-current" />
                )}
              </span>
            </button>

            <button
              type="button"
              onClick={onNext}
              aria-label="Next song"
              className="flex h-16 w-16 items-center justify-center rounded-[20px] bg-[#1A1A1A] text-white transition-transform active:scale-90"
            >
              <SkipForward className="h-6 w-6 fill-current" />
            </button>
          </div>

          {/* Bottom row small round buttons: lyrics, sleep timer, queue, shuffle, repeat, white dots menu */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowLyrics(true)}
              aria-label="Lyrics"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-[#1A1A1A] text-white transition-transform active:scale-90"
            >
              <Mic2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowSleep(true)}
              aria-label="Sleep timer"
              className="relative flex h-11 w-11 items-center justify-center rounded-full bg-[#1A1A1A] transition-transform active:scale-90"
              style={{ color: sleepBadge ? '#1DB954' : '#FFFFFF' }}
            >
              <Timer className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowQueue(true)}
              aria-label="Queue"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-[#1A1A1A] text-white transition-transform active:scale-90"
            >
              <ListMusic className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label="Toggle shuffle"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-[#1A1A1A] transition-transform active:scale-90"
              style={{ color: shuffle ? '#1DB954' : '#FFFFFF' }}
            >
              <Shuffle className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onCycleRepeat}
              aria-label={`Repeat: ${repeat}`}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-[#1A1A1A] transition-transform active:scale-90"
              style={{ color: repeat !== 'off' ? '#1DB954' : '#FFFFFF' }}
            >
              {repeat === 'one' ? <Repeat1 className="h-4 w-4" /> : <Repeat className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setShowMenu(true)}
              aria-label="More options"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-black transition-transform active:scale-90"
            >
              <MoreHorizontal className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* QUEUE SHEET tinted with album color */}
        {showQueue && (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70">
            <div
              className="flex max-h-[82vh] w-full max-w-[430px] flex-col overflow-hidden rounded-t-[28px] p-5"
              style={{
                background: `linear-gradient(180deg, ${albumTint}55 0%, #111111 32%, #000000 100%)`,
              }}
            >
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-lg font-bold text-white">Queue</h2>
                <button
                  type="button"
                  onClick={() => setShowQueue(false)}
                  aria-label="Close queue"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Top buttons: Shuffle, Repeat, Radio */}
              <div className="mb-4 grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={onToggleShuffle}
                  className="flex h-10 items-center justify-center gap-1.5 rounded-full text-xs font-semibold"
                  style={{
                    backgroundColor: shuffle ? '#1DB954' : '#1A1A1A',
                    color: shuffle ? '#000000' : '#FFFFFF',
                  }}
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  <span>Shuffle</span>
                </button>
                <button
                  type="button"
                  onClick={onCycleRepeat}
                  className="flex h-10 items-center justify-center gap-1.5 rounded-full text-xs font-semibold"
                  style={{
                    backgroundColor: repeat !== 'off' ? '#1DB954' : '#1A1A1A',
                    color: repeat !== 'off' ? '#000000' : '#FFFFFF',
                  }}
                >
                  {repeat === 'one' ? <Repeat1 className="h-3.5 w-3.5" /> : <Repeat className="h-3.5 w-3.5" />}
                  <span>{repeat === 'one' ? 'One' : 'Repeat'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onStartRadio(song);
                    setShowQueue(false);
                  }}
                  className="flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#1A1A1A] text-xs font-semibold text-white"
                >
                  <Radio className="h-3.5 w-3.5 text-[#1DB954]" />
                  <span>Radio</span>
                </button>
              </div>

              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.1em] text-[#B3B3B3]">
                Continue Playing ({queue.length})
              </p>

              <div className="eg-scrollable no-scrollbar flex-1 space-y-2 pb-4">
                {queue.map((item, idx) => {
                  const active = item.id === song.id;
                  return (
                    <div
                      key={`${item.id}-${idx}`}
                      draggable
                      onDragStart={() => setDraggingIdx(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (draggingIdx !== null) moveQueueItem(draggingIdx, idx);
                        setDraggingIdx(null);
                      }}
                      onDragEnd={() => setDraggingIdx(null)}
                      className="flex items-center gap-2.5 rounded-[16px] bg-[#1A1A1A]/90 p-2"
                      style={{ opacity: draggingIdx === idx ? 0.55 : 1 }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectFromQueue(item);
                          setShowQueue(false);
                        }}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        <Artwork
                          src={item.thumbnail}
                          fallbackSrc={item.fallbackCover}
                          alt={item.title}
                          className="h-11 w-11 shrink-0 rounded-[12px]"
                        />
                        <div className="min-w-0 flex-1">
                          <p
                            className="truncate text-sm font-semibold"
                            style={{ color: active ? '#1DB954' : '#FFFFFF' }}
                          >
                            {item.title}
                          </p>
                          <p className="truncate text-xs text-[#888888]">{item.artist}</p>
                        </div>
                        <span className="shrink-0 text-[11px] tabular-nums text-[#888888]">
                          {formatTime(item.duration)}
                        </span>
                      </button>

                      {/* Drag / reorder handle */}
                      <button
                        type="button"
                        onClick={() => moveQueueItem(idx, idx > 0 ? idx - 1 : idx + 1)}
                        aria-label={`Reorder ${item.title}`}
                        className="flex h-9 w-7 shrink-0 cursor-grab items-center justify-center text-[#888888] active:cursor-grabbing"
                      >
                        <GripVertical className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* SONG MENU BOTTOM SHEET (ONLY real working EchoGlass options) */}
        {showMenu && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/75"
            onClick={() => setShowMenu(false)}
          >
            <div
              className="w-full max-w-[430px] rounded-t-[28px] bg-[#1A1A1A] p-5 pb-[max(24px,env(safe-area-inset-bottom))]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/20" />

              {/* Top 3 buttons: Radio, Add, Share */}
              <div className="mb-4 grid grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    onStartRadio(song);
                  }}
                  className="flex flex-col items-center gap-1.5 rounded-[16px] bg-black/50 py-3 text-xs font-semibold text-white"
                >
                  <Radio className="h-5 w-5 text-[#1DB954]" />
                  <span>Radio</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    onOpenPlaylistPicker();
                  }}
                  className="flex flex-col items-center gap-1.5 rounded-[16px] bg-black/50 py-3 text-xs font-semibold text-white"
                >
                  <Plus className="h-5 w-5 text-white" />
                  <span>Add</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    void handleShare();
                  }}
                  className="flex flex-col items-center gap-1.5 rounded-[16px] bg-black/50 py-3 text-xs font-semibold text-white"
                >
                  <Share2 className="h-5 w-5 text-white" />
                  <span>Share</span>
                </button>
              </div>

              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    onViewArtist(song.artist);
                    onClose();
                  }}
                  className="flex w-full items-center gap-3.5 rounded-[14px] px-3 py-3 text-left text-sm font-medium text-white hover:bg-white/5"
                >
                  <UserRound className="h-5 w-5 text-[#A3A3A3]" />
                  <span>View artist</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    onToggleLike();
                  }}
                  className="flex w-full items-center gap-3.5 rounded-[14px] px-3 py-3 text-left text-sm font-medium text-white hover:bg-white/5"
                >
                  <Heart
                    className="h-5 w-5"
                    style={{ color: isLiked ? '#1DB954' : '#A3A3A3', fill: isLiked ? '#1DB954' : 'none' }}
                  />
                  <span>{isLiked ? 'Remove from library' : 'Add to library'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    setShowLyrics(true);
                  }}
                  className="flex w-full items-center gap-3.5 rounded-[14px] px-3 py-3 text-left text-sm font-medium text-white hover:bg-white/5"
                >
                  <Mic2 className="h-5 w-5 text-[#A3A3A3]" />
                  <span>Show Lyrics</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    onClearQueue();
                    showToast('Queue cleared');
                  }}
                  className="flex w-full items-center gap-3.5 rounded-[14px] px-3 py-3 text-left text-sm font-medium text-white hover:bg-white/5"
                >
                  <Trash2 className="h-5 w-5 text-[#A3A3A3]" />
                  <span>Clear queue</span>
                </button>

                {isDownloaded && onRemoveDownload && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowMenu(false);
                      onRemoveDownload(song.id);
                      showToast('Download removed');
                    }}
                    className="flex w-full items-center gap-3.5 rounded-[14px] px-3 py-3 text-left text-sm font-medium text-rose-400 hover:bg-white/5"
                  >
                    <Download className="h-5 w-5" />
                    <span>Remove download</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    setShowDetails(true);
                  }}
                  className="flex w-full items-center gap-3.5 rounded-[14px] px-3 py-3 text-left text-sm font-medium text-white hover:bg-white/5"
                >
                  <Info className="h-5 w-5 text-[#A3A3A3]" />
                  <span>Details</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    onClose();
                    onOpenEqualizer();
                  }}
                  className="flex w-full items-center gap-3.5 rounded-[14px] px-3 py-3 text-left text-sm font-medium text-white hover:bg-white/5"
                >
                  <Sliders className="h-5 w-5 text-[#A3A3A3]" />
                  <span>Equalizer</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TRACK DETAILS MODAL */}
        {showDetails && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
            onClick={() => setShowDetails(false)}
          >
            <div
              className="w-full max-w-[350px] space-y-3 rounded-[20px] bg-[#1A1A1A] p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-white">Track Details</h2>
                <button type="button" onClick={() => setShowDetails(false)} className="text-[#888888]">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="space-y-2 text-xs text-[#B3B3B3]">
                <p><span className="text-white font-semibold">Title:</span> {song.title}</p>
                <p><span className="text-white font-semibold">Artist:</span> {song.artist}</p>
                {song.album && <p><span className="text-white font-semibold">Album:</span> {song.album}</p>}
                <p><span className="text-white font-semibold">Duration:</span> {formatTime(safeDuration)}</p>
                <p><span className="text-white font-semibold">Source:</span> {isOfflineSong ? 'Saved Offline' : 'Streamed'}</p>
              </div>
            </div>
          </div>
        )}

        {/* SLEEP TIMER SHEET */}
        {showSleep && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/75"
            onClick={() => setShowSleep(false)}
          >
            <div
              className="w-full max-w-[430px] rounded-t-[28px] bg-[#1A1A1A] p-5 pb-[max(24px,env(safe-area-inset-bottom))]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-base font-bold text-white">Sleep Timer</h2>
                <button type="button" onClick={() => setShowSleep(false)} className="text-[#888888]">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {SLEEP_OPTIONS.map((opt) => {
                  const active = sleepTimer === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        onSelectSleepTimer(opt.id);
                        setShowSleep(false);
                      }}
                      className="h-11 rounded-[14px] text-sm font-semibold"
                      style={{
                        backgroundColor: active ? '#1DB954' : '#000000',
                        color: active ? '#000000' : '#FFFFFF',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* LYRICS (supports automatic Landscape side-by-side layout!) */}
        {showLyrics && (
          <div
            className="fixed inset-0 z-50 flex flex-col overflow-hidden"
            style={{
              background: `linear-gradient(155deg, ${albumTint}aa 0%, #141414 55%, #000000 100%)`,
            }}
          >
            <div className="flex items-center justify-between px-5 pt-[max(14px,env(safe-area-inset-top))] pb-2">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-white/70">
                  {lyrics?.synced.length ? 'Synced Lyrics' : 'Lyrics'}
                </p>
                <p className="truncate text-base font-bold text-white">{song.title}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setForceLandscape((prev) => !prev)}
                  aria-label="Toggle landscape lyrics view"
                  className="flex h-9 items-center gap-1.5 rounded-full bg-black/40 px-3 text-xs font-semibold text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{landscapeActive ? 'Portrait' : 'Landscape'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowLyrics(false);
                    setForceLandscape(false);
                  }}
                  aria-label="Close lyrics"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-black/40 text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div
              className={`flex flex-1 overflow-hidden px-5 pb-6 ${
                landscapeActive ? 'flex-row items-center gap-6' : 'flex-col'
              }`}
            >
              {/* Cover left in landscape */}
              {landscapeActive && (
                <div className="flex w-[38%] max-w-[300px] shrink-0 flex-col items-center gap-3">
                  <Artwork
                    src={song.thumbnail}
                    fallbackSrc={song.fallbackCover}
                    alt={song.title}
                    className="aspect-square w-full rounded-[20px]"
                  />
                  <div className="w-full text-center">
                    <p className="truncate text-base font-bold text-white">{song.title}</p>
                    <p className="truncate text-xs text-white/75">{song.artist}</p>
                  </div>
                </div>
              )}

              {/* Synced lyrics right */}
              <div className="eg-scrollable no-scrollbar flex-1 py-6">
                {lyricsLoading ? (
                  <div className="flex h-full items-center justify-center">
                    <Loader2 className="h-6 w-6 animate-spin text-white" />
                  </div>
                ) : lyrics?.synced.length ? (
                  <div className="space-y-4 pb-20">
                    {lyrics.synced.map((line, i) => {
                      const isActive = i === activeLyricIdx;
                      return (
                        <button
                          key={`${line.time}-${i}`}
                          ref={isActive ? activeLineRef : undefined}
                          type="button"
                          onClick={() => onSeek(line.time)}
                          className="block w-full text-left font-bold leading-snug transition-all"
                          style={{
                            fontSize: isActive ? '24px' : '19px',
                            color: isActive ? '#FFFFFF' : 'rgba(255,255,255,0.42)',
                          }}
                        >
                          {line.text}
                        </button>
                      );
                    })}
                  </div>
                ) : lyrics?.plain ? (
                  <p className="whitespace-pre-wrap text-lg font-medium leading-relaxed text-white/90">
                    {lyrics.plain}
                  </p>
                ) : (
                  <div className="flex h-full flex-col items-center justify-center text-center text-white/70">
                    <Mic2 className="mb-2 h-8 w-8" />
                    <p className="text-sm font-semibold text-white">Lyrics not available</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
