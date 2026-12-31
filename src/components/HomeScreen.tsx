import { CheckCircle2, Download, Heart, Loader2, Palette, Pause, Play, Plus, Shuffle, Trash2, WifiOff } from 'lucide-react';
import { useRef, useState } from 'react';
import { DEFAULT_HOME_SECTIONS } from '../config';
import { CATALOG_SECTIONS, formatTime } from '../data/catalog';
import { MOOD_PLAYLISTS } from '../data/moods';
import { FONT_STYLES, getSeasonalTheme } from '../data/themes';
import type {
  CatalogSection,
  FontStyleId,
  GreetingStyle,
  HomeCardStyle,
  HomeSectionConfig,
  LogoAnimation,
  LogoStyle,
  MoodPlaylist,
  ProfileFrame,
  SeasonalThemeId,
  SectionKey,
  Song,
} from '../types';
import { buildGreeting } from '../utils/greeting';
import { Artwork } from './Artwork';
import { getListeningLevel } from './CustomizeStudio';
import { DownloadButton, type DownloadState } from './DownloadButton';
import { GlassLogo } from './GlassLogo';
import { CyberpunkHudHome } from './CyberpunkHudHome';
import { AmoledPureHome } from './AmoledPureHome';

interface HomeScreenProps {
  sections?: CatalogSection[];
  isLoadingSections?: boolean;
  homeNotice?: string | null;
  currentSong: Song | null;
  isPlaying: boolean;
  likedSongIds: string[];
  recentSongs: Song[];
  userName?: string;
  profilePhoto?: string | null;
  greetingStyle?: GreetingStyle;
  transitionClass?: string;
  // Part 2 customization props
  homeSections?: HomeSectionConfig[];
  homeCardStyle?: HomeCardStyle;
  homeCardScale?: number;
  appDisplayName?: string;
  logoStyle?: LogoStyle;
  logoSize?: number;
  logoAnimation?: LogoAnimation;
  logoGlowColor?: string;
  profileFrame?: ProfileFrame;
  profileBanner?: string | null;
  userNameFont?: FontStyleId;
  userNameColor?: string;
  seasonalTheme?: SeasonalThemeId;
  totalSongsPlayed?: number;
  activeAppIconUrl?: string;
  downloadedSongs?: Song[];
  downloadsStorageText?: string;
  getDownloadState?: (songId: string) => DownloadState;
  onDownloadSong?: (song: Song) => void;
  onDeleteDownload?: (songId: string) => void;
  onShufflePlay?: (songs: Song[]) => void;
  onPlaySong: (song: Song, queue: Song[]) => void;
  onToggleLike: (song: Song) => void;
  onOpenPlaylistPicker: (song: Song) => void;
  onOpenSearchCategory: (query: string) => void;
  onOpenMood: (mood: MoodPlaylist) => void;
  onOpenCustomize: () => void;
  onOpenSupport: () => void;
  isHudTheme?: boolean;
  isAmoledTheme?: boolean;
}

const SECTION_QUICK_QUERY: Record<SectionKey, string> = {
  new_releases: 'New Releases',
  trending: 'Trending in India',
  bollywood: 'Latest Hindi',
  haryanvi: 'Latest Haryanvi song',
  punjabi: 'New Punjabi song',
  english: 'English hits',
  phonk: 'Phonk',
};

export function HomeScreen({
  sections = CATALOG_SECTIONS,
  isLoadingSections = false,
  homeNotice = null,
  currentSong,
  isPlaying,
  likedSongIds,
  recentSongs,
  userName = '',
  profilePhoto = null,
  greetingStyle = 'classic',
  transitionClass = 'animate-fade-in',
  homeSections = DEFAULT_HOME_SECTIONS,
  homeCardStyle = 'big-cards',
  homeCardScale = 1,
  appDisplayName = 'EchoGlass',
  logoStyle = 'neon-icon',
  logoSize = 40,
  logoAnimation = 'pulse',
  logoGlowColor,
  profileFrame = 'neon-ring',
  profileBanner = null,
  userNameFont = 'modern',
  userNameColor,
  seasonalTheme = 'none',
  totalSongsPlayed = 0,
  activeAppIconUrl,
  downloadedSongs = [],
  downloadsStorageText = '0 songs, 0 MB',
  getDownloadState,
  onDownloadSong,
  onDeleteDownload,
  onShufflePlay,
  onPlaySong,
  onToggleLike,
  onOpenPlaylistPicker,
  onOpenSearchCategory,
  onOpenMood,
  onOpenCustomize,
  onOpenSupport,
  isHudTheme = false,
  isAmoledTheme = false,
}: HomeScreenProps) {
  const [confirmDeleteSong, setConfirmDeleteSong] = useState<Song | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const startLongPress = (song: Song) => {
    clearLongPress();
    longPressTriggeredRef.current = false;
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTriggeredRef.current = true;
      setConfirmDeleteSong(song);
    }, 550);
  };

  const resolveDlState = (songId: string): DownloadState =>
    getDownloadState ? getDownloadState(songId) : { status: 'idle', progress: 0 };

  const trending = sections[0] ?? CATALOG_SECTIONS[0];
  const featured = trending.songs[1] ?? trending.songs[0] ?? CATALOG_SECTIONS[0].songs[0];
  const isFeaturedActive = currentSong?.id === featured.id;
  const isFeaturedLiked = likedSongIds.includes(featured.id);

  // Deduplicated Top 50 combined from all loaded sections
  const top50Songs = (() => {
    const seen = new Set<string>();
    const combined: Song[] = [];
    for (const sec of sections) {
      for (const s of sec.songs) {
        if (!seen.has(s.id)) {
          seen.add(s.id);
          combined.push(s);
        }
      }
    }
    return combined.slice(0, 50);
  })();

  const jumpBackInSongs =
    recentSongs.length > 0 ? recentSongs.slice(0, 6) : trending.songs.slice(0, 6);

  const activeSeasonal = getSeasonalTheme(seasonalTheme);
  const cleanUser = userName.trim();
  const greeting = activeSeasonal
    ? cleanUser
      ? `${activeSeasonal.greeting}, ${cleanUser}`
      : activeSeasonal.greeting
    : buildGreeting(greetingStyle, userName);

  const level = getListeningLevel(totalSongsPlayed);
  const nameFontDef = FONT_STYLES.find((f) => f.id === userNameFont) ?? FONT_STYLES[1];
  const resolvedScale = Math.max(0.82, Math.min(1.2, homeCardScale));
  const resolvedLogoSize = Math.max(32, Math.min(54, logoSize));

  const frameClass =
    profileFrame === 'gold-ring'
      ? 'ring-2 ring-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.55)]'
      : profileFrame === 'neon-ring'
        ? 'ring-2 ring-[var(--accent-color)] shadow-[0_0_16px_rgba(var(--accent-rgb),0.6)]'
        : profileFrame === 'glass-ring'
          ? 'ring-2 ring-white/55 shadow-[0_4px_14px_rgba(0,0,0,0.45)]'
          : '';

  const renderSongCollection = (songs: Song[], queue: Song[], showRank = false) => {
    if (homeCardStyle === 'list-view') {
      const thumbSize = Math.round(48 * resolvedScale);
      return (
        <div className="space-y-2">
          {songs.map((song, idx) => {
            const isActive = currentSong?.id === song.id;
            const liked = likedSongIds.includes(song.id);
            return (
              <div
                key={`${song.id}-${idx}`}
                className="liquid-glass flex items-center gap-3 rounded-[22px] p-2 pr-2.5 transition-transform active:scale-[0.99]"
              >
                <button
                  type="button"
                  onClick={() => onPlaySong(song, queue)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-none"
                >
                  {showRank && (
                    <span
                      className="w-5 shrink-0 text-center text-xs font-bold tabular-nums"
                      style={{ color: isActive ? 'var(--accent-color)' : 'var(--text-muted)' }}
                    >
                      {idx + 1}
                    </span>
                  )}
                  <div
                    className="relative shrink-0 overflow-hidden rounded-[14px]"
                    style={{ width: thumbSize, height: thumbSize }}
                  >
                    <Artwork
                      src={song.thumbnail}
                      fallbackSrc={song.fallbackCover}
                      alt={song.title}
                      className="h-full w-full"
                    />
                    {isActive && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                        {isPlaying ? (
                          <Pause className="h-4 w-4 fill-current text-white" />
                        ) : (
                          <Play className="ml-0.5 h-4 w-4 fill-current text-white" />
                        )}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p
                      className="truncate text-[13.5px] font-semibold leading-snug"
                      style={{ color: isActive ? 'var(--accent-color)' : 'var(--text-primary)' }}
                    >
                      {song.title}
                    </p>
                    <p className="glass-text-muted mt-0.5 truncate text-xs">{song.artist}</p>
                  </div>
                </button>
                {onDownloadSong && !song.isLocal && (
                  <DownloadButton
                    song={song}
                    state={resolveDlState(song.id)}
                    onDownload={onDownloadSong}
                    size="sm"
                  />
                )}
                <button
                  type="button"
                  onClick={() => onToggleLike(song)}
                  aria-label={liked ? 'Unlike song' : 'Like song'}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                >
                  <Heart
                    className="h-4 w-4"
                    style={{
                      color: liked ? 'var(--accent-color)' : 'var(--text-muted)',
                      fill: liked ? 'var(--accent-color)' : 'none',
                    }}
                  />
                </button>
                <span className="glass-text-muted shrink-0 text-[11px] tabular-nums">
                  {formatTime(song.duration)}
                </span>
              </div>
            );
          })}
        </div>
      );
    }

    if (homeCardStyle === 'grid-view') {
      return (
        <div className="grid grid-cols-2 gap-3">
          {songs.map((song, idx) => {
            const isActive = currentSong?.id === song.id;
            return (
              <div
                key={`${song.id}-${idx}`}
                className="liquid-glass group flex flex-col rounded-[24px] p-2.5 transition-transform duration-200 active:scale-[0.97]"
              >
                <button
                  type="button"
                  onClick={() => onPlaySong(song, queue)}
                  className="text-left focus-visible:outline-none"
                >
                  <div className="relative aspect-square w-full overflow-hidden rounded-[18px]">
                    <Artwork
                      src={song.thumbnail}
                      fallbackSrc={song.fallbackCover}
                      alt={song.title}
                      className="h-full w-full"
                      imgClassName="transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
                    {showRank && (
                      <span className="absolute top-2 left-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-bold text-white tabular-nums backdrop-blur-md">
                        #{idx + 1}
                      </span>
                    )}
                    <span
                      className="absolute right-2 bottom-2 flex h-8 w-8 items-center justify-center rounded-full shadow-lg backdrop-blur-md"
                      style={{
                        backgroundColor: isActive ? 'var(--accent-color)' : 'rgba(15, 23, 42, 0.58)',
                        color: isActive ? '#061016' : '#ffffff',
                        border: '1px solid rgba(255,255,255,0.28)',
                      }}
                    >
                      {isActive && isPlaying ? (
                        <Pause className="h-3.5 w-3.5 fill-current" />
                      ) : (
                        <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                      )}
                    </span>
                  </div>
                  <div className="mt-2 px-0.5">
                    <div className="flex items-center justify-between gap-1">
                      <div className="min-w-0 flex-1">
                        <p
                          className="truncate font-semibold leading-snug"
                          style={{
                            fontSize: `${Math.round(12.5 * Math.min(1.08, resolvedScale))}px`,
                            color: isActive ? 'var(--accent-color)' : 'var(--text-primary)',
                          }}
                        >
                          {song.title}
                        </p>
                        <p className="glass-text-secondary mt-0.5 truncate text-[11px]">
                          {song.artist}
                        </p>
                      </div>
                      {onDownloadSong && !song.isLocal && (
                        <DownloadButton
                          song={song}
                          state={resolveDlState(song.id)}
                          onDownload={onDownloadSong}
                          size="sm"
                        />
                      )}
                    </div>
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      );
    }

    // big-cards or small-cards horizontal carousel
    const isSmall = homeCardStyle === 'small-cards';
    const baseWidth = isSmall ? 116 : 152;
    const cardWidth = Math.round(baseWidth * resolvedScale);

    return (
      <div className="no-scrollbar -mx-4 flex gap-3.5 overflow-x-auto px-4 pb-1">
        {songs.map((song, idx) => {
          const isActive = currentSong?.id === song.id;
          return (
            <div
              key={`${song.id}-${idx}`}
              style={{ width: cardWidth }}
              className={`liquid-glass group flex shrink-0 flex-col transition-transform duration-200 active:scale-[0.97] ${
                isSmall ? 'rounded-[22px] p-2' : 'rounded-[26px] p-2.5'
              }`}
            >
              <button
                type="button"
                onClick={() => onPlaySong(song, queue)}
                className="text-left focus-visible:outline-none"
              >
                <div
                  className={`relative aspect-square w-full overflow-hidden ${
                    isSmall ? 'rounded-[16px]' : 'rounded-[20px]'
                  }`}
                >
                  <Artwork
                    src={song.thumbnail}
                    fallbackSrc={song.fallbackCover}
                    alt={song.title}
                    className="h-full w-full"
                    imgClassName="transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
                  {showRank && (
                    <span className="absolute top-2 left-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-bold text-white tabular-nums backdrop-blur-md">
                      #{idx + 1}
                    </span>
                  )}
                  <span
                    className={`absolute right-2 bottom-2 flex items-center justify-center rounded-full shadow-lg backdrop-blur-md transition-transform duration-200 group-hover:scale-105 ${
                      isSmall ? 'h-7 w-7' : 'h-9 w-9'
                    }`}
                    style={{
                      backgroundColor: isActive ? 'var(--accent-color)' : 'rgba(15, 23, 42, 0.58)',
                      color: isActive ? '#061016' : '#ffffff',
                      border: '1px solid rgba(255,255,255,0.28)',
                    }}
                  >
                    {isActive && isPlaying ? (
                      <Pause className={isSmall ? 'h-3 w-3 fill-current' : 'h-4 w-4 fill-current'} />
                    ) : (
                      <Play
                        className={
                          isSmall ? 'ml-0.5 h-3 w-3 fill-current' : 'ml-0.5 h-4 w-4 fill-current'
                        }
                      />
                    )}
                  </span>
                </div>

                <div className={`flex items-center justify-between gap-1 ${isSmall ? 'mt-2 px-0.5 pb-0.5' : 'mt-2.5 px-1 pb-0.5'}`}>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`truncate font-semibold leading-snug ${
                        isSmall ? 'text-xs' : 'text-[13.5px]'
                      }`}
                      style={{
                        color: isActive ? 'var(--accent-color)' : 'var(--text-primary)',
                      }}
                    >
                      {song.title}
                    </p>
                    <p
                      className={`glass-text-secondary mt-0.5 truncate ${
                        isSmall ? 'text-[11px]' : 'text-xs'
                      }`}
                    >
                      {song.artist}
                    </p>
                  </div>
                  {onDownloadSong && !song.isLocal && (
                    <DownloadButton
                      song={song}
                      state={resolveDlState(song.id)}
                      onDownload={onDownloadSong}
                      size="sm"
                    />
                  )}
                </div>
              </button>
            </div>
          );
        })}
      </div>
    );
  };

  const orderedSections = (homeSections.length > 0 ? homeSections : DEFAULT_HOME_SECTIONS).filter(
    (s) => s.visible
  );

  if (isAmoledTheme) {
    return (
      <AmoledPureHome
        sections={sections}
        downloadedSongs={downloadedSongs}
        downloadsStorageText={downloadsStorageText}
        currentSong={currentSong}
        isPlaying={isPlaying}
        appDisplayName={appDisplayName}
        activeAppIconUrl={activeAppIconUrl}
        getDownloadState={resolveDlState}
        onDownloadSong={onDownloadSong ?? (() => undefined)}
        onPlaySong={onPlaySong}
        onOpenCustomize={onOpenCustomize}
        onOpenSupport={onOpenSupport}
        onOpenSearchCategory={onOpenSearchCategory}
      />
    );
  }

  if (isHudTheme) {
    return (
      <CyberpunkHudHome
        sections={sections}
        downloadedSongs={downloadedSongs}
        downloadsStorageText={downloadsStorageText}
        currentSong={currentSong}
        isPlaying={isPlaying}
        appDisplayName={appDisplayName}
        activeAppIconUrl={activeAppIconUrl}
        getDownloadState={resolveDlState}
        onDownloadSong={onDownloadSong ?? (() => undefined)}
        onPlaySong={onPlaySong}
        onOpenCustomize={onOpenCustomize}
        onOpenSupport={onOpenSupport}
        onOpenSearchCategory={onOpenSearchCategory}
      />
    );
  }

  return (
    <div className={`${transitionClass} space-y-7 pb-4`}>
      {/* Compact brand & profile header (with optional profile banner) */}
      <header
        className={`relative overflow-hidden pt-2 ${
          profileBanner ? 'liquid-glass rounded-[26px] p-3.5' : ''
        }`}
      >
        {profileBanner && (
          <>
            <img
              src={profileBanner}
              alt=""
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-60"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/75 via-black/45 to-black/65" />
          </>
        )}

        <div className="relative z-10 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-3">
            {profilePhoto ? (
              <img
                src={profilePhoto}
                alt="Profile"
                className={`shrink-0 rounded-full object-cover ${frameClass}`}
                style={{ width: resolvedLogoSize, height: resolvedLogoSize }}
              />
            ) : (
              <GlassLogo
                size={resolvedLogoSize}
                isPlaying={isPlaying}
                logoStyle={logoStyle}
                logoAnimation={logoAnimation}
                glowColor={logoGlowColor}
                iconUrl={activeAppIconUrl}
              />
            )}
            <div className="min-w-0">
              <h1 className="font-display glass-text-primary truncate text-[21px] font-bold leading-tight tracking-tight">
                {appDisplayName || 'EchoGlass'}
              </h1>
              <p
                className="truncate text-xs"
                style={{
                  fontFamily: nameFontDef.displayFont,
                  color: userNameColor || 'var(--text-muted)',
                }}
              >
                {greeting}
                {cleanUser || totalSongsPlayed > 0 ? (
                  <span className="glass-text-muted ml-1.5 text-[10.5px] opacity-85">
                    · {level.label}
                  </span>
                ) : null}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {isLoadingSections && (
              <Loader2
                className="h-4 w-4 animate-spin"
                style={{ color: 'var(--accent-color)' }}
                aria-label="Refreshing Home songs"
              />
            )}
            <button
              type="button"
              onClick={onOpenSupport}
              aria-label="Support the Developer"
              title="Support the Developer"
              className="liquid-glass-button flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
            >
              <Heart className="h-4 w-4" style={{ color: 'var(--accent-color)' }} />
            </button>
            <button
              type="button"
              onClick={onOpenCustomize}
              className="liquid-glass-button glass-text-primary flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold"
            >
              <Palette className="h-3.5 w-3.5" style={{ color: 'var(--accent-color)' }} />
              <span>Customize</span>
            </button>
          </div>
        </div>
      </header>

      {homeNotice && (
        <div
          role="status"
          className="liquid-glass-subtle glass-text-secondary -mt-3 inline-flex max-w-full items-center rounded-2xl px-3 py-1.5 text-[11px] font-medium leading-snug break-words"
        >
          {homeNotice}
        </div>
      )}

      {/* Jump Back In quick picks */}
      <section aria-label="Jump Back In" className="space-y-3">
        <div className="px-0.5">
          <h2 className="font-display glass-text-primary text-[19px] font-bold tracking-tight">
            Jump Back In
          </h2>
          <p className="glass-text-muted text-xs">
            {recentSongs.length > 0
              ? 'Pick up right where you left off'
              : 'Quick tracks to start listening'}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {jumpBackInSongs.map((song) => {
            const isActive = currentSong?.id === song.id;
            return (
              <button
                key={`jump-${song.id}`}
                type="button"
                onClick={() => onPlaySong(song, jumpBackInSongs)}
                className="liquid-glass flex items-center gap-2.5 overflow-hidden rounded-[20px] p-1.5 pr-3 text-left transition-transform active:scale-[0.97]"
              >
                <Artwork
                  src={song.thumbnail}
                  fallbackSrc={song.fallbackCover}
                  alt={song.title}
                  className="h-12 w-12 shrink-0 rounded-[14px]"
                />
                <div className="min-w-0 flex-1">
                  <p
                    className="truncate text-xs font-semibold leading-tight"
                    style={{ color: isActive ? 'var(--accent-color)' : 'var(--text-primary)' }}
                  >
                    {song.title}
                  </p>
                  <p className="glass-text-muted mt-0.5 truncate text-[11px]">{song.artist}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Featured spotlight card */}
      <section aria-label="Featured song">
        <div className="liquid-glass relative overflow-hidden rounded-[30px] p-4">
          <button
            type="button"
            onClick={() => onPlaySong(featured, trending.songs)}
            className="group flex w-full items-center gap-4 text-left focus-visible:outline-none"
          >
            <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-[22px] shadow-xl">
              <Artwork
                src={featured.thumbnail}
                fallbackSrc={featured.fallbackCover}
                alt={featured.title}
                className="h-full w-full"
                imgClassName="transition-transform duration-500 group-hover:scale-105"
              />
            </div>

            <div className="min-w-0 flex-1">
              <p className="mb-1 text-xs font-medium" style={{ color: 'var(--accent-color)' }}>
                Featured today
              </p>
              <h2 className="font-display glass-text-primary truncate text-xl font-bold leading-tight">
                {featured.title}
              </h2>
              <p className="glass-text-secondary mt-0.5 truncate text-sm">{featured.artist}</p>
              <p className="glass-text-muted mt-1.5 text-xs tabular-nums">
                {featured.plays} plays <span aria-hidden="true">·</span>{' '}
                {formatTime(featured.duration)}
              </p>
            </div>
          </button>

          <div className="mt-4 flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onPlaySong(featured, trending.songs)}
              className="accent-button flex h-11 flex-1 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold"
            >
              {isFeaturedActive && isPlaying ? (
                <>
                  <Pause className="h-4 w-4 fill-current" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 fill-current" />
                  <span>Play now</span>
                </>
              )}
            </button>
            {onDownloadSong && !featured.isLocal && (
              <DownloadButton
                song={featured}
                state={resolveDlState(featured.id)}
                onDownload={onDownloadSong}
                size="md"
                variant="glass"
              />
            )}
            <button
              type="button"
              onClick={() => onToggleLike(featured)}
              aria-label={isFeaturedLiked ? 'Unlike song' : 'Like song'}
              className="liquid-glass-button flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
            >
              <Heart
                className="h-[19px] w-[19px] transition-colors"
                style={{
                  color: isFeaturedLiked ? 'var(--accent-color)' : 'var(--text-primary)',
                  fill: isFeaturedLiked ? 'var(--accent-color)' : 'none',
                }}
              />
            </button>
            <button
              type="button"
              onClick={() => onOpenPlaylistPicker(featured)}
              aria-label="Add to playlist"
              className="liquid-glass-button flex h-11 w-11 shrink-0 items-center justify-center rounded-full glass-text-primary"
            >
              <Plus className="h-[19px] w-[19px]" />
            </button>
          </div>
        </div>
      </section>

      {/* Customizable ordered Home sections */}
      {orderedSections.map((cfg) => {
        if (cfg.id === 'downloads') {
          return (
            <section key="downloads" aria-label="Downloads" className="space-y-3">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-2.5">
                  <div
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-emerald-400/35 bg-emerald-400/15"
                    style={{ color: '#34d399' }}
                  >
                    <Download className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="font-display glass-text-primary text-[19px] font-bold leading-tight tracking-tight">
                      Downloads
                    </h2>
                    <p className="glass-text-muted text-xs tabular-nums">{downloadsStorageText}</p>
                  </div>
                </div>
                {downloadedSongs.length > 0 && (
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onPlaySong(downloadedSongs[0], downloadedSongs)}
                      className="accent-button flex h-8 items-center gap-1 rounded-full px-3 text-xs font-semibold"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      <span>Play</span>
                    </button>
                    {onShufflePlay && (
                      <button
                        type="button"
                        onClick={() => onShufflePlay(downloadedSongs)}
                        aria-label="Shuffle downloaded songs"
                        className="liquid-glass-button glass-text-primary flex h-8 w-8 items-center justify-center rounded-full"
                      >
                        <Shuffle className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              {downloadedSongs.length === 0 ? (
                <div className="liquid-glass-subtle flex items-center gap-3 rounded-[24px] px-4 py-3.5">
                  <WifiOff className="glass-text-muted h-5 w-5 shrink-0" />
                  <p className="glass-text-secondary text-xs leading-relaxed">
                    Tap the download icon on any song to save it for offline playback.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {downloadedSongs.map((song) => {
                    const isActive = currentSong?.id === song.id;
                    return (
                      <div
                        key={`dl-${song.id}`}
                        onTouchStart={() => startLongPress(song)}
                        onTouchEnd={clearLongPress}
                        onTouchMove={clearLongPress}
                        onPointerDown={() => startLongPress(song)}
                        onPointerUp={clearLongPress}
                        onPointerLeave={clearLongPress}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setConfirmDeleteSong(song);
                        }}
                        className="liquid-glass flex select-none items-center gap-3 rounded-[22px] p-2 pr-3 transition-transform active:scale-[0.99]"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (longPressTriggeredRef.current) {
                              longPressTriggeredRef.current = false;
                              return;
                            }
                            onPlaySong(song, downloadedSongs);
                          }}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left"
                        >
                          <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-[14px]">
                            <Artwork
                              src={song.thumbnail}
                              fallbackSrc={song.fallbackCover}
                              alt={song.title}
                              className="h-full w-full"
                            />
                            {isActive && (
                              <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                                {isPlaying ? (
                                  <Pause className="h-4 w-4 fill-current text-white" />
                                ) : (
                                  <Play className="ml-0.5 h-4 w-4 fill-current text-white" />
                                )}
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p
                              className="truncate text-[13.5px] font-semibold leading-snug"
                              style={{ color: isActive ? 'var(--accent-color)' : 'var(--text-primary)' }}
                            >
                              {song.title}
                            </p>
                            <p className="glass-text-muted mt-0.5 truncate text-xs">
                              {song.artist} · {formatTime(song.duration)}
                            </p>
                          </div>
                        </button>
                        <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: '#34d399' }} />
                      </div>
                    );
                  })}
                  <p className="glass-text-muted px-1 text-[10.5px]">
                    Long press a downloaded song to delete it.
                  </p>
                </div>
              )}
            </section>
          );
        }

        if (cfg.id === 'recent') {
          if (recentSongs.length === 0) return null;
          return (
            <section key="recent" aria-label="Recently Played" className="space-y-3">
              <div className="flex items-end justify-between px-0.5">
                <div>
                  <h2 className="font-display glass-text-primary text-[19px] font-bold tracking-tight">
                    Recently Played
                  </h2>
                  <p className="glass-text-muted text-xs tabular-nums">
                    {recentSongs.length} saved in history
                  </p>
                </div>
              </div>
              {renderSongCollection(recentSongs.slice(0, 12), recentSongs)}
            </section>
          );
        }

        if (cfg.id === 'mood') {
          return (
            <section key="mood" aria-label="Mood playlists" className="space-y-3">
              <div className="px-0.5">
                <h2 className="font-display glass-text-primary text-[19px] font-bold tracking-tight">
                  Moods
                </h2>
                <p className="glass-text-muted text-xs">Curated mixes for how you feel right now</p>
              </div>

              <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
                {MOOD_PLAYLISTS.map((mood) => (
                  <button
                    key={mood.key}
                    type="button"
                    onClick={() => onOpenMood(mood)}
                    className="group relative flex h-24 w-[132px] shrink-0 flex-col justify-end overflow-hidden rounded-[24px] border border-white/20 p-3.5 text-left shadow-lg transition-transform active:scale-95"
                    style={{ background: mood.gradient }}
                  >
                    <img
                      src={mood.cover}
                      alt=""
                      className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-28 transition-transform duration-500 group-hover:scale-110"
                    />
                    <div className="relative z-10">
                      <p className="font-display text-base font-bold leading-tight text-white">
                        {mood.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-white/75 tabular-nums">
                        {mood.songIds.length} songs
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          );
        }

        if (cfg.id === 'top50') {
          if (top50Songs.length === 0) return null;
          return (
            <section key="top50" aria-label="Top 50" className="space-y-3">
              <div className="flex items-end justify-between gap-2 px-0.5">
                <div>
                  <h2 className="font-display glass-text-primary text-[19px] font-bold tracking-tight">
                    Top 50
                  </h2>
                  <p className="glass-text-muted text-xs">
                    Most popular hits across every vibe
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenSearchCategory('Top 50 songs')}
                  className="glass-text-secondary shrink-0 py-1 text-xs font-medium opacity-80 transition-opacity hover:opacity-100"
                >
                  See all
                </button>
              </div>
              {renderSongCollection(top50Songs, top50Songs, true)}
            </section>
          );
        }

        const matchedSection = sections.find((s) => s.key === cfg.id);
        if (!matchedSection) return null;

        return (
          <section key={matchedSection.key} aria-label={matchedSection.title} className="space-y-3">
            <div className="flex items-end justify-between gap-2 px-0.5">
              <div>
                <h2 className="font-display glass-text-primary text-[19px] font-bold tracking-tight">
                  {matchedSection.title}
                </h2>
                <p className="glass-text-muted text-xs">{matchedSection.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => onOpenSearchCategory(SECTION_QUICK_QUERY[matchedSection.key])}
                className="glass-text-secondary shrink-0 py-1 text-xs font-medium opacity-80 transition-opacity hover:opacity-100"
              >
                See all
              </button>
            </div>
            {renderSongCollection(matchedSection.songs, matchedSection.songs)}
          </section>
        );
      })}

      {/* Confirm delete downloaded song modal */}
      {confirmDeleteSong && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 px-6 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Delete downloaded song"
          onClick={() => setConfirmDeleteSong(null)}
        >
          <div
            className="liquid-glass-strong w-full max-w-[320px] space-y-4 rounded-[28px] p-5 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-300">
              <Trash2 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display glass-text-primary text-base font-bold">
                Delete Download?
              </h3>
              <p className="glass-text-secondary mt-1 text-xs leading-relaxed">
                Remove &ldquo;{confirmDeleteSong.title}&rdquo; from offline storage?
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteSong(null)}
                className="liquid-glass-button glass-text-primary h-11 rounded-full text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = confirmDeleteSong.id;
                  setConfirmDeleteSong(null);
                  onDeleteDownload?.(id);
                }}
                className="h-11 rounded-full bg-rose-500 text-xs font-bold text-white transition hover:bg-rose-400 active:scale-95"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
