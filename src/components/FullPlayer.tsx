import {
  ChevronDown,
  Disc3,
  Download,
  Heart,
  ListMusic,
  Mic2,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  Share2,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Timer,
  Volume1,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatTime } from '../data/catalog';
import { downloadLocalSongToPhone, shareLocalSongFile } from '../services/localSongs';
import type {
  LyricsAlign,
  LyricsHighlightStyle,
  PlayButtonShape,
  PlayerStyle,
  ProgressBarStyle,
  RepeatMode,
  SleepTimerOption,
  Song,
  SongChangeAnimation,
  VisualizerStyle,
} from '../types';
import { useBackLayer } from '../utils/backStack';
import { getSongChangeAnimationClass } from '../utils/haptics';
import { useBodyScrollLock } from '../utils/scrollLock';
import { Artwork } from './Artwork';
import { AudioVisualizer } from './AudioVisualizer';
import { DownloadButton, type DownloadState } from './DownloadButton';
import { LyricsView } from './LyricsView';

interface FullPlayerProps {
  song: Song;
  queue: Song[];
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  shuffle: boolean;
  repeat: RepeatMode;
  isLiked: boolean;
  playerStyle: PlayerStyle;
  visualizerStyle: VisualizerStyle;
  volume: number;
  isMuted: boolean;
  sleepTimer: SleepTimerOption;
  sleepRemainingSec: number | null;
  // Part 2 customization props
  lyricsFontSize?: number;
  lyricsColor?: string;
  lyricsHighlightColor?: string;
  lyricsHighlightStyle?: LyricsHighlightStyle;
  lyricsAlign?: LyricsAlign;
  playButtonShape?: PlayButtonShape;
  playButtonSize?: number;
  progressBarStyle?: ProgressBarStyle;
  songChangeAnimation?: SongChangeAnimation;
  songChangeDirection?: 'next' | 'prev';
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
  onVolumeChange: (volume: number) => void;
  onToggleMute: () => void;
  onSelectSleepTimer: (option: SleepTimerOption) => void;
  onChangePlayerStyle: (style: PlayerStyle) => void;
  onOpenEqualizer: () => void;
  isOfflineSong?: boolean;
  downloadState?: DownloadState;
  onDownloadSong?: (song: Song) => void;
}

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

const STYLE_CYCLE: PlayerStyle[] = ['big', 'round', 'full-cover', 'vinyl', 'cassette'];

const WAVEFORM_HEIGHTS = [
  28, 46, 72, 38, 86, 56, 40, 94, 62, 34, 78, 52, 88, 42, 68, 96, 50, 36, 82, 60, 44, 90, 54, 32,
  74, 48, 66, 38,
];

export function FullPlayer({
  song,
  queue,
  isPlaying,
  currentTime,
  duration,
  shuffle,
  repeat,
  isLiked,
  playerStyle,
  visualizerStyle,
  volume,
  isMuted,
  sleepTimer,
  sleepRemainingSec,
  lyricsFontSize = 18,
  lyricsColor = 'rgba(255,255,255,0.68)',
  lyricsHighlightColor,
  lyricsHighlightStyle = 'glow',
  lyricsAlign = 'left',
  playButtonShape = 'circle',
  playButtonSize = 68,
  progressBarStyle = 'thin',
  songChangeAnimation = 'slide',
  songChangeDirection = 'next',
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
  onVolumeChange,
  onToggleMute,
  onSelectSleepTimer,
  onChangePlayerStyle,
  onOpenEqualizer,
  isOfflineSong = false,
  downloadState,
  onDownloadSong,
}: FullPlayerProps) {
  const [showQueue, setShowQueue] = useState(false);
  const [showLyrics, setShowLyrics] = useState(false);
  const [showSleepSheet, setShowSleepSheet] = useState(false);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDraggingClose, setIsDraggingClose] = useState(false);
  const dragStartYRef = useRef<number | null>(null);
  const dragStartXRef = useRef<number | null>(null);
  const [downloadToast, setDownloadToast] = useState<{
    message: string;
    canShare?: boolean;
  } | null>(null);

  useBodyScrollLock(true);
  useBackLayer(showLyrics, 'fp-lyrics', () => setShowLyrics(false));
  useBackLayer(showQueue, 'fp-queue', () => setShowQueue(false));
  useBackLayer(showSleepSheet, 'fp-sleep', () => setShowSleepSheet(false));

  const shouldIgnoreSwipe = (target: EventTarget | null) => {
    if (!(target instanceof Element)) return false;
    return Boolean(
      target.closest('input, textarea, select, [role="slider"], .eg-scrollable, .eg-slider-touch')
    );
  };

  const handlePlayerTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (showLyrics || showQueue || showSleepSheet) return;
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

  useEffect(() => {
    if (!downloadToast) return;
    const t = window.setTimeout(() => setDownloadToast(null), 4000);
    return () => window.clearTimeout(t);
  }, [downloadToast]);

  const handleDownloadLocal = async () => {
    if (!song.isLocal) return;
    const result = await downloadLocalSongToPhone(song);
    if (result === 'downloaded') {
      setDownloadToast({ message: 'Gaana phone me save ho gaya' });
    } else if (result === 'shared') {
      setDownloadToast({ message: 'File share sheet me khul gayi' });
    } else if (result === 'blocked') {
      setDownloadToast({
        message: 'Download block hua — Share se save karein',
        canShare: true,
      });
    } else {
      setDownloadToast({ message: 'Song file nahi mili' });
    }
  };

  const handleShareLocal = async () => {
    if (!song.isLocal) return;
    const ok = await shareLocalSongFile(song);
    if (ok) {
      setDownloadToast({ message: 'Gaana share kar diya gaya' });
    } else {
      setDownloadToast({ message: 'Is device par Share available nahi hai' });
    }
  };

  const safeDuration = Math.max(duration || song.duration || 200, 1);
  const progressPct = Math.max(0, Math.min(100, (currentTime / safeDuration) * 100));

  const cyclePlayerStyle = () => {
    const idx = STYLE_CYCLE.indexOf(playerStyle);
    const next = STYLE_CYCLE[(idx + 1) % STYLE_CYCLE.length];
    onChangePlayerStyle(next);
  };

  const shortStyleLabel =
    playerStyle === 'big'
      ? 'Square'
      : playerStyle === 'round'
        ? 'Disc'
        : playerStyle === 'full-cover'
          ? 'Cover'
          : playerStyle === 'vinyl'
            ? 'Vinyl'
            : playerStyle === 'cassette'
              ? 'Tape'
              : 'Card';

  const sleepBadge =
    sleepTimer === 'end'
      ? 'End'
      : sleepRemainingSec !== null && sleepRemainingSec > 0
        ? formatTime(sleepRemainingSec)
        : null;

  const resolvedPlaySize = Math.max(54, Math.min(82, playButtonSize));
  const songAnimClass = getSongChangeAnimationClass(songChangeAnimation, songChangeDirection);
  const playShapeClass =
    playButtonShape === 'rounded-square'
      ? 'rounded-[22px]'
      : 'rounded-full';

  return (
    <div
      className="eg-fullscreen-overlay z-[100] flex items-center justify-center bg-[#060a14]"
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
        className="animate-sheet-up relative flex h-[100dvh] w-full max-w-[430px] flex-col overflow-hidden bg-[#060a14]"
      >
        {/* Background layer */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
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
            className={`h-full w-full object-cover transition-all duration-700 ${
              playerStyle === 'full-cover'
                ? 'scale-105 brightness-75 saturate-125'
                : 'scale-125 blur-[58px] saturate-150 brightness-50'
            }`}
          />
          <div
            className="absolute inset-0 transition-all duration-700"
            style={{
              background:
                playerStyle === 'full-cover'
                  ? 'linear-gradient(180deg, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0.18) 38%, rgba(0,0,0,0.78) 76%, rgba(0,0,0,0.92) 100%)'
                  : 'radial-gradient(circle at 50% 28%, rgba(var(--accent-rgb), 0.34) 0%, rgba(0,0,0,0.45) 55%, rgba(0,0,0,0.82) 100%)',
            }}
          />
        </div>

        {/* Content wrapper */}
        <div className="relative z-10 flex h-full flex-col justify-between px-6 pt-[max(16px,env(safe-area-inset-top))] pb-[max(22px,env(safe-area-inset-bottom))]">
          {/* Top bar */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close player"
              className="liquid-glass-button flex h-10 w-10 items-center justify-center rounded-full text-white"
            >
              <ChevronDown className="h-5 w-5" />
            </button>

            <div className="text-center">
              <div className="flex items-center justify-center gap-1.5">
                <p className="text-[11px] font-medium text-white/60">Now Playing</p>
                {(isOfflineSong || song.isDownloaded || song.isLocal) && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-400/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                    <WifiOff className="h-2.5 w-2.5" />
                    <span>Offline</span>
                  </span>
                )}
              </div>
              <p className="text-xs font-semibold capitalize text-white/90">
                {song.isDownloaded
                  ? 'Downloaded'
                  : song.isLocal
                    ? 'Offline MP3'
                    : song.section === 'search'
                      ? 'YouTube Stream'
                      : `${song.section} hits`}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowQueue(true)}
              aria-label="Open queue"
              className="liquid-glass-button flex h-10 w-10 items-center justify-center rounded-full text-white"
            >
              <ListMusic className="h-[18px] w-[18px]" />
            </button>
          </div>

          {/* Centerpiece artwork adapted to Player Style */}
          <div className="my-2 flex flex-1 flex-col items-center justify-center gap-3 overflow-hidden">
            <div
              key={`art-${song.id}`}
              className={`flex w-full flex-col items-center justify-center ${songAnimClass}`}
            >
            {playerStyle === 'big' && (
              <div className="w-full max-w-[290px]">
                <Artwork
                  src={song.thumbnail}
                  fallbackSrc={song.fallbackCover}
                  alt={song.title}
                  className="aspect-square w-full rounded-[32px] border border-white/20 shadow-[0_28px_60px_-14px_rgba(0,0,0,0.72)]"
                  imgClassName={`transition-transform duration-500 ${isPlaying ? 'scale-100' : 'scale-[0.94]'}`}
                />
              </div>
            )}

            {playerStyle === 'round' && (
              <div
                className="liquid-glass flex h-[268px] w-[268px] items-center justify-center rounded-full p-4 transition-shadow duration-700"
                style={{
                  boxShadow: isPlaying
                    ? '0 24px 56px -14px rgba(var(--accent-rgb), 0.55), inset 0 1px 0 rgba(255,255,255,0.34)'
                    : '0 20px 44px -16px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.22)',
                  borderColor: isPlaying
                    ? 'rgba(var(--accent-rgb), 0.5)'
                    : 'rgba(255,255,255,0.24)',
                }}
              >
                <div
                  className={`relative h-full w-full overflow-hidden rounded-full border-2 border-white/30 ${
                    isPlaying ? 'animate-vinyl' : 'animate-vinyl-paused'
                  }`}
                >
                  <Artwork
                    src={song.thumbnail}
                    fallbackSrc={song.fallbackCover}
                    alt={song.title}
                    className="h-full w-full rounded-full"
                  />
                  <div className="pointer-events-none absolute top-1/2 left-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/40 bg-black/55 backdrop-blur-md">
                    <div
                      className="h-3.5 w-3.5 rounded-full"
                      style={{ backgroundColor: 'var(--accent-color)' }}
                    />
                  </div>
                </div>
              </div>
            )}

            {playerStyle === 'vinyl' && (
              <div className="relative flex items-center justify-center">
                <div
                  className="pointer-events-none absolute -top-2 right-2 z-20 h-28 w-2 origin-top rounded-full bg-gradient-to-b from-slate-200 via-slate-400 to-slate-600 shadow-lg transition-transform duration-500"
                  style={{ transform: isPlaying ? 'rotate(24deg)' : 'rotate(4deg)' }}
                >
                  <div className="absolute -top-2 -left-2 h-6 w-6 rounded-full border border-white/50 bg-slate-300 shadow" />
                </div>

                <div
                  className={`relative flex h-[272px] w-[272px] items-center justify-center rounded-full border border-white/20 shadow-[0_28px_60px_-10px_rgba(0,0,0,0.85)] ${
                    isPlaying ? 'animate-vinyl' : 'animate-vinyl-paused'
                  }`}
                  style={{
                    background:
                      'repeating-radial-gradient(circle at center, #0d0d10 0px, #0d0d10 4px, #1d1d24 5px, #0d0d10 6px)',
                  }}
                >
                  <div className="h-[118px] w-[118px] overflow-hidden rounded-full border-4 border-white/25 shadow-xl">
                    <Artwork
                      src={song.thumbnail}
                      fallbackSrc={song.fallbackCover}
                      alt={song.title}
                      className="h-full w-full rounded-full"
                    />
                  </div>
                  <div className="pointer-events-none absolute top-1/2 left-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/50 bg-black" />
                </div>
              </div>
            )}

            {playerStyle === 'cassette' && (
              <div className="liquid-glass-strong relative w-full max-w-[310px] rounded-[28px] border border-white/30 p-4 shadow-2xl">
                <div
                  className="mb-3 flex items-center gap-3 rounded-2xl p-2.5"
                  style={{
                    background:
                      'linear-gradient(135deg, rgba(var(--accent-rgb), 0.28), rgba(255,255,255,0.08))',
                  }}
                >
                  <Artwork
                    src={song.thumbnail}
                    fallbackSrc={song.fallbackCover}
                    alt={song.title}
                    className="h-12 w-12 shrink-0 rounded-xl"
                  />
                  <div className="min-w-0 flex-1 text-left">
                    <p className="font-display truncate text-sm font-bold text-white">
                      {song.title}
                    </p>
                    <p className="truncate text-[11px] text-white/75">{song.artist}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/20 bg-black/55 px-5 py-4">
                  <div
                    className={`flex h-14 w-14 items-center justify-center rounded-full border-2 border-white/55 bg-white/10 ${
                      isPlaying ? 'animate-reel' : 'animate-reel-paused'
                    }`}
                  >
                    <div
                      className="h-5 w-5 rounded-full border-2 border-dashed border-white/80"
                      style={{ backgroundColor: 'rgba(var(--accent-rgb), 0.4)' }}
                    />
                  </div>
                  <div className="h-8 flex-1 overflow-hidden rounded-lg bg-gradient-to-b from-amber-950/60 via-black to-amber-950/60">
                    <div
                      className="h-full transition-all duration-300"
                      style={{
                        width: `${progressPct}%`,
                        backgroundColor: 'rgba(var(--accent-rgb), 0.35)',
                      }}
                    />
                  </div>
                  <div
                    className={`flex h-14 w-14 items-center justify-center rounded-full border-2 border-white/55 bg-white/10 ${
                      isPlaying ? 'animate-reel' : 'animate-reel-paused'
                    }`}
                  >
                    <div
                      className="h-5 w-5 rounded-full border-2 border-dashed border-white/80"
                      style={{ backgroundColor: 'rgba(var(--accent-rgb), 0.4)' }}
                    />
                  </div>
                </div>
              </div>
            )}

            {playerStyle === 'glass-card' && (
              <div className="liquid-glass-strong w-full max-w-[290px] rounded-[34px] p-4 text-center">
                <Artwork
                  src={song.thumbnail}
                  fallbackSrc={song.fallbackCover}
                  alt={song.title}
                  className="aspect-square w-full rounded-[24px] border border-white/20 shadow-2xl"
                />
              </div>
            )}
            </div>

            {playerStyle !== 'full-cover' && (
              <AudioVisualizer style={visualizerStyle} isPlaying={isPlaying} />
            )}
          </div>

          {/* Track info + quick tools + controls */}
          <div className="space-y-3.5">
            {playerStyle === 'full-cover' && (
              <div className="flex justify-center pb-1">
                <AudioVisualizer style={visualizerStyle} isPlaying={isPlaying} />
              </div>
            )}

            <div className="flex items-center justify-between gap-3 overflow-hidden">
              <div key={`meta-${song.id}`} className={`min-w-0 flex-1 ${songAnimClass}`}>
                <h2 className="font-display truncate text-[22px] font-bold leading-tight text-white">
                  {song.title}
                </h2>
                <p className="mt-0.5 truncate text-sm text-white/75">{song.artist}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {song.isLocal && !song.isDownloaded ? (
                  <button
                    type="button"
                    onClick={handleDownloadLocal}
                    aria-label="Download MP3 to phone"
                    title="Save MP3"
                    className="liquid-glass-button flex h-10 w-10 items-center justify-center rounded-full text-white"
                  >
                    <Download className="h-[18px] w-[18px]" />
                  </button>
                ) : onDownloadSong ? (
                  <DownloadButton
                    song={song}
                    state={downloadState ?? { status: isOfflineSong ? 'downloaded' : 'idle', progress: 0 }}
                    onDownload={onDownloadSong}
                    size="md"
                    variant="glass"
                  />
                ) : null}
                <button
                  type="button"
                  onClick={onOpenPlaylistPicker}
                  aria-label="Add to playlist"
                  className="liquid-glass-button flex h-10 w-10 items-center justify-center rounded-full text-white"
                >
                  <Plus className="h-[18px] w-[18px]" />
                </button>
                <button
                  type="button"
                  onClick={onToggleLike}
                  aria-label={isLiked ? 'Unlike song' : 'Like song'}
                  className="liquid-glass-button flex h-10 w-10 items-center justify-center rounded-full"
                >
                  <Heart
                    className="h-[18px] w-[18px] transition-colors"
                    style={{
                      color: isLiked ? 'var(--accent-color)' : '#ffffff',
                      fill: isLiked ? 'var(--accent-color)' : 'none',
                    }}
                  />
                </button>
              </div>
            </div>

            {/* Quick feature bar: Lyrics, Sleep Timer, Equalizer, Player Style */}
            <div className="grid grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => setShowLyrics(true)}
                className="liquid-glass-subtle flex h-10 items-center justify-center gap-1 rounded-2xl px-1 text-[11px] font-semibold text-white transition-transform active:scale-95"
              >
                <Mic2 className="h-3.5 w-3.5 shrink-0" />
                <span>Lyrics</span>
              </button>

              <button
                type="button"
                onClick={() => setShowSleepSheet(true)}
                className="liquid-glass-subtle flex h-10 items-center justify-center gap-1 rounded-2xl px-1 text-[11px] font-semibold transition-transform active:scale-95"
                style={{
                  color: sleepBadge ? 'var(--accent-color)' : '#ffffff',
                  borderColor: sleepBadge ? 'rgba(var(--accent-rgb), 0.5)' : undefined,
                }}
              >
                <Timer className="h-3.5 w-3.5 shrink-0" />
                <span className="tabular-nums">{sleepBadge ?? 'Timer'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenEqualizer();
                }}
                className="liquid-glass-subtle flex h-10 items-center justify-center gap-1 rounded-2xl px-1 text-[11px] font-semibold text-white transition-transform active:scale-95"
              >
                <Sliders className="h-3.5 w-3.5 shrink-0" />
                <span>EQ</span>
              </button>

              <button
                type="button"
                onClick={cyclePlayerStyle}
                aria-label={`Switch player style (current: ${shortStyleLabel})`}
                className="liquid-glass-subtle flex h-10 items-center justify-center gap-1 rounded-2xl px-1 text-[11px] font-semibold text-white transition-transform active:scale-95"
              >
                <Disc3 className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{shortStyleLabel}</span>
              </button>
            </div>

            {/* Interactive customizable seek bar */}
            <div className="space-y-1.5">
              {progressBarStyle === 'thick-glass' && (
                <div className="relative flex h-6 items-center">
                  <div className="h-3.5 w-full overflow-hidden rounded-full border border-white/25 bg-white/12 backdrop-blur-md">
                    <div
                      className="h-full rounded-full transition-all duration-150"
                      style={{
                        width: `${progressPct}%`,
                        background: 'var(--accent-gradient)',
                        boxShadow: '0 0 12px rgba(var(--accent-rgb), 0.55)',
                      }}
                    />
                  </div>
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
              )}

              {progressBarStyle === 'waveform' && (
                <div className="relative flex h-8 items-center justify-between gap-[3px]">
                  {WAVEFORM_HEIGHTS.map((h, i) => {
                    const barPct = ((i + 0.5) / WAVEFORM_HEIGHTS.length) * 100;
                    const active = barPct <= progressPct;
                    return (
                      <span
                        key={i}
                        className="flex-1 rounded-full transition-colors duration-150"
                        style={{
                          height: `${h}%`,
                          background: active ? 'var(--accent-gradient)' : 'rgba(255,255,255,0.24)',
                        }}
                      />
                    );
                  })}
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
              )}

              {progressBarStyle === 'dots' && (
                <div className="relative flex h-6 items-center justify-between px-0.5">
                  {Array.from({ length: 20 }).map((_, i) => {
                    const dotPct = ((i + 0.5) / 20) * 100;
                    const active = dotPct <= progressPct;
                    return (
                      <span
                        key={i}
                        className="h-2.5 w-2.5 rounded-full transition-transform duration-150"
                        style={{
                          background: active ? 'var(--accent-gradient)' : 'rgba(255,255,255,0.24)',
                          transform: active ? 'scale(1.1)' : 'scale(0.85)',
                          boxShadow: active ? '0 0 8px rgba(var(--accent-rgb), 0.5)' : 'none',
                        }}
                      />
                    );
                  })}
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
              )}

              {progressBarStyle === 'thin' && (
                <input
                  type="range"
                  min={0}
                  max={safeDuration}
                  step={0.5}
                  value={Math.min(currentTime, safeDuration)}
                  onChange={(e) => onSeek(Number(e.target.value))}
                  aria-label="Seek song position"
                  className="glass-slider eg-slider-touch w-full"
                  style={{
                    background: `linear-gradient(to right, var(--grad-c1, var(--accent-color)) 0%, var(--grad-c2, var(--accent-color)) ${progressPct}%, rgba(255,255,255,0.22) ${progressPct}%)`,
                    height: '6px',
                    borderRadius: '9999px',
                  }}
                />
              )}

              <div className="flex items-center justify-between text-xs font-medium text-white/65 tabular-nums">
                <span>{formatTime(currentTime)}</span>
                <span>{formatTime(safeDuration)}</span>
              </div>
            </div>

            {/* Main transport controls */}
            <div className="flex items-center justify-between px-1">
              <button
                type="button"
                onClick={onToggleShuffle}
                aria-label="Toggle shuffle"
                className="flex h-11 w-11 items-center justify-center rounded-full transition-transform active:scale-90"
                style={{
                  color: shuffle ? 'var(--accent-color)' : 'rgba(255,255,255,0.68)',
                }}
              >
                <Shuffle className="h-[21px] w-[21px]" />
              </button>

              <button
                type="button"
                onClick={onPrev}
                aria-label="Previous song"
                className="flex h-12 w-12 items-center justify-center rounded-full text-white transition-transform active:scale-90"
              >
                <SkipBack className="h-7 w-7 fill-current" />
              </button>

              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className={`flex items-center justify-center transition-transform active:scale-95 ${playShapeClass} ${
                  playButtonShape === 'glass-bubble' ? 'text-white backdrop-blur-xl' : 'accent-button'
                }`}
                style={
                  playButtonShape === 'glass-bubble'
                    ? {
                        width: resolvedPlaySize,
                        height: resolvedPlaySize,
                        background: 'rgba(var(--accent-rgb), 0.24)',
                        border: '1.5px solid rgba(var(--accent-rgb), 0.85)',
                        boxShadow:
                          '0 0 26px -4px rgba(var(--accent-rgb), 0.72), inset 0 1px 0 rgba(255,255,255,0.55)',
                      }
                    : {
                        width: resolvedPlaySize,
                        height: resolvedPlaySize,
                      }
                }
              >
                {isPlaying ? (
                  <Pause className="h-7 w-7 fill-current" />
                ) : (
                  <Play className="ml-1 h-7 w-7 fill-current" />
                )}
              </button>

              <button
                type="button"
                onClick={onNext}
                aria-label="Next song"
                className="flex h-12 w-12 items-center justify-center rounded-full text-white transition-transform active:scale-90"
              >
                <SkipForward className="h-7 w-7 fill-current" />
              </button>

              <button
                type="button"
                onClick={onCycleRepeat}
                aria-label={`Repeat mode: ${repeat}`}
                className="flex h-11 w-11 items-center justify-center rounded-full transition-transform active:scale-90"
                style={{
                  color: repeat !== 'off' ? 'var(--accent-color)' : 'rgba(255,255,255,0.68)',
                }}
              >
                {repeat === 'one' ? (
                  <Repeat1 className="h-[21px] w-[21px]" />
                ) : (
                  <Repeat className="h-[21px] w-[21px]" />
                )}
              </button>
            </div>

            {/* Volume slider and mute/unmute control */}
            <div className="liquid-glass-subtle flex items-center gap-3 rounded-full px-3 py-1">
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={isMuted || volume === 0 ? 'Unmute audio' : 'Mute audio'}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-transform active:scale-90"
                style={{
                  color: isMuted || volume === 0 ? 'rgba(255,255,255,0.5)' : 'var(--accent-color)',
                }}
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="h-[18px] w-[18px]" />
                ) : volume < 50 ? (
                  <Volume1 className="h-[18px] w-[18px]" />
                ) : (
                  <Volume2 className="h-[18px] w-[18px]" />
                )}
              </button>

              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={isMuted ? 0 : volume}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                aria-label="Volume"
                className="glass-slider eg-slider-touch min-w-0 flex-1"
                style={{
                  background: `linear-gradient(to right, var(--accent-color) ${isMuted ? 0 : volume}%, rgba(255,255,255,0.22) ${isMuted ? 0 : volume}%)`,
                  height: '5px',
                  borderRadius: '9999px',
                }}
              />

              <span className="w-8 shrink-0 text-right text-[11px] font-medium text-white/70 tabular-nums">
                {isMuted ? '0%' : `${volume}%`}
              </span>
            </div>
          </div>
        </div>

        {/* Local MP3 Download feedback toast */}
        {downloadToast && (
          <div className="pointer-events-none absolute top-[max(68px,calc(env(safe-area-inset-top)+56px))] right-5 left-5 z-30 flex justify-center">
            <div className="pointer-events-auto liquid-glass-strong flex items-center gap-2.5 rounded-full border border-white/25 px-4 py-2 text-xs font-semibold text-white shadow-xl">
              <span>{downloadToast.message}</span>
              {downloadToast.canShare && song.isLocal && (
                <button
                  type="button"
                  onClick={handleShareLocal}
                  className="accent-button flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold"
                >
                  <Share2 className="h-3 w-3" />
                  <span>Share</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Synced Lyrics Overlay with Part 2 customization */}
        {showLyrics && (
          <LyricsView
            song={song}
            currentTime={currentTime}
            fontSize={lyricsFontSize}
            lyricsColor={lyricsColor}
            highlightColor={lyricsHighlightColor}
            highlightStyle={lyricsHighlightStyle}
            align={lyricsAlign}
            onSeek={onSeek}
            onClose={() => setShowLyrics(false)}
          />
        )}

        {/* Sleep Timer Bottom Sheet */}
        {showSleepSheet && (
          <div
            className="absolute inset-0 z-20 flex items-end bg-black/55 backdrop-blur-sm"
            onClick={() => setShowSleepSheet(false)}
          >
            <div
              className="animate-sheet-up liquid-glass-strong w-full rounded-t-[34px] px-5 pt-3 pb-[max(24px,env(safe-area-inset-bottom))]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/30" />
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="font-display text-base font-bold text-white">Sleep Timer</h3>
                  <p className="text-xs text-white/60 tabular-nums">
                    {sleepTimer === 'off'
                      ? 'Audio will play until you pause'
                      : sleepTimer === 'end'
                        ? 'Pauses smoothly when this song finishes'
                        : sleepRemainingSec !== null
                          ? `Pausing in ${formatTime(sleepRemainingSec)}`
                          : 'Timer active'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSleepSheet(false)}
                  aria-label="Close sleep timer"
                  className="liquid-glass-button flex h-9 w-9 items-center justify-center rounded-full text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {SLEEP_OPTIONS.map((opt) => {
                  const active = sleepTimer === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        onSelectSleepTimer(opt.id);
                        setShowSleepSheet(false);
                      }}
                      className="flex h-12 items-center justify-center rounded-2xl border text-sm font-semibold transition-all active:scale-95"
                      style={{
                        background: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.08)',
                        color: active ? '#061016' : '#ffffff',
                        borderColor: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.16)',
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

        {/* Up Next Queue Bottom Sheet */}
        {showQueue && (
          <div
            className="absolute inset-0 z-20 flex items-end bg-black/55 backdrop-blur-sm"
            onClick={() => setShowQueue(false)}
          >
            <div
              className="animate-sheet-up liquid-glass-strong flex max-h-[72%] w-full flex-col rounded-t-[34px] px-5 pt-3 pb-[max(24px,env(safe-area-inset-bottom))]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/30" />
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h3 className="font-display text-base font-bold text-white">Up Next</h3>
                  <p className="text-xs text-white/60 tabular-nums">
                    {queue.length} {queue.length === 1 ? 'song' : 'songs'} in queue
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowQueue(false)}
                  aria-label="Close queue"
                  className="liquid-glass-button flex h-9 w-9 items-center justify-center rounded-full text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="eg-scrollable no-scrollbar space-y-2">
                {queue.map((item) => {
                  const active = item.id === song.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectFromQueue(item);
                        setShowQueue(false);
                      }}
                      className="flex w-full items-center gap-3 rounded-2xl p-2 text-left transition-colors"
                      style={{
                        background: active
                          ? 'rgba(var(--accent-rgb), 0.18)'
                          : 'rgba(255,255,255,0.06)',
                      }}
                    >
                      <Artwork
                        src={item.thumbnail}
                        fallbackSrc={item.fallbackCover}
                        alt={item.title}
                        className="h-11 w-11 shrink-0 rounded-xl"
                      />
                      <div className="min-w-0 flex-1">
                        <p
                          className="truncate text-sm font-semibold"
                          style={{ color: active ? 'var(--accent-color)' : '#ffffff' }}
                        >
                          {item.title}
                        </p>
                        <p className="truncate text-xs text-white/65">{item.artist}</p>
                      </div>
                      <span className="shrink-0 text-xs text-white/55 tabular-nums">
                        {formatTime(item.duration)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
