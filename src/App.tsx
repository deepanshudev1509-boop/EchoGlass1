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
  DEFAULT_HOME_SECTIONS,
  DEFAULT_SETTINGS,
  DEFAULT_WALLPAPER,
  STORAGE_KEYS,
  getActiveYouTubeApiKey,
} from './config';
import { ALL_CATALOG_SONGS, CATALOG_SECTIONS, INITIAL_PLAYLISTS } from './data/catalog';
import { FONT_STYLES, getSeasonalTheme, getThemePreset } from './data/themes';
import { useLocalAudioPlayer } from './hooks/useLocalAudioPlayer';
import { useMediaSession } from './hooks/useMediaSession';
import { useYouTubePlayer } from './hooks/useYouTubePlayer';
import {
  deleteLocalSong,
  getAllLocalSongs,
  importLocalAudioFiles,
} from './services/localSongs';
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
  const [showSplash, setShowSplash] = useState(() => {
    const saved = loadJson<Partial<AppSettings>>(STORAGE_KEYS.settings, {});
    return saved.splashEnabled ?? DEFAULT_SETTINGS.splashEnabled;
  });
  const [homeSections, setHomeSections] = useState<CatalogSection[]>(CATALOG_SECTIONS);
  const [isReloadingHome, setIsReloadingHome] = useState(false);

  // Customization settings saved in localStorage (merges gracefully with older saved keys)
  const [settings, setSettings] = useState<AppSettings>(() => {
    const saved = loadJson<Partial<AppSettings>>(STORAGE_KEYS.settings, {});
    const savedSections = Array.isArray(saved.homeSections) && saved.homeSections.length > 0
      ? saved.homeSections
      : DEFAULT_HOME_SECTIONS;
    const missingSections = DEFAULT_HOME_SECTIONS.filter(
      (def) => !savedSections.some((item) => item.id === def.id)
    );
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      dataSaver: saved.dataSaver ?? DEFAULT_SETTINGS.dataSaver,
      homeSections: [...savedSections, ...missingSections],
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
  const [localSongs, setLocalSongs] = useState<Song[]>([]);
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

  // Hide custom splash screen cleanly after 2 seconds when enabled
  useEffect(() => {
    if (!showSplash) return;
    const timer = window.setTimeout(() => setShowSplash(false), 2000);
    return () => window.clearTimeout(timer);
  }, [showSplash]);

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

  const activeSeasonal = getSeasonalTheme(settings.seasonalTheme);
  const effectiveAccentColor =
    settings.dynamicColor && dynamicAccent
      ? dynamicAccent
      : activeSeasonal
        ? activeSeasonal.accent
        : settings.accentColor;

  // Apply all Customize Studio Part 1 & Part 2 CSS variables cleanly to :root
  useEffect(() => {
    const root = document.documentElement;
    const theme = getThemePreset(settings.themePreset);
    const font = FONT_STYLES.find((f) => f.id === settings.fontStyle) ?? FONT_STYLES[1];
    const animMs =
      settings.animSpeed === 'slow' ? '440ms' : settings.animSpeed === 'fast' ? '150ms' : '260ms';

    const useGradient = Boolean(activeSeasonal) || settings.gradientEnabled;
    const gradC1 = activeSeasonal
      ? activeSeasonal.color1
      : useGradient
        ? settings.gradientColor1
        : effectiveAccentColor;
    const gradC2 = activeSeasonal
      ? activeSeasonal.color2
      : useGradient
        ? settings.gradientColor2
        : effectiveAccentColor;
    const accentGradient = useGradient
      ? `linear-gradient(135deg, ${gradC1}, ${gradC2})`
      : effectiveAccentColor;

    root.style.setProperty('--glass-opacity', String(settings.glassOpacity));
    root.style.setProperty('--glass-blur', `${settings.blurAmount}px`);
    root.style.setProperty('--glass-radius', `${settings.cornerRadius}px`);
    root.style.setProperty('--glass-border-glow', String(settings.borderGlow / 100));
    root.style.setProperty('--glass-border-width', `${settings.borderThickness}px`);
    root.style.setProperty('--glass-shadow-alpha', String((settings.shadowStrength / 100) * 0.72));
    root.style.setProperty('--accent-color', effectiveAccentColor);
    root.style.setProperty('--accent-rgb', hexToRgb(effectiveAccentColor));
    root.style.setProperty('--grad-c1', gradC1);
    root.style.setProperty('--grad-c2', gradC2);
    root.style.setProperty('--accent-gradient', accentGradient);
    root.style.setProperty('--logo-glow-color', settings.logoGlowColor || effectiveAccentColor);
    root.style.setProperty('--font-display', font.displayFont);
    root.style.setProperty('--font-body', font.bodyFont);
    root.style.setProperty('--font-scale', String(settings.fontSizeScale));
    root.style.setProperty('--nav-scale', String(settings.navScale));
    root.style.setProperty('--icon-scale', String(settings.iconScale));
    root.style.setProperty('--anim-duration', animMs);

    root.classList.remove(
      'border-glowing',
      'border-rainbow',
      'border-golden-shine',
      'border-neon-pulse'
    );
    if (settings.borderStyle === 'glowing') root.classList.add('border-glowing');
    else if (settings.borderStyle === 'rainbow') root.classList.add('border-rainbow');
    else if (settings.borderStyle === 'golden-shine') root.classList.add('border-golden-shine');
    else if (settings.borderStyle === 'neon-pulse') root.classList.add('border-neon-pulse');

    root.classList.remove('icons-bold', 'icons-minimal-thin', 'icons-neon-glow');
    if (settings.iconStyle === 'bold') root.classList.add('icons-bold');
    else if (settings.iconStyle === 'minimal-thin') root.classList.add('icons-minimal-thin');
    else if (settings.iconStyle === 'neon-glow') root.classList.add('icons-neon-glow');

    if (settings.themeMode === 'light') {
      root.classList.remove('dark');
      root.classList.add('light-glass');
      root.style.setProperty('--glass-surface-rgb', '248, 250, 252');
    } else {
      root.classList.add('dark');
      root.classList.remove('light-glass');
      root.style.setProperty('--glass-surface-rgb', theme.glassSurfaceRgb);
    }
  }, [settings, effectiveAccentColor, activeSeasonal]);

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

  // Hydrate offline "Mere Gaane" MP3 list from IndexedDB on app start
  useEffect(() => {
    let active = true;
    getAllLocalSongs().then((songs) => {
      if (active) setLocalSongs(songs);
    });
    return () => {
      active = false;
    };
  }, []);

  const likedSongIds = useMemo(() => likedSongs.map((s) => s.id), [likedSongs]);

  const allKnownSongs = useMemo(() => {
    const map = new Map<string, Song>();
    for (const s of ALL_CATALOG_SONGS) map.set(s.id, s);
    for (const sec of homeSections) {
      for (const s of sec.songs) map.set(s.id, s);
    }
    for (const s of localSongs) map.set(s.id, s);
    for (const s of likedSongs) map.set(s.id, s);
    for (const s of recentSongs) map.set(s.id, s);
    for (const s of extraSongs) map.set(s.id, s);
    return Array.from(map.values());
  }, [homeSections, localSongs, likedSongs, recentSongs, extraSongs]);

  const rememberSong = useCallback((song: Song) => {
    setExtraSongs((prev) => (prev.some((item) => item.id === song.id) ? prev : [...prev, song]));
  }, []);

  const recordRecentPlay = useCallback((song: Song) => {
    setRecentSongs((prev) => [song, ...prev.filter((item) => item.id !== song.id)].slice(0, 30));
    setSettings((prev) => ({
      ...prev,
      totalSongsPlayed: (prev.totalSongsPlayed ?? 0) + 1,
    }));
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

  const nextQueueSong = useMemo(() => {
    if (!currentSong || queue.length === 0) return null;
    if (repeat === 'one') return currentSong;
    const idx = queue.findIndex((item) => item.id === currentSong.id);
    if (idx === -1) return queue[0] ?? null;
    if (idx + 1 < queue.length) return queue[idx + 1];
    return repeat === 'all' ? queue[0] ?? null : null;
  }, [currentSong, queue, repeat]);

  const isLocalActive = Boolean(currentSong?.isLocal);

  const ytPlayer = useYouTubePlayer({
    currentSong: isLocalActive ? null : currentSong,
    nextSong: nextQueueSong?.isLocal ? null : nextQueueSong,
    dataSaver: settings.dataSaver,
    onEnded: handleEnded,
  });

  const localPlayer = useLocalAudioPlayer({
    currentSong: isLocalActive ? currentSong : null,
    onEnded: handleEnded,
  });

  const activePlayer = isLocalActive ? localPlayer : ytPlayer;

  playerActionsRef.seekTo = activePlayer.seekTo;
  playerActionsRef.play = activePlayer.play;
  playerActionsRef.pause = activePlayer.pause;
  playerActionsRef.setVolume = activePlayer.setVolume;
  playerActionsRef.volume = activePlayer.volume;

  // Sleep timer countdown with gentle fade-out over the last 4 seconds
  const handleSelectSleepTimer = useCallback(
    (option: SleepTimerOption) => {
      setSleepTimer(option);
      if (option === 'off' || option === 'end') {
        setSleepRemainingSec(null);
        return;
      }
      const minutes = Number(option);
      savedVolumeBeforeFadeRef.current = activePlayer.volume > 0 ? activePlayer.volume : 100;
      setSleepRemainingSec(minutes * 60);
    },
    [activePlayer.volume]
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

  const activateSongEngine = useCallback(
    (song: Song) => {
      if (song.isLocal) {
        ytPlayer.pause();
      } else {
        localPlayer.pause();
        ytPlayer.activateSongWithSound(song);
      }
    },
    [ytPlayer, localPlayer]
  );

  const handlePlayOrToggleSong = useCallback(
    (song: Song, nextQueue: Song[]) => {
      if (currentSong?.id === song.id) {
        activePlayer.togglePlay();
        return;
      }
      activateSongEngine(song);
      handlePlaySong(song, nextQueue);
    },
    [currentSong?.id, handlePlaySong, activePlayer, activateSongEngine]
  );

  const handleShufflePlayList = useCallback(
    (songs: Song[]) => {
      if (songs.length === 0) return;
      const shuffled = [...songs].sort(() => Math.random() - 0.5);
      setShuffle(true);
      activateSongEngine(shuffled[0]);
      handlePlaySong(shuffled[0], shuffled);
    },
    [activateSongEngine, handlePlaySong]
  );

  const handlePrevTrack = useCallback(() => {
    if (!currentSong || queue.length === 0) return;
    if (activePlayer.currentTime > 3) {
      activePlayer.seekTo(0);
      return;
    }
    const idx = queue.findIndex((item) => item.id === currentSong.id);
    const prevIdx = idx <= 0 ? queue.length - 1 : idx - 1;
    const prevSong = queue[prevIdx];
    activateSongEngine(prevSong);
    recordRecentPlay(prevSong);
    setCurrentSong(prevSong);
  }, [currentSong, queue, activePlayer, activateSongEngine, recordRecentPlay]);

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
    activateSongEngine(target);
    recordRecentPlay(target);
    setCurrentSong(target);
  }, [currentSong, queue, shuffle, activateSongEngine, recordRecentPlay]);

  useMediaSession({
    currentSong,
    isPlaying: activePlayer.isPlaying,
    currentTime: activePlayer.currentTime,
    duration: activePlayer.duration,
    onPlay: activePlayer.play,
    onPause: activePlayer.pause,
    onPrev: handlePrevTrack,
    onNext: handleNextTrackManual,
    onSeek: activePlayer.seekTo,
  });

  const handleImportLocalSongs = useCallback(async (files: FileList): Promise<number> => {
    const added = await importLocalAudioFiles(files);
    if (added.length > 0) {
      setLocalSongs((prev) => [...added, ...prev]);
    }
    return added.length;
  }, []);

  const handleDeleteLocalSong = useCallback(
    async (songId: string) => {
      await deleteLocalSong(songId);
      setLocalSongs((prev) => prev.filter((s) => s.id !== songId));
      setLikedSongs((prev) => prev.filter((s) => s.id !== songId));
      setRecentSongs((prev) => prev.filter((s) => s.id !== songId));
      setPlaylists((prev) =>
        prev.map((pl) => ({ ...pl, songIds: pl.songIds.filter((id) => id !== songId) }))
      );
      if (currentSong?.id === songId) {
        localPlayer.pause();
        setCurrentSong(null);
      }
    },
    [currentSong?.id, localPlayer]
  );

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
    activePlayer.duration > 0 ? Math.min(1, activePlayer.currentTime / activePlayer.duration) : 0;

  return (
    <div className="relative min-h-full w-full overflow-x-hidden bg-[#06090f]">
      {/* Single persistent YouTube IFrame Player mount */}
      <div
        ref={ytPlayer.containerRef}
        className="pointer-events-none fixed bottom-0 left-0 z-0 h-[200px] w-[200px] overflow-hidden opacity-[0.001]"
        aria-hidden="true"
      />
      {/* Persistent muted preloader container to warm up the next song */}
      <div
        ref={ytPlayer.preloadContainerRef}
        className="pointer-events-none fixed bottom-0 right-0 z-0 h-[120px] w-[120px] overflow-hidden opacity-[0.001]"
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
              isPlaying={activePlayer.isPlaying}
              onUpdate={handleUpdateSettings}
              onApplyTheme={handleApplyThemePreset}
              onReset={handleResetSettings}
              onClose={() => setShowCustomize(false)}
            />
          ) : showEqualizer ? (
            <EqualizerView
              equalizer={settings.equalizer}
              isPlaying={activePlayer.isPlaying}
              onChange={handleUpdateEqualizer}
              onClose={() => setShowEqualizer(false)}
            />
          ) : activeMood ? (
            <MoodPlaylistScreen
              mood={activeMood}
              currentSong={currentSong}
              isPlaying={activePlayer.isPlaying}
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
                  isPlaying={activePlayer.isPlaying}
                  likedSongIds={likedSongIds}
                  recentSongs={recentSongs}
                  userName={settings.userName}
                  profilePhoto={settings.profilePhoto}
                  greetingStyle={settings.greetingStyle}
                  transitionClass={transitionClass}
                  homeSections={settings.homeSections}
                  homeCardStyle={settings.homeCardStyle}
                  homeCardScale={settings.homeCardScale}
                  appDisplayName={settings.appDisplayName}
                  logoStyle={settings.logoStyle}
                  logoSize={settings.logoSize}
                  logoAnimation={settings.logoAnimation}
                  logoGlowColor={settings.logoGlowColor || effectiveAccentColor}
                  profileFrame={settings.profileFrame}
                  profileBanner={settings.profileBanner}
                  userNameFont={settings.userNameFont}
                  userNameColor={settings.userNameColor}
                  seasonalTheme={settings.seasonalTheme}
                  totalSongsPlayed={settings.totalSongsPlayed}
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
                  isPlaying={activePlayer.isPlaying}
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
                  localSongs={localSongs}
                  allKnownSongs={allKnownSongs}
                  currentSong={currentSong}
                  isPlaying={activePlayer.isPlaying}
                  onPlaySong={handlePlayOrToggleSong}
                  onToggleLike={handleToggleLike}
                  onCreatePlaylist={handleCreatePlaylist}
                  onDeletePlaylist={handleDeletePlaylist}
                  onRemoveSongFromPlaylist={handleRemoveSongFromPlaylist}
                  onOpenPlaylistPicker={(song) => setPickerSong(song)}
                  onImportLocalSongs={handleImportLocalSongs}
                  onDeleteLocalSong={handleDeleteLocalSong}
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
          isPlaying={activePlayer.isPlaying}
          progress={progress}
          miniStyle={settings.miniPlayerStyle}
          onOpen={() => setFullPlayerOpen(true)}
          onTogglePlay={activePlayer.togglePlay}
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
          isPlaying={activePlayer.isPlaying}
          currentTime={activePlayer.currentTime}
          duration={activePlayer.duration}
          shuffle={shuffle}
          repeat={repeat}
          isLiked={likedSongIds.includes(currentSong.id)}
          playerStyle={settings.playerStyle}
          visualizerStyle={settings.visualizerStyle}
          volume={activePlayer.volume}
          isMuted={activePlayer.isMuted}
          sleepTimer={sleepTimer}
          sleepRemainingSec={sleepRemainingSec}
          lyricsFontSize={settings.lyricsFontSize}
          lyricsColor={settings.lyricsColor}
          lyricsHighlightColor={settings.lyricsHighlightColor}
          lyricsHighlightStyle={settings.lyricsHighlightStyle}
          lyricsAlign={settings.lyricsAlign}
          playButtonShape={settings.playButtonShape}
          playButtonSize={settings.playButtonSize}
          progressBarStyle={settings.progressBarStyle}
          onClose={() => setFullPlayerOpen(false)}
          onTogglePlay={activePlayer.togglePlay}
          onPrev={handlePrevTrack}
          onNext={handleNextTrackManual}
          onSeek={activePlayer.seekTo}
          onToggleShuffle={() => setShuffle((prev) => !prev)}
          onCycleRepeat={handleCycleRepeat}
          onToggleLike={() => handleToggleLike(currentSong)}
          onOpenPlaylistPicker={() => setPickerSong(currentSong)}
          onSelectFromQueue={(song) => {
            activateSongEngine(song);
            recordRecentPlay(song);
            setCurrentSong(song);
          }}
          onVolumeChange={activePlayer.setVolume}
          onToggleMute={activePlayer.toggleMute}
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

      {/* Custom 2-second splash screen following active theme */}
      {showSplash && (
        <div
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center overflow-hidden"
          style={{
            background: activeSeasonal
              ? activeSeasonal.gradient
              : getThemePreset(settings.themePreset).gradient,
          }}
          aria-hidden="true"
        >
          <div
            className={`relative flex flex-col items-center gap-5 ${
              settings.splashAnimation === 'zoom-in'
                ? 'animate-splash-zoom'
                : 'animate-splash-fade'
            }`}
          >
            {settings.splashAnimation === 'wave-ripple' && (
              <>
                <span
                  className="animate-splash-ripple absolute top-0 h-24 w-24 rounded-full border-2"
                  style={{ borderColor: settings.logoGlowColor || effectiveAccentColor }}
                />
                <span
                  className="animate-splash-ripple absolute top-0 h-24 w-24 rounded-full border"
                  style={{
                    borderColor: effectiveAccentColor,
                    animationDelay: '0.5s',
                  }}
                />
              </>
            )}
            <GlassLogo
              size={88}
              isPlaying
              logoStyle={settings.logoStyle}
              logoAnimation={settings.logoAnimation}
              glowColor={settings.logoGlowColor || effectiveAccentColor}
            />
            <div className="text-center">
              <p className="font-display text-2xl font-bold tracking-tight text-white">
                {settings.splashText || settings.appDisplayName || 'EchoGlass'}
              </p>
              {settings.userName.trim() && (
                <p className="mt-1 text-sm font-medium text-white/80">
                  Welcome, {settings.userName.trim()}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
