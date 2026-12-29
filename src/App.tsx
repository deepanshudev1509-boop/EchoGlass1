/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import { CustomizeStudio } from './components/CustomizeStudio';
import { EqualizerView } from './components/EqualizerView';
import { FullPlayer } from './components/FullPlayer';
import { GlassLogo } from './components/GlassLogo';
import { HomeScreen } from './components/HomeScreen';
import { LibraryScreen } from './components/LibraryScreen';
import { LiveBackground } from './components/LiveBackground';
import { MiniPlayer } from './components/MiniPlayer';
import { MoodPlaylistScreen } from './components/MoodPlaylistScreen';
import { PlaylistPickerSheet } from './components/PlaylistPickerSheet';
import { SearchScreen } from './components/SearchScreen';
import { SettingsScreen } from './components/SettingsScreen';
import {
  DEFAULT_SETTINGS,
  DEFAULT_WALLPAPER,
  STORAGE_KEYS,
  getActiveYouTubeApiKey,
} from './config';
import { ALL_CATALOG_SONGS, CATALOG_SECTIONS, INITIAL_PLAYLISTS } from './data/catalog';
import { FONT_STYLES, getThemePreset } from './data/themes';
import { useMediaSession } from './hooks/useMediaSession';
import { useYouTubePlayer } from './hooks/useYouTubePlayer';
import { fetchHomeSectionsFromYouTube } from './services/youtube';
import type {
  AppSettings,
  CatalogSection,
  EqSettings,
  MoodPlaylist,
  Playlist,
  RepeatMode,
  SleepTimerOption,
  Song,
  TabId,
  ThemePresetId,
} from './types';
import { extractSongAccentColor } from './utils/colorExtractor';

function hexToRgb(hex: string): string {
  const cleaned = hex.replace('#', '');
  if (cleaned.length !== 6) return '52, 211, 153';
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return '52, 211, 153';
  return `${r}, ${g}, ${b}`;
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [searchSeed, setSearchSeed] = useState('');
  const [activeMood, setActiveMood] = useState<MoodPlaylist | null>(null);
  const [showEqualizer, setShowEqualizer] = useState(false);
  const [showCustomize, setShowCustomize] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const [homeSections, setHomeSections] = useState<CatalogSection[]>(CATALOG_SECTIONS);
  const [isReloadingHome, setIsReloadingHome] = useState(false);

  // Customization settings saved in localStorage (merges gracefully with older saved keys)
  const [settings, setSettings] = useState<AppSettings>(() => {
    const saved = loadJson<Partial<AppSettings>>(STORAGE_KEYS.settings, {});
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      equalizer: {
        ...DEFAULT_SETTINGS.equalizer,
        ...(saved.equalizer ?? {}),
        bands: {
          ...DEFAULT_SETTINGS.equalizer.bands,
          ...(saved.equalizer?.bands ?? {}),
        },
      },
    };
  });

  // Liked songs, recently played (last 30), and playlists persisted in localStorage
  const [likedSongs, setLikedSongs] = useState<Song[]>(() =>
    loadJson<Song[]>(STORAGE_KEYS.likedSongs, [])
  );
  const [recentSongs, setRecentSongs] = useState<Song[]>(() =>
    loadJson<Song[]>(STORAGE_KEYS.recentSongs, [])
  );
  const [playlists, setPlaylists] = useState<Playlist[]>(() =>
    loadJson<Playlist[]>(STORAGE_KEYS.playlists, INITIAL_PLAYLISTS)
  );
  const [extraSongs, setExtraSongs] = useState<Song[]>([]);

  // Player & queue state
  const [currentSong, setCurrentSong] = useState<Song | null>(null);
  const [queue, setQueue] = useState<Song[]>([]);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>('off');
  const [fullPlayerOpen, setFullPlayerOpen] = useState(false);
  const [pickerSong, setPickerSong] = useState<Song | null>(null);

  // Dynamic color extracted from playing song thumbnail
  const [dynamicAccent, setDynamicAccent] = useState<string | null>(null);

  // Sleep timer state
  const [sleepTimer, setSleepTimer] = useState<SleepTimerOption>('off');
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(null);
  const sleepTimerRef = useRef<SleepTimerOption>('off');
  const savedVolumeBeforeFadeRef = useRef<number>(100);
  sleepTimerRef.current = sleepTimer;

  // Hide custom splash screen cleanly after brief intro
  useEffect(() => {
    const timer = window.setTimeout(() => setShowSplash(false), 1450);
    return () => window.clearTimeout(timer);
  }, []);

  // Persist settings, likes, playlists, and recently played history
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
    } catch {
      // Ignore quota errors on very large photos
    }
  }, [settings]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.likedSongs, JSON.stringify(likedSongs));
    } catch {
      // Ignore
    }
  }, [likedSongs]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.playlists, JSON.stringify(playlists));
    } catch {
      // Ignore
    }
  }, [playlists]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.recentSongs, JSON.stringify(recentSongs));
    } catch {
      // Ignore
    }
  }, [recentSongs]);

  // Extract dynamic accent color from playing song artwork when enabled
  useEffect(() => {
    if (!settings.dynamicColor || !currentSong) {
      setDynamicAccent(null);
      return;
    }

    let active = true;
    extractSongAccentColor(currentSong).then((color) => {
      if (active && color) {
        setDynamicAccent(color);
      }
    });
    return () => {
      active = false;
    };
  }, [settings.dynamicColor, currentSong?.id]);

  const effectiveAccentColor =
    settings.dynamicColor && dynamicAccent ? dynamicAccent : settings.accentColor;

  // Apply all Customize Studio CSS variables cleanly to :root
  useEffect(() => {
    const root = document.documentElement;
    const theme = getThemePreset(settings.themePreset);
    const font = FONT_STYLES.find((f) => f.id === settings.fontStyle) ?? FONT_STYLES[1];
    const animMs =
      settings.animSpeed === 'slow' ? '440ms' : settings.animSpeed === 'fast' ? '150ms' : '260ms';

    root.style.setProperty('--glass-opacity', String(settings.glassOpacity));
    root.style.setProperty('--glass-blur', `${settings.blurAmount}px`);
    root.style.setProperty('--glass-radius', `${settings.cornerRadius}px`);
    root.style.setProperty('--glass-border-glow', String(settings.borderGlow / 100));
    root.style.setProperty('--glass-shadow-alpha', String((settings.shadowStrength / 100) * 0.72));
    root.style.setProperty('--accent-color', effectiveAccentColor);
    root.style.setProperty('--accent-rgb', hexToRgb(effectiveAccentColor));
    root.style.setProperty('--logo-glow-color', settings.logoGlowColor || effectiveAccentColor);
    root.style.setProperty('--font-display', font.displayFont);
    root.style.setProperty('--font-body', font.bodyFont);
    root.style.setProperty('--font-scale', String(settings.fontSizeScale));
    root.style.setProperty('--nav-scale', String(settings.navScale));
    root.style.setProperty('--anim-duration', animMs);

    if (settings.themeMode === 'light') {
      root.classList.remove('dark');
      root.classList.add('light-glass');
      root.style.setProperty('--glass-surface-rgb', '248, 250, 252');
    } else {
      root.classList.add('dark');
      root.classList.remove('light-glass');
      root.style.setProperty('--glass-surface-rgb', theme.glassSurfaceRgb);
    }
  }, [settings, effectiveAccentColor]);

  const reloadHomeFromYouTube = useCallback(async (overrideKey?: string) => {
    const activeKey = (overrideKey ?? getActiveYouTubeApiKey()).trim();
    if (!activeKey) {
      setHomeSections(CATALOG_SECTIONS);
      return;
    }

    setIsReloadingHome(true);
    const result = await fetchHomeSectionsFromYouTube(activeKey);
    if (result && result.sections.length > 0) {
      setHomeSections(result.sections);
    } else {
      setHomeSections(CATALOG_SECTIONS);
    }
    setIsReloadingHome(false);
  }, []);

  useEffect(() => {
    if (getActiveYouTubeApiKey()) {
      reloadHomeFromYouTube();
    }
  }, [reloadHomeFromYouTube]);

  const likedSongIds = useMemo(() => likedSongs.map((s) => s.id), [likedSongs]);

  const allKnownSongs = useMemo(() => {
    const map = new Map<string, Song>();
    for (const s of ALL_CATALOG_SONGS) map.set(s.id, s);
    for (const sec of homeSections) {
      for (const s of sec.songs) map.set(s.id, s);
    }
    for (const s of likedSongs) map.set(s.id, s);
    for (const s of recentSongs) map.set(s.id, s);
    for (const s of extraSongs) map.set(s.id, s);
    return Array.from(map.values());
  }, [homeSections, likedSongs, recentSongs, extraSongs]);

  const rememberSong = useCallback((song: Song) => {
    setExtraSongs((prev) => (prev.some((item) => item.id === song.id) ? prev : [...prev, song]));
  }, []);

  const recordRecentPlay = useCallback((song: Song) => {
    setRecentSongs((prev) => [song, ...prev.filter((item) => item.id !== song.id)].slice(0, 30));
  }, []);

  const handlePlaySong = useCallback(
    (song: Song, nextQueue: Song[]) => {
      rememberSong(song);
      recordRecentPlay(song);
      setQueue(nextQueue.length > 0 ? nextQueue : [song]);
      if (currentSong?.id === song.id) {
        return;
      }
      setCurrentSong(song);
    },
    [currentSong?.id, rememberSong, recordRecentPlay]
  );

  const playNextTrack = useCallback(
    (isAutoEnd = false): 'restart' | 'advanced' | 'stopped' => {
      if (!currentSong || queue.length === 0) return 'stopped';

      if (isAutoEnd && sleepTimerRef.current === 'end') {
        setSleepTimer('off');
        setSleepRemainingSec(null);
        return 'stopped';
      }

      if (repeat === 'one' && isAutoEnd) {
        return 'restart';
      }

      if (shuffle && queue.length > 1) {
        const candidates = queue.filter((item) => item.id !== currentSong.id);
        const randomSong = candidates[Math.floor(Math.random() * candidates.length)];
        if (randomSong) {
          recordRecentPlay(randomSong);
          setCurrentSong(randomSong);
          return 'advanced';
        }
      }

      const idx = queue.findIndex((item) => item.id === currentSong.id);
      const nextIdx = idx + 1;
      if (nextIdx < queue.length) {
        const nextSong = queue[nextIdx];
        recordRecentPlay(nextSong);
        setCurrentSong(nextSong);
        return 'advanced';
      }
      if (repeat === 'all' || !isAutoEnd) {
        const firstSong = queue[0];
        recordRecentPlay(firstSong);
        setCurrentSong(firstSong);
        return 'advanced';
      }
      return 'stopped';
    },
    [currentSong, queue, shuffle, repeat, recordRecentPlay]
  );

  const playerActionsRef = useMemo(
    () => ({
      seekTo: (_s: number) => {},
      play: () => {},
      pause: () => {},
      setVolume: (_v: number) => {},
      volume: 100,
    }),
    []
  );

  const handleEnded = useCallback(() => {
    const outcome = playNextTrack(true);
    if (outcome === 'restart') {
      playerActionsRef.seekTo(0);
      playerActionsRef.play();
    } else if (outcome === 'stopped') {
      playerActionsRef.pause();
    }
  }, [playNextTrack, playerActionsRef]);

  const player = useYouTubePlayer({
    currentSong,
    onEnded: handleEnded,
  });

  playerActionsRef.seekTo = player.seekTo;
  playerActionsRef.play = player.play;
  playerActionsRef.pause = player.pause;
  playerActionsRef.setVolume = player.setVolume;
  playerActionsRef.volume = player.volume;

  // Sleep timer countdown with gentle fade-out over the last 4 seconds
  const handleSelectSleepTimer = useCallback(
    (option: SleepTimerOption) => {
      setSleepTimer(option);
      if (option === 'off' || option === 'end') {
        setSleepRemainingSec(null);
        return;
      }
      const minutes = Number(option);
      savedVolumeBeforeFadeRef.current = player.volume > 0 ? player.volume : 100;
      setSleepRemainingSec(minutes * 60);
    },
    [player.volume]
  );

  useEffect(() => {
    if (sleepTimer === 'off' || sleepTimer === 'end' || sleepRemainingSec === null) {
      return;
    }

    const interval = window.setInterval(() => {
      setSleepRemainingSec((prev) => {
        if (prev === null) return null;
        const next = prev - 1;

        if (next <= 4 && next > 0) {
          const factor = next / 4;
          playerActionsRef.setVolume(Math.max(5, Math.round(savedVolumeBeforeFadeRef.current * factor)));
        }

        if (next <= 0) {
          playerActionsRef.pause();
          playerActionsRef.setVolume(savedVolumeBeforeFadeRef.current || 100);
          setSleepTimer('off');
          return null;
        }
        return next;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [sleepTimer, sleepRemainingSec !== null, playerActionsRef]);

  const handlePlayOrToggleSong = useCallback(
    (song: Song, nextQueue: Song[]) => {
      if (currentSong?.id === song.id) {
        player.togglePlay();
        return;
      }
      player.activateSongWithSound(song);
      handlePlaySong(song, nextQueue);
    },
    [currentSong?.id, handlePlaySong, player]
  );

  const handleShufflePlayList = useCallback(
    (songs: Song[]) => {
      if (songs.length === 0) return;
      const shuffled = [...songs].sort(() => Math.random() - 0.5);
      setShuffle(true);
      player.activateSongWithSound(shuffled[0]);
      handlePlaySong(shuffled[0], shuffled);
    },
    [player, handlePlaySong]
  );

  const handlePrevTrack = useCallback(() => {
    if (!currentSong || queue.length === 0) return;
    if (player.currentTime > 3) {
      player.seekTo(0);
      return;
    }
    const idx = queue.findIndex((item) => item.id === currentSong.id);
    const prevIdx = idx <= 0 ? queue.length - 1 : idx - 1;
    const prevSong = queue[prevIdx];
    player.activateSongWithSound(prevSong);
    recordRecentPlay(prevSong);
    setCurrentSong(prevSong);
  }, [currentSong, queue, player, recordRecentPlay]);

  const handleNextTrackManual = useCallback(() => {
    const idx = currentSong ? queue.findIndex((item) => item.id === currentSong.id) : -1;
    if (queue.length === 0) return;
    let target: Song;
    if (shuffle && queue.length > 1) {
      const candidates = queue.filter((item) => item.id !== currentSong?.id);
      target = candidates[Math.floor(Math.random() * candidates.length)];
    } else {
      const nextIdx = idx + 1 >= queue.length ? 0 : idx + 1;
      target = queue[nextIdx];
    }
    player.activateSongWithSound(target);
    recordRecentPlay(target);
    setCurrentSong(target);
  }, [currentSong, queue, shuffle, player, recordRecentPlay]);

  useMediaSession({
    currentSong,
    isPlaying: player.isPlaying,
    currentTime: player.currentTime,
    duration: player.duration,
    onPlay: player.play,
    onPause: player.pause,
    onPrev: handlePrevTrack,
    onNext: handleNextTrackManual,
    onSeek: player.seekTo,
  });

  const handleToggleLike = useCallback(
    (song: Song) => {
      rememberSong(song);
      setLikedSongs((prev) =>
        prev.some((item) => item.id === song.id)
          ? prev.filter((item) => item.id !== song.id)
          : [song, ...prev]
      );
    },
    [rememberSong]
  );

  const handleCreatePlaylist = useCallback((name: string, description = '') => {
    const newPlaylist: Playlist = {
      id: `pl-${Date.now()}`,
      name,
      description,
      songIds: [],
      createdAt: Date.now(),
    };
    setPlaylists((prev) => [newPlaylist, ...prev]);
  }, []);

  const handleCreatePlaylistWithSong = useCallback(
    (name: string, song: Song) => {
      rememberSong(song);
      const newPlaylist: Playlist = {
        id: `pl-${Date.now()}`,
        name,
        description: '',
        songIds: [song.id],
        createdAt: Date.now(),
      };
      setPlaylists((prev) => [newPlaylist, ...prev]);
    },
    [rememberSong]
  );

  const handleDeletePlaylist = useCallback((playlistId: string) => {
    setPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
  }, []);

  const handleToggleSongInPlaylist = useCallback(
    (playlistId: string, song: Song) => {
      rememberSong(song);
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          const exists = pl.songIds.includes(song.id);
          return {
            ...pl,
            songIds: exists
              ? pl.songIds.filter((id) => id !== song.id)
              : [...pl.songIds, song.id],
          };
        })
      );
    },
    [rememberSong]
  );

  const handleRemoveSongFromPlaylist = useCallback((playlistId: string, songId: string) => {
    setPlaylists((prev) =>
      prev.map((pl) =>
        pl.id === playlistId
          ? { ...pl, songIds: pl.songIds.filter((id) => id !== songId) }
          : pl
      )
    );
  }, []);

  const handleCycleRepeat = useCallback(() => {
    setRepeat((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
  }, []);

  const handleUpdateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleApplyThemePreset = useCallback((presetId: ThemePresetId) => {
    const theme = getThemePreset(presetId);
    setDynamicAccent(null);
    setSettings((prev) => ({
      ...prev,
      themePreset: theme.id,
      accentColor: theme.accentColor,
      dynamicColor: false,
      themeMode: theme.themeMode,
      logoGlowColor: theme.logoGlowColor,
      bgDarkness: theme.bgDarkness,
      borderGlow: theme.borderGlow,
      glassOpacity: theme.glassOpacity,
      bgMode: prev.bgMode === 'photo' ? 'gradient' : prev.bgMode,
    }));
  }, []);

  const handleUpdateEqualizer = useCallback((nextEq: EqSettings) => {
    setSettings((prev) => ({ ...prev, equalizer: nextEq }));
  }, []);

  const handleResetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
    setDynamicAccent(null);
  }, []);

  const handleClearHistory = useCallback(() => {
    setRecentSongs([]);
  }, []);

  const handleOpenSearchCategory = useCallback((query: string) => {
    setActiveMood(null);
    setShowEqualizer(false);
    setShowCustomize(false);
    setSearchSeed(query);
    setActiveTab('search');
  }, []);

  const handleTabChange = useCallback((tab: TabId) => {
    setActiveMood(null);
    setShowEqualizer(false);
    setShowCustomize(false);
    setActiveTab(tab);
  }, []);

  const transitionClass =
    settings.pageTransition === 'slide'
      ? 'animate-slide-in'
      : settings.pageTransition === 'zoom'
        ? 'animate-zoom-in'
        : 'animate-fade-in';

  const progress =
    player.duration > 0 ? Math.min(1, player.currentTime / player.duration) : 0;

  return (
    <div className="relative min-h-full w-full overflow-x-hidden bg-[#06090f]">
      {/* Persistent YouTube IFrame Player mount */}
      <div
        ref={player.containerRef}
        className="pointer-events-none fixed bottom-0 left-0 z-0 h-[200px] w-[200px] overflow-hidden opacity-[0.001]"
        aria-hidden="true"
      />

      {/* Full-bleed desktop ambience */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <img
          src={settings.backgroundImage || DEFAULT_WALLPAPER}
          alt=""
          className="h-full w-full scale-110 object-cover blur-[38px] brightness-[0.4] saturate-125"
        />
      </div>

      {/* Centered mobile-first iPhone app viewport */}
      <div className="relative mx-auto flex min-h-screen w-full max-w-[430px] flex-col overflow-x-hidden shadow-[0_0_80px_rgba(0,0,0,0.65)]">
        {/* Live customizable background (gradient, photo, cover blur, animated, particles) */}
        <LiveBackground settings={settings} currentSong={currentSong} />

        {/* Scrollable screen content */}
        <main
          className={`relative z-10 flex-1 px-4 pt-[max(12px,env(safe-area-inset-top))] ${
            currentSong ? 'pb-[168px]' : 'pb-[104px]'
          }`}
        >
          {showCustomize ? (
            <CustomizeStudio
              settings={settings}
              effectiveAccentColor={effectiveAccentColor}
              currentSong={currentSong}
              isPlaying={player.isPlaying}
              onUpdate={handleUpdateSettings}
              onApplyTheme={handleApplyThemePreset}
              onReset={handleResetSettings}
              onClose={() => setShowCustomize(false)}
            />
          ) : showEqualizer ? (
            <EqualizerView
              equalizer={settings.equalizer}
              isPlaying={player.isPlaying}
              onChange={handleUpdateEqualizer}
              onClose={() => setShowEqualizer(false)}
            />
          ) : activeMood ? (
            <MoodPlaylistScreen
              mood={activeMood}
              currentSong={currentSong}
              isPlaying={player.isPlaying}
              likedSongIds={likedSongIds}
              onBack={() => setActiveMood(null)}
              onPlaySong={handlePlayOrToggleSong}
              onShufflePlay={handleShufflePlayList}
              onToggleLike={handleToggleLike}
              onOpenPlaylistPicker={(song) => setPickerSong(song)}
            />
          ) : (
            <div key={activeTab} className={transitionClass}>
              {activeTab === 'home' && (
                <HomeScreen
                  sections={homeSections}
                  isLoadingSections={isReloadingHome}
                  currentSong={currentSong}
                  isPlaying={player.isPlaying}
                  likedSongIds={likedSongIds}
                  recentSongs={recentSongs}
                  userName={settings.userName}
                  profilePhoto={settings.profilePhoto}
                  greetingStyle={settings.greetingStyle}
                  transitionClass={transitionClass}
                  onPlaySong={handlePlayOrToggleSong}
                  onToggleLike={handleToggleLike}
                  onOpenPlaylistPicker={(song) => setPickerSong(song)}
                  onOpenSearchCategory={handleOpenSearchCategory}
                  onOpenMood={(mood) => setActiveMood(mood)}
                  onOpenCustomize={() => setShowCustomize(true)}
                />
              )}

              {activeTab === 'search' && (
                <SearchScreen
                  initialQuery={searchSeed}
                  onClearInitialQuery={() => setSearchSeed('')}
                  currentSong={currentSong}
                  isPlaying={player.isPlaying}
                  likedSongIds={likedSongIds}
                  onPlaySong={handlePlayOrToggleSong}
                  onToggleLike={handleToggleLike}
                  onOpenPlaylistPicker={(song) => setPickerSong(song)}
                />
              )}

              {activeTab === 'library' && (
                <LibraryScreen
                  likedSongs={likedSongs}
                  playlists={playlists}
                  allKnownSongs={allKnownSongs}
                  currentSong={currentSong}
                  isPlaying={player.isPlaying}
                  onPlaySong={handlePlayOrToggleSong}
                  onToggleLike={handleToggleLike}
                  onCreatePlaylist={handleCreatePlaylist}
                  onDeletePlaylist={handleDeletePlaylist}
                  onRemoveSongFromPlaylist={handleRemoveSongFromPlaylist}
                  onOpenPlaylistPicker={(song) => setPickerSong(song)}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsScreen
                  settings={settings}
                  effectiveAccentColor={effectiveAccentColor}
                  recentCount={recentSongs.length}
                  isReloadingHome={isReloadingHome}
                  onUpdate={handleUpdateSettings}
                  onReset={handleResetSettings}
                  onOpenEqualizer={() => setShowEqualizer(true)}
                  onClearHistory={handleClearHistory}
                  onOpenCustomize={() => setShowCustomize(true)}
                  onYouTubeKeySaved={(key) => reloadHomeFromYouTube(key)}
                  onYouTubeKeyRemoved={() => reloadHomeFromYouTube()}
                />
              )}
            </div>
          )}
        </main>
      </div>

      {/* Persistent floating mini player */}
      {currentSong && !fullPlayerOpen && (
        <MiniPlayer
          song={currentSong}
          isPlaying={player.isPlaying}
          progress={progress}
          miniStyle={settings.miniPlayerStyle}
          onOpen={() => setFullPlayerOpen(true)}
          onTogglePlay={player.togglePlay}
          onNext={handleNextTrackManual}
        />
      )}

      {/* Customizable bottom navigation bar */}
      <BottomNav
        activeTab={activeTab}
        navStyle={settings.navStyle}
        navScale={settings.navScale}
        onChange={handleTabChange}
      />

      {/* Full-screen Liquid Glass player overlay */}
      {currentSong && fullPlayerOpen && (
        <FullPlayer
          song={currentSong}
          queue={queue}
          isPlaying={player.isPlaying}
          currentTime={player.currentTime}
          duration={player.duration}
          shuffle={shuffle}
          repeat={repeat}
          isLiked={likedSongIds.includes(currentSong.id)}
          playerStyle={settings.playerStyle}
          visualizerStyle={settings.visualizerStyle}
          volume={player.volume}
          isMuted={player.isMuted}
          sleepTimer={sleepTimer}
          sleepRemainingSec={sleepRemainingSec}
          onClose={() => setFullPlayerOpen(false)}
          onTogglePlay={player.togglePlay}
          onPrev={handlePrevTrack}
          onNext={handleNextTrackManual}
          onSeek={player.seekTo}
          onToggleShuffle={() => setShuffle((prev) => !prev)}
          onCycleRepeat={handleCycleRepeat}
          onToggleLike={() => handleToggleLike(currentSong)}
          onOpenPlaylistPicker={() => setPickerSong(currentSong)}
          onSelectFromQueue={(song) => {
            player.activateSongWithSound(song);
            recordRecentPlay(song);
            setCurrentSong(song);
          }}
          onVolumeChange={player.setVolume}
          onToggleMute={player.toggleMute}
          onSelectSleepTimer={handleSelectSleepTimer}
          onChangePlayerStyle={(style) => handleUpdateSettings({ playerStyle: style })}
          onOpenEqualizer={() => setShowEqualizer(true)}
        />
      )}

      {/* Add to playlist bottom sheet */}
      <PlaylistPickerSheet
        song={pickerSong}
        playlists={playlists}
        onClose={() => setPickerSong(null)}
        onToggleSongInPlaylist={handleToggleSongInPlaylist}
        onCreatePlaylistWithSong={handleCreatePlaylistWithSong}
      />

      {/* Custom brief splash screen */}
      {showSplash && (
        <div
          className="animate-splash pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#060a12]"
          aria-hidden="true"
        >
          <div className="flex flex-col items-center gap-4">
            <GlassLogo size={68} isPlaying />
            <p className="font-display text-2xl font-bold tracking-tight text-white">
              {settings.splashText || 'EchoGlass'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
