/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import { CustomizeStudio } from './components/CustomizeStudio';
import { EqualizerView } from './components/EqualizerView';
import { AmoledPureFullPlayer } from './components/AmoledPureFullPlayer';
import { FullPlayer } from './components/FullPlayer';
import { GlassLogo } from './components/GlassLogo';
import { HomeScreen } from './components/HomeScreen';
import { LibraryScreen } from './components/LibraryScreen';
import { LiveBackground } from './components/LiveBackground';
import { MiniPlayer } from './components/MiniPlayer';
import { MoodPlaylistScreen } from './components/MoodPlaylistScreen';
import { NotificationPermissionSheet } from './components/NotificationPermissionSheet';
import { PlaylistPickerSheet } from './components/PlaylistPickerSheet';
import { SearchScreen } from './components/SearchScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { UpdateModal } from './components/UpdateModal';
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
import { useParallaxScroll } from './hooks/useParallaxScroll';
import { useYouTubePlayer } from './hooks/useYouTubePlayer';
import {
  deleteLocalSong,
  getAllLocalSongs,
  importLocalAudioFiles,
} from './services/localSongs';
import {
  downloadSongForOffline,
  formatDownloadError,
  formatStorageSummary,
  loadDownloadsMeta,
  metaToOfflineSong,
  removeDownloadedSong,
  syncDownloadsMetaWithDb,
  type DownloadedSongMeta,
  type FormattedDownloadError,
} from './services/downloads';
import { resolveActiveAppIconUrl } from './data/appIcons';
import type { DownloadState } from './components/DownloadButton';
import { fetchHomeSectionsFromYouTube } from './services/youtube';
import { fetchHomeSectionsFromYTMusic } from './services/ytmusic';
import {
  isNativeAndroid,
  needsNativeNotifPermission,
  registerNativeCommandHandler,
  requestNativeNotifPermission,
  setNativeBackgroundPlay,
  stopNativeMediaService,
  syncNativeMediaState,
} from './services/nativeMedia';
import {
  checkForAppUpdate,
  dismissUpdateFor24Hours,
  type UpdateManifest,
} from './services/updateCheck';
import { trackAppOpen } from './services/installTracker';
import type {
  AppSettings,
  CatalogSection,
  EqSettings,
  MoodPlaylist,
  MusicSource,
  Playlist,
  RepeatMode,
  SleepTimerOption,
  Song,
  TabId,
  ThemePresetId,
} from './types';
import {
  initBackStack,
  registerExitPromptHandler,
  registerTabBackHandler,
  useBackLayer,
} from './utils/backStack';
import { extractSongAccentColor } from './utils/colorExtractor';
import { triggerVibration } from './utils/haptics';
import { isBodyScrollLocked, useBodyScrollLock } from './utils/scrollLock';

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
  const [homeNotice, setHomeNotice] = useState<string | null>(null);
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
      musicSource: saved.musicSource ?? DEFAULT_SETTINGS.musicSource,
      dataSaver: saved.dataSaver ?? DEFAULT_SETTINGS.dataSaver,
      backgroundPlay: saved.backgroundPlay ?? DEFAULT_SETTINGS.backgroundPlay,
      downloadQuality: saved.downloadQuality ?? DEFAULT_SETTINGS.downloadQuality,
      appIconPack: saved.appIconPack ?? DEFAULT_SETTINGS.appIconPack,
      customAppIcon: saved.customAppIcon ?? DEFAULT_SETTINGS.customAppIcon,
      vibrationLevel: saved.vibrationLevel ?? DEFAULT_SETTINGS.vibrationLevel,
      songChangeAnimation: saved.songChangeAnimation ?? DEFAULT_SETTINGS.songChangeAnimation,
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
  const [downloadedMetas, setDownloadedMetas] = useState<DownloadedSongMeta[]>(() =>
    loadDownloadsMeta()
  );
  const [downloadProgressMap, setDownloadProgressMap] = useState<
    Record<string, { status: 'downloading' | 'error'; progress: number }>
  >({});

  // Player & queue state
  const [currentSong, setCurrentSong] = useState<Song | null>(null);
  const [queue, setQueue] = useState<Song[]>([]);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>('off');
  const [fullPlayerOpen, setFullPlayerOpen] = useState(false);
  const [songChangeDirection, setSongChangeDirection] = useState<'next' | 'prev'>('next');
  const [updatePrompt, setUpdatePrompt] = useState<{
    manifest: UpdateManifest;
    force: boolean;
  } | null>(null);
  const [showNotifPrompt, setShowNotifPrompt] = useState(false);
  const [pickerSong, setPickerSong] = useState<Song | null>(null);
  const [playbackNotice, setPlaybackNotice] = useState<string | null>(null);
  const playbackNoticeTimerRef = useRef<number | null>(null);
  const [downloadErrorInfo, setDownloadErrorInfo] = useState<FormattedDownloadError | null>(null);
  const [downloadErrorCopied, setDownloadErrorCopied] = useState(false);
  const downloadErrorTimerRef = useRef<number | null>(null);
  const [exitToastVisible, setExitToastVisible] = useState(false);
  const exitToastTimerRef = useRef<number | null>(null);
  const tabHistoryRef = useRef<TabId[]>([]);
  const activeTabRef = useRef<TabId>(activeTab);
  activeTabRef.current = activeTab;

  // Initialize navigation back stack + double-back exit toast + tab history back handler
  useEffect(() => {
    initBackStack();
    registerExitPromptHandler(() => {
      setExitToastVisible(true);
      if (exitToastTimerRef.current !== null) {
        window.clearTimeout(exitToastTimerRef.current);
      }
      exitToastTimerRef.current = window.setTimeout(() => {
        setExitToastVisible(false);
        exitToastTimerRef.current = null;
      }, 2000);
    });
    registerTabBackHandler(() => {
      const prevTab = tabHistoryRef.current.pop();
      if (prevTab) {
        setActiveTab(prevTab);
        return true;
      }
      if (activeTabRef.current !== 'home') {
        setActiveTab('home');
        return true;
      }
      return false;
    });
    return () => {
      registerExitPromptHandler(null);
      registerTabBackHandler(null);
      if (exitToastTimerRef.current !== null) {
        window.clearTimeout(exitToastTimerRef.current);
      }
    };
  }, []);

  // Lock background scroll for full-screen modals rendered at App root
  useBodyScrollLock(Boolean(updatePrompt || showNotifPrompt));
  // Smooth GPU-composited parallax scroll variable
  useParallaxScroll(fullPlayerOpen || Boolean(updatePrompt || showNotifPrompt));

  // Ordered back-button layers (LIFO: topmost closes first)
  useBackLayer(Boolean(activeMood), 'mood-playlist', () => setActiveMood(null));
  useBackLayer(showEqualizer, 'equalizer', () => setShowEqualizer(false));
  useBackLayer(showCustomize, 'customize', () => setShowCustomize(false));
  useBackLayer(fullPlayerOpen && Boolean(currentSong), 'full-player', () => setFullPlayerOpen(false));
  useBackLayer(Boolean(updatePrompt && !updatePrompt.force), 'update-modal', () => {
    dismissUpdateFor24Hours();
    setUpdatePrompt(null);
  });
  useBackLayer(showNotifPrompt, 'notif-sheet', () => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.notifPermissionAsked, '1');
    } catch {
      // Ignore
    }
    setShowNotifPrompt(false);
  });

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

  // Debounce settings persistence so song starts never block the main thread writing large images
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
      } catch {
        // Ignore quota errors on very large photos
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [settings]);

  // Silent anonymous install/open ping once per app open
  useEffect(() => {
    void trackAppOpen();
  }, []);

  // Silent update check once per 24 hours on app open
  useEffect(() => {
    let active = true;
    checkForAppUpdate({ manual: false }).then((result) => {
      if (!active) return;
      if ((result.status === 'update' || result.status === 'force') && result.manifest) {
        setUpdatePrompt({
          manifest: result.manifest,
          force: result.status === 'force',
        });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Keep native Android Background Play preference synced
  useEffect(() => {
    setNativeBackgroundPlay(settings.backgroundPlay);
  }, [settings.backgroundPlay]);

  // Verify offline downloads index against IndexedDB on app open
  useEffect(() => {
    let active = true;
    syncDownloadsMetaWithDb().then((metas) => {
      if (active) setDownloadedMetas(metas);
    });
    return () => {
      active = false;
    };
  }, []);

  const activeAppIconUrl = useMemo(
    () => resolveActiveAppIconUrl(settings.appIconPack, settings.customAppIcon),
    [settings.appIconPack, settings.customAppIcon]
  );

  // Sync browser favicon & apple-touch-icon with selected App Icon pack
  useEffect(() => {
    if (typeof document === 'undefined' || !activeAppIconUrl) return;
    const ensureLink = (rel: string) => {
      let el = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
      if (!el) {
        el = document.createElement('link');
        el.rel = rel;
        document.head.appendChild(el);
      }
      el.href = activeAppIconUrl;
    };
    ensureLink('icon');
    ensureLink('apple-touch-icon');
  }, [activeAppIconUrl]);

  const downloadedSongs = useMemo(
    () => downloadedMetas.map(metaToOfflineSong),
    [downloadedMetas]
  );

  const downloadedIdSet = useMemo(
    () => new Set(downloadedMetas.map((m) => m.id)),
    [downloadedMetas]
  );

  const downloadsStorageText = useMemo(
    () => formatStorageSummary(downloadedMetas),
    [downloadedMetas]
  );

  const getDownloadState = useCallback(
    (songId: string): DownloadState => {
      if (downloadedIdSet.has(songId)) {
        return { status: 'downloaded', progress: 100 };
      }
      const inFlight = downloadProgressMap[songId];
      if (inFlight) {
        return inFlight;
      }
      return { status: 'idle', progress: 0 };
    },
    [downloadedIdSet, downloadProgressMap]
  );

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
  const isHudTheme = settings.themePreset === 'cyberpunk-hud';
  const isAmoledTheme = settings.themePreset === 'amoled-pure';
  const useHudHomeLayout = isHudTheme && !settings.customHomeLayout;
  const useAmoledHomeLayout = isAmoledTheme && !settings.customHomeLayout;
  const useHudMiniLayout = isHudTheme && !settings.customMiniPlayerLayout;
  const useAmoledMiniLayout = isAmoledTheme && !settings.customMiniPlayerLayout;
  const useAmoledFullLayout = isAmoledTheme && !settings.customFullPlayerLayout;
  const useHudNavLayout = isHudTheme && !settings.customNavLayout;
  const useAmoledNavLayout = isAmoledTheme && !settings.customNavLayout;
  const [isMiniDocked, setIsMiniDocked] = useState(false);

  useEffect(() => {
    if (!isAmoledTheme) {
      setIsMiniDocked(false);
      return;
    }
    let lastY = window.scrollY;
    const onScroll = () => {
      if (isBodyScrollLocked()) return;
      const y = window.scrollY;
      if (y > 90 && y > lastY + 8) {
        setIsMiniDocked(true);
      } else if (y < lastY - 8 || y < 60) {
        setIsMiniDocked(false);
      }
      lastY = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [isAmoledTheme]);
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

    const useCustomGradient = Boolean(activeSeasonal) || settings.gradientEnabled;
    const gradC1 = activeSeasonal
      ? activeSeasonal.color1
      : useCustomGradient
        ? settings.gradientColor1
        : theme.primary;
    const gradC2 = activeSeasonal
      ? activeSeasonal.color2
      : useCustomGradient
        ? settings.gradientColor2
        : effectiveAccentColor;
    const accentGradient = useCustomGradient
      ? `linear-gradient(135deg, ${gradC1}, ${gradC2})`
      : theme.accentGradient && !settings.dynamicColor
        ? theme.accentGradient
        : effectiveAccentColor;

    const displayFont = theme.fontDisplay ?? font.displayFont;
    const bodyFont = theme.fontBody ?? font.bodyFont;

    root.style.setProperty('--bg', activeSeasonal ? theme.bg : theme.bg);
    root.style.setProperty('--surface', theme.surface);
    root.style.setProperty('--primary', theme.primary);
    root.style.setProperty('--accent', effectiveAccentColor);
    root.style.setProperty('--text', theme.text);
    root.style.setProperty('--accent-text', theme.buttonTextColor ?? '#061016');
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
    root.style.setProperty('--font-display', displayFont);
    root.style.setProperty('--font-body', bodyFont);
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

    root.classList.remove(
      'theme-synthwave',
      'theme-matrix',
      'theme-sakura',
      'theme-gameboy',
      'theme-cyberpunk-hud',
      'theme-amoled-pure'
    );
    if (theme.rootClass) {
      root.classList.add(theme.rootClass);
    }

    root.style.setProperty('--text-primary', theme.text);
    root.style.setProperty('--text-secondary', theme.textSecondary);
    root.style.setProperty(
      '--text-muted',
      theme.textMuted ?? (theme.themeMode === 'light' ? 'rgba(15, 23, 42, 0.58)' : 'rgba(226, 232, 240, 0.56)')
    );
    root.style.setProperty('--glass-border-rgb', theme.glassBorderRgb ?? '255, 255, 255');

    if (settings.themeMode === 'light') {
      root.classList.remove('dark');
      root.classList.add('light-glass');
      root.style.setProperty('--glass-surface-rgb', theme.themeMode === 'light' ? theme.glassSurfaceRgb : '248, 250, 252');
    } else {
      root.classList.add('dark');
      root.classList.remove('light-glass');
      root.style.setProperty('--glass-surface-rgb', theme.glassSurfaceRgb);
    }
  }, [settings, effectiveAccentColor, activeSeasonal]);

  const loadHomeForSource = useCallback(
    async (source: MusicSource, options?: { overrideKey?: string; forceRefresh?: boolean }) => {
      setIsReloadingHome(true);
      if (source === 'ytmusic') {
        const result = await fetchHomeSectionsFromYTMusic(options?.forceRefresh ?? false);
        setHomeSections(result.sections.length > 0 ? result.sections : CATALOG_SECTIONS);
        setHomeNotice(result.note ?? null);
        setIsReloadingHome(false);
        return;
      }

      const activeKey = (options?.overrideKey ?? getActiveYouTubeApiKey()).trim();
      if (!activeKey) {
        setHomeSections(CATALOG_SECTIONS);
        setHomeNotice('Showing saved songs');
        setIsReloadingHome(false);
        return;
      }

      const result = await fetchHomeSectionsFromYouTube(options?.overrideKey);
      if (result && result.sections.length > 0) {
        setHomeSections(result.sections);
        setHomeNotice(null);
      } else {
        setHomeSections(CATALOG_SECTIONS);
        setHomeNotice('Showing saved songs');
      }
      setIsReloadingHome(false);
    },
    []
  );

  const initialSourceRef = useRef<MusicSource>(settings.musicSource);
  useEffect(() => {
    void loadHomeForSource(initialSourceRef.current);
  }, [loadHomeForSource]);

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
    for (const s of downloadedSongs) map.set(s.id, s);
    for (const s of likedSongs) map.set(s.id, s);
    for (const s of recentSongs) map.set(s.id, s);
    for (const s of extraSongs) map.set(s.id, s);
    return Array.from(map.values());
  }, [homeSections, localSongs, downloadedSongs, likedSongs, recentSongs, extraSongs]);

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
      togglePlay: () => {},
      setVolume: (_v: number) => {},
      volume: 100,
      currentTime: 0,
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

  const showPlaybackNotice = useCallback((message: string) => {
    setPlaybackNotice(message);
    if (playbackNoticeTimerRef.current !== null) {
      window.clearTimeout(playbackNoticeTimerRef.current);
    }
    playbackNoticeTimerRef.current = window.setTimeout(() => {
      setPlaybackNotice(null);
      playbackNoticeTimerRef.current = null;
    }, 3000);
  }, []);

  const dismissDownloadError = useCallback(() => {
    setDownloadErrorInfo(null);
    setDownloadErrorCopied(false);
    if (downloadErrorTimerRef.current !== null) {
      window.clearTimeout(downloadErrorTimerRef.current);
      downloadErrorTimerRef.current = null;
    }
  }, []);

  const showDownloadError = useCallback((info: FormattedDownloadError) => {
    setDownloadErrorCopied(false);
    setDownloadErrorInfo(info);
    if (downloadErrorTimerRef.current !== null) {
      window.clearTimeout(downloadErrorTimerRef.current);
    }
    downloadErrorTimerRef.current = window.setTimeout(() => {
      setDownloadErrorInfo(null);
      setDownloadErrorCopied(false);
      downloadErrorTimerRef.current = null;
    }, 15000);
  }, []);

  const handleCopyDownloadError = useCallback(async () => {
    if (!downloadErrorInfo) return;
    const text = downloadErrorInfo.copyText;
    let ok = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        ok = true;
      } catch {
        ok = false;
      }
    }
    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setDownloadErrorCopied(true);
      window.setTimeout(() => setDownloadErrorCopied(false), 2000);
    }
  }, [downloadErrorInfo]);

  useEffect(() => {
    return () => {
      if (playbackNoticeTimerRef.current !== null) {
        window.clearTimeout(playbackNoticeTimerRef.current);
      }
      if (downloadErrorTimerRef.current !== null) {
        window.clearTimeout(downloadErrorTimerRef.current);
      }
    };
  }, []);

  const handleSkipUnplayable = useCallback(
    (_song: Song, reason: string) => {
      showPlaybackNotice(reason || 'Skipping unavailable track');
      const outcome = playNextTrack(false);
      if (outcome === 'stopped') {
        playerActionsRef.pause();
      }
    },
    [playNextTrack, playerActionsRef, showPlaybackNotice]
  );

  const isLocalActive = Boolean(
    currentSong?.isLocal ||
      currentSong?.isDownloaded ||
      (currentSong && downloadedIdSet.has(currentSong.id))
  );

  const handleDownloadSong = useCallback(
    async (song: Song) => {
      if (song.isLocal && !song.isDownloaded) return;
      if (downloadedIdSet.has(song.id)) return;
      if (downloadProgressMap[song.id]?.status === 'downloading') return;

      setDownloadProgressMap((prev) => ({
        ...prev,
        [song.id]: { status: 'downloading', progress: 2 },
      }));

      try {
        const meta = await downloadSongForOffline(song, settings.downloadQuality, (pct) => {
          setDownloadProgressMap((prev) => ({
            ...prev,
            [song.id]: { status: 'downloading', progress: pct },
          }));
        });
        setDownloadedMetas((prev) => [meta, ...prev.filter((m) => m.id !== meta.id)]);
        setDownloadProgressMap((prev) => {
          const next = { ...prev };
          delete next[song.id];
          return next;
        });
        showPlaybackNotice(`Downloaded "${song.title}" for offline play`);
      } catch (err) {
        setDownloadProgressMap((prev) => ({
          ...prev,
          [song.id]: { status: 'error', progress: 0 },
        }));
        showDownloadError(formatDownloadError(err, song));
      }
    },
    [downloadedIdSet, downloadProgressMap, settings.downloadQuality, showPlaybackNotice, showDownloadError]
  );

  const handleDeleteDownload = useCallback(
    async (songId: string) => {
      await removeDownloadedSong(songId);
      setDownloadedMetas((prev) => prev.filter((m) => m.id !== songId));
      showPlaybackNotice('Download deleted');
    },
    [showPlaybackNotice]
  );

  const resolvePlayableSong = useCallback(
    (song: Song): Song => {
      if (downloadedIdSet.has(song.id)) {
        const found = downloadedSongs.find((d) => d.id === song.id);
        if (found) return found;
        return { ...song, isLocal: true, isDownloaded: true };
      }
      return song;
    },
    [downloadedIdSet, downloadedSongs]
  );

  const ytPlayer = useYouTubePlayer({
    currentSong: isLocalActive ? null : currentSong,
    nextSong:
      nextQueueSong && !nextQueueSong.isLocal && !downloadedIdSet.has(nextQueueSong.id)
        ? nextQueueSong
        : null,
    dataSaver: settings.dataSaver,
    backgroundPlay: settings.backgroundPlay,
    onEnded: handleEnded,
    onSkipUnplayable: handleSkipUnplayable,
  });

  const localPlayer = useLocalAudioPlayer({
    currentSong: isLocalActive ? currentSong : null,
    onEnded: handleEnded,
  });

  const activePlayer = isLocalActive ? localPlayer : ytPlayer;

  playerActionsRef.seekTo = activePlayer.seekTo;
  playerActionsRef.play = activePlayer.play;
  playerActionsRef.pause = activePlayer.pause;
  playerActionsRef.togglePlay = activePlayer.togglePlay;
  playerActionsRef.setVolume = activePlayer.setVolume;
  playerActionsRef.volume = activePlayer.volume;
  playerActionsRef.currentTime = activePlayer.currentTime;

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

  const vibrationLevelRef = useRef(settings.vibrationLevel);
  vibrationLevelRef.current = settings.vibrationLevel;

  const activateSongEngine = useCallback(
    (song: Song) => {
      if (song.isLocal || song.isDownloaded || downloadedIdSet.has(song.id)) {
        ytPlayer.pause();
      } else {
        localPlayer.pause();
        ytPlayer.activateSongWithSound(song);
      }
    },
    [ytPlayer.pause, ytPlayer.activateSongWithSound, localPlayer.pause, downloadedIdSet]
  );

  const handleTogglePlayWithHaptic = useCallback(() => {
    triggerVibration(vibrationLevelRef.current);
    playerActionsRef.togglePlay();
  }, [playerActionsRef]);

  const handlePlayOrToggleSong = useCallback(
    (song: Song, nextQueue: Song[]) => {
      triggerVibration(vibrationLevelRef.current);
      if (currentSong?.id === song.id) {
        playerActionsRef.togglePlay();
        return;
      }
      const playable = resolvePlayableSong(song);
      const playableQueue = nextQueue.map(resolvePlayableSong);
      setSongChangeDirection('next');
      activateSongEngine(playable);
      handlePlaySong(playable, playableQueue);
    },
    [currentSong?.id, handlePlaySong, playerActionsRef, activateSongEngine, resolvePlayableSong]
  );

  const handleShufflePlayList = useCallback(
    (songs: Song[]) => {
      if (songs.length === 0) return;
      triggerVibration(vibrationLevelRef.current);
      const shuffled = [...songs].sort(() => Math.random() - 0.5);
      setShuffle(true);
      setSongChangeDirection('next');
      activateSongEngine(shuffled[0]);
      handlePlaySong(shuffled[0], shuffled);
    },
    [activateSongEngine, handlePlaySong]
  );

  const handlePrevTrack = useCallback(() => {
    if (!currentSong || queue.length === 0) return;
    triggerVibration(vibrationLevelRef.current);
    if (playerActionsRef.currentTime > 3) {
      playerActionsRef.seekTo(0);
      return;
    }
    const idx = queue.findIndex((item) => item.id === currentSong.id);
    const prevIdx = idx <= 0 ? queue.length - 1 : idx - 1;
    const prevSong = queue[prevIdx];
    setSongChangeDirection('prev');
    activateSongEngine(prevSong);
    recordRecentPlay(prevSong);
    setCurrentSong(prevSong);
  }, [currentSong, queue, playerActionsRef, activateSongEngine, recordRecentPlay]);

  const handleNextTrackManual = useCallback(() => {
    const idx = currentSong ? queue.findIndex((item) => item.id === currentSong.id) : -1;
    if (queue.length === 0) return;
    triggerVibration(vibrationLevelRef.current);
    let target: Song;
    if (shuffle && queue.length > 1) {
      const candidates = queue.filter((item) => item.id !== currentSong?.id);
      target = candidates[Math.floor(Math.random() * candidates.length)];
    } else {
      const nextIdx = idx + 1 >= queue.length ? 0 : idx + 1;
      target = queue[nextIdx];
    }
    setSongChangeDirection('next');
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

  // Sync current song metadata & playing state to native Android MediaPlaybackService
  const roundedDuration = Math.round(activePlayer.duration || currentSong?.duration || 0);
  useEffect(() => {
    if (!currentSong) {
      stopNativeMediaService();
      return;
    }
    syncNativeMediaState({
      title: currentSong.title,
      artist: currentSong.artist,
      thumbnailUrl: currentSong.thumbnail || currentSong.fallbackCover || '',
      isPlaying: activePlayer.isPlaying,
      durationSec: roundedDuration,
      positionSec: playerActionsRef.currentTime,
    });
  }, [currentSong?.id, currentSong?.title, currentSong?.artist, currentSong?.thumbnail, activePlayer.isPlaying, roundedDuration, playerActionsRef]);

  // Ask Android 13+ notification permission nicely on first play
  useEffect(() => {
    if (!currentSong || !activePlayer.isPlaying || !isNativeAndroid()) return;
    try {
      if (window.localStorage.getItem(STORAGE_KEYS.notifPermissionAsked) === '1') return;
    } catch {
      return;
    }
    if (!needsNativeNotifPermission()) return;
    setShowNotifPrompt(true);
  }, [currentSong?.id, activePlayer.isPlaying]);

  // Register native notification / lock-screen / earphone button command bridge
  const nativeHandlersRef = useRef({
    onPlay: () => {},
    onPause: () => {},
    onToggle: () => {},
    onNext: () => {},
    onPrev: () => {},
    onSeek: (_sec: number) => {},
    onEnsurePlay: () => {},
  });
  nativeHandlersRef.current = {
    onPlay: activePlayer.play,
    onPause: activePlayer.pause,
    onToggle: activePlayer.togglePlay,
    onNext: handleNextTrackManual,
    onPrev: handlePrevTrack,
    onSeek: activePlayer.seekTo,
    onEnsurePlay: ytPlayer.ensurePlay,
  };

  useEffect(() => {
    return registerNativeCommandHandler((action, seekPositionMs) => {
      const h = nativeHandlersRef.current;
      if (action === 'play') h.onPlay();
      else if (action === 'pause' || action === 'stop') h.onPause();
      else if (action === 'toggle') h.onToggle();
      else if (action === 'next') h.onNext();
      else if (action === 'prev') h.onPrev();
      else if (action === 'seek' && typeof seekPositionMs === 'number' && seekPositionMs >= 0) {
        h.onSeek(seekPositionMs / 1000);
      } else if (action === 'ensurePlay') h.onEnsurePlay();
    });
  }, []);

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
      setLikedSongs((prev) => {
        const exists = prev.some((item) => item.id === song.id);
        if (!exists) {
          triggerVibration(vibrationLevelRef.current);
          return [song, ...prev];
        }
        return prev.filter((item) => item.id !== song.id);
      });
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
      triggerVibration(vibrationLevelRef.current);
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
          if (!exists) {
            triggerVibration(vibrationLevelRef.current);
          }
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
    triggerVibration(vibrationLevelRef.current);
    const theme = getThemePreset(presetId);
    setDynamicAccent(null);
    setSettings((prev) => ({
      ...prev,
      themePreset: theme.id,
      seasonalTheme: 'none',
      gradientEnabled: false,
      accentColor: theme.accentColor,
      dynamicColor: false,
      themeMode: theme.themeMode,
      logoGlowColor: theme.logoGlowColor,
      bgDarkness: theme.bgDarkness,
      borderGlow: theme.borderGlow,
      glassOpacity: theme.glassOpacity,
      cornerRadius: theme.cornerRadius ?? 26,
      bgMode: prev.bgMode === 'photo' ? 'gradient' : prev.bgMode,
      customHomeLayout: false,
      customMiniPlayerLayout: false,
      customFullPlayerLayout: false,
      customNavLayout: false,
      customBackgroundOverride: false,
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
    const prev = activeTabRef.current;
    if (prev !== 'search') {
      tabHistoryRef.current.push(prev);
      if (tabHistoryRef.current.length > 20) tabHistoryRef.current.shift();
    }
    setActiveMood(null);
    setShowEqualizer(false);
    setShowCustomize(false);
    setSearchSeed(query);
    setActiveTab('search');
  }, []);

  const handleManualUpdateCheck = useCallback(async () => {
    const result = await checkForAppUpdate({ manual: true });
    if ((result.status === 'update' || result.status === 'force') && result.manifest) {
      setUpdatePrompt({
        manifest: result.manifest,
        force: result.status === 'force',
      });
    } else if (result.status === 'latest') {
      showPlaybackNotice('You are on the latest version');
    }
    return result.status;
  }, [showPlaybackNotice]);

  const handleTabChange = useCallback((tab: TabId) => {
    triggerVibration(vibrationLevelRef.current);
    const prev = activeTabRef.current;
    if (tab !== prev) {
      tabHistoryRef.current.push(prev);
      if (tabHistoryRef.current.length > 20) tabHistoryRef.current.shift();
    }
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
    <div
      className="relative min-h-full w-full overflow-x-hidden transition-colors duration-500"
      style={{ backgroundColor: 'var(--bg)' }}
    >
      {/* Single persistent YouTube IFrame Player mount (sized >=240px so WebView won't throttle it) */}
      <div
        ref={ytPlayer.containerRef}
        className="pointer-events-none fixed bottom-0 left-0 z-0 h-[240px] w-[240px] overflow-hidden opacity-[0.01]"
        aria-hidden="true"
      />

      {/* Full-bleed desktop ambience */}
      {isAmoledTheme ? (
        <div
          className="pointer-events-none fixed inset-0"
          style={{ backgroundColor: '#000000' }}
          aria-hidden="true"
        />
      ) : isHudTheme ? (
        <div
          className="hud-grid-bg pointer-events-none fixed inset-0"
          style={{ backgroundColor: '#050A12' }}
          aria-hidden="true"
        />
      ) : settings.themeMode === 'dark' ? (
        <div className="pointer-events-none fixed inset-0 overflow-hidden">
          <img
            src={settings.backgroundImage || DEFAULT_WALLPAPER}
            alt=""
            className="h-full w-full scale-110 object-cover blur-[38px] brightness-[0.36] saturate-125"
          />
          <div
            className="absolute inset-0 opacity-65 transition-colors duration-500"
            style={{ backgroundColor: 'var(--bg)' }}
          />
        </div>
      ) : (
        <div
          className="pointer-events-none fixed inset-0 transition-colors duration-500"
          style={{ backgroundColor: 'var(--bg)' }}
        />
      )}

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
              getDownloadState={getDownloadState}
              onDownloadSong={handleDownloadSong}
            />
          ) : (
            <div key={activeTab} className={transitionClass}>
              {activeTab === 'home' && (
                <HomeScreen
                  sections={homeSections}
                  isLoadingSections={isReloadingHome}
                  homeNotice={homeNotice}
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
                  activeAppIconUrl={activeAppIconUrl}
                  downloadedSongs={downloadedSongs}
                  downloadsStorageText={downloadsStorageText}
                  getDownloadState={getDownloadState}
                  onDownloadSong={handleDownloadSong}
                  onDeleteDownload={handleDeleteDownload}
                  onShufflePlay={handleShufflePlayList}
                  onPlaySong={handlePlayOrToggleSong}
                  onToggleLike={handleToggleLike}
                  onOpenPlaylistPicker={(song) => setPickerSong(song)}
                  onOpenSearchCategory={handleOpenSearchCategory}
                  onOpenMood={(mood) => setActiveMood(mood)}
                  onOpenCustomize={() => setShowCustomize(true)}
                  isHudTheme={useHudHomeLayout}
                  isAmoledTheme={useAmoledHomeLayout}
                />
              )}

              {activeTab === 'search' && (
                <SearchScreen
                  musicSource={settings.musicSource}
                  initialQuery={searchSeed}
                  onClearInitialQuery={() => setSearchSeed('')}
                  currentSong={currentSong}
                  isPlaying={activePlayer.isPlaying}
                  likedSongIds={likedSongIds}
                  onPlaySong={handlePlayOrToggleSong}
                  onToggleLike={handleToggleLike}
                  onOpenPlaylistPicker={(song) => setPickerSong(song)}
                  getDownloadState={getDownloadState}
                  onDownloadSong={handleDownloadSong}
                  isHudTheme={isHudTheme}
                  isAmoledTheme={isAmoledTheme}
                />
              )}

              {activeTab === 'library' && (
                <LibraryScreen
                  likedSongs={likedSongs}
                  downloadedSongs={downloadedSongs}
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
                  getDownloadState={getDownloadState}
                  onDownloadSong={handleDownloadSong}
                  isHudTheme={isHudTheme}
                  isAmoledTheme={isAmoledTheme}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsScreen
                  settings={settings}
                  effectiveAccentColor={effectiveAccentColor}
                  recentCount={recentSongs.length}
                  isReloadingHome={isReloadingHome}
                  downloadsStorageText={downloadsStorageText}
                  onUpdate={handleUpdateSettings}
                  onReset={handleResetSettings}
                  onOpenEqualizer={() => setShowEqualizer(true)}
                  onClearHistory={handleClearHistory}
                  onOpenCustomize={() => setShowCustomize(true)}
                  onCheckForUpdates={handleManualUpdateCheck}
                  onMusicSourceChange={(source) =>
                    loadHomeForSource(source, { forceRefresh: true })
                  }
                  onYouTubeKeySaved={(key) =>
                    loadHomeForSource(settings.musicSource, {
                      overrideKey: key,
                      forceRefresh: true,
                    })
                  }
                  onYouTubeKeyRemoved={() =>
                    loadHomeForSource(settings.musicSource, { forceRefresh: true })
                  }
                  isHudTheme={isHudTheme}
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
          songChangeAnimation={settings.songChangeAnimation}
          songChangeDirection={songChangeDirection}
          onOpen={() => setFullPlayerOpen(true)}
          onTogglePlay={handleTogglePlayWithHaptic}
          onNext={handleNextTrackManual}
          onPrev={handlePrevTrack}
          isHudTheme={useHudMiniLayout}
          isAmoledTheme={useAmoledMiniLayout}
          isDocked={useAmoledMiniLayout && isMiniDocked}
        />
      )}

      {/* Customizable bottom navigation bar (hidden while full player is open) */}
      {!fullPlayerOpen && (
        <BottomNav
          activeTab={activeTab}
          navStyle={settings.navStyle}
          navScale={settings.navScale}
          onChange={handleTabChange}
          isHudTheme={useHudNavLayout}
          isAmoledTheme={useAmoledNavLayout}
          isDockedMini={Boolean(useAmoledMiniLayout && currentSong && isMiniDocked)}
          onOpenPodcast={() => {
            triggerVibration(vibrationLevelRef.current);
            const prev = activeTabRef.current;
            if (prev !== 'search') {
              tabHistoryRef.current.push(prev);
              if (tabHistoryRef.current.length > 20) tabHistoryRef.current.shift();
            }
            setActiveMood(null);
            setShowEqualizer(false);
            setShowCustomize(false);
            setSearchSeed('Podcast');
            setActiveTab('search');
          }}
        />
      )}

      {/* Full-screen player overlay */}
      {currentSong && fullPlayerOpen && useAmoledFullLayout && (
        <AmoledPureFullPlayer
          song={currentSong}
          queue={queue}
          isPlaying={activePlayer.isPlaying}
          currentTime={activePlayer.currentTime}
          duration={activePlayer.duration}
          shuffle={shuffle}
          repeat={repeat}
          isLiked={likedSongIds.includes(currentSong.id)}
          sleepTimer={sleepTimer}
          sleepRemainingSec={sleepRemainingSec}
          downloadState={getDownloadState(currentSong.id)}
          isOfflineSong={isLocalActive}
          onClose={() => setFullPlayerOpen(false)}
          onTogglePlay={handleTogglePlayWithHaptic}
          onPrev={handlePrevTrack}
          onNext={handleNextTrackManual}
          onSeek={activePlayer.seekTo}
          onToggleShuffle={() => setShuffle((prev) => !prev)}
          onCycleRepeat={handleCycleRepeat}
          onToggleLike={() => handleToggleLike(currentSong)}
          onOpenPlaylistPicker={() => setPickerSong(currentSong)}
          onSelectFromQueue={(song) => {
            triggerVibration(vibrationLevelRef.current);
            setSongChangeDirection('next');
            activateSongEngine(song);
            recordRecentPlay(song);
            setCurrentSong(song);
          }}
          onReorderQueue={(nextQueue) => setQueue(nextQueue)}
          onClearQueue={() => setQueue(currentSong ? [currentSong] : [])}
          onSelectSleepTimer={handleSelectSleepTimer}
          onOpenEqualizer={() => setShowEqualizer(true)}
          onViewArtist={(artist) => handleOpenSearchCategory(artist)}
          onStartRadio={(song) => handleOpenSearchCategory(`${song.artist} mix`)}
          onDownloadSong={handleDownloadSong}
          onRemoveDownload={handleDeleteDownload}
        />
      )}

      {currentSong && fullPlayerOpen && !useAmoledFullLayout && (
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
          songChangeAnimation={settings.songChangeAnimation}
          songChangeDirection={songChangeDirection}
          onClose={() => setFullPlayerOpen(false)}
          onTogglePlay={handleTogglePlayWithHaptic}
          onPrev={handlePrevTrack}
          onNext={handleNextTrackManual}
          onSeek={activePlayer.seekTo}
          onToggleShuffle={() => setShuffle((prev) => !prev)}
          onCycleRepeat={handleCycleRepeat}
          onToggleLike={() => handleToggleLike(currentSong)}
          onOpenPlaylistPicker={() => setPickerSong(currentSong)}
          onSelectFromQueue={(song) => {
            triggerVibration(vibrationLevelRef.current);
            setSongChangeDirection('next');
            activateSongEngine(song);
            recordRecentPlay(song);
            setCurrentSong(song);
          }}
          onVolumeChange={activePlayer.setVolume}
          onToggleMute={activePlayer.toggleMute}
          onSelectSleepTimer={handleSelectSleepTimer}
          onChangePlayerStyle={(style) => handleUpdateSettings({ playerStyle: style })}
          onOpenEqualizer={() => setShowEqualizer(true)}
          isOfflineSong={isLocalActive}
          downloadState={getDownloadState(currentSong.id)}
          onDownloadSong={handleDownloadSong}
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

      {/* Floating playback notice when an unavailable track is auto-skipped */}
      {playbackNotice && (
        <div
          role="status"
          className="pointer-events-none fixed top-[max(16px,env(safe-area-inset-top))] right-4 left-4 z-50 flex justify-center"
        >
          <div className="liquid-glass-strong rounded-full border border-white/25 px-4 py-2 text-xs font-semibold text-white shadow-xl">
            {playbackNotice}
          </div>
        </div>
      )}

      {/* Detailed download error glass bar just above the bottom navigation bar */}
      {downloadErrorInfo && (
        <div
          role="alert"
          aria-live="assertive"
          className={`pointer-events-none fixed inset-x-0 z-[120] mx-auto flex w-full max-w-[430px] justify-center px-3 ${
            fullPlayerOpen
              ? 'bottom-[max(20px,env(safe-area-inset-bottom))]'
              : currentSong
              ? 'bottom-[calc(max(14px,env(safe-area-inset-bottom))+144px)]'
              : 'bottom-[calc(max(14px,env(safe-area-inset-bottom))+76px)]'
          }`}
        >
          <div className="pointer-events-auto flex w-full flex-col gap-2 rounded-2xl border border-rose-400/35 bg-black/80 px-3.5 py-2.5 text-white shadow-2xl backdrop-blur-xl">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-rose-300">
                  Error: {downloadErrorInfo.code}
                </p>
                <p className="break-words text-[11px] leading-snug text-white/95">
                  {downloadErrorInfo.message}
                </p>
              </div>
              <button
                type="button"
                onClick={dismissDownloadError}
                aria-label="Close error"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-bold text-white/80 hover:bg-white/20"
              >
                ×
              </button>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleCopyDownloadError}
                className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[10.5px] font-semibold text-white transition active:scale-95"
              >
                {downloadErrorCopied ? 'Copied!' : 'Copy Error'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subtle double-back exit confirmation toast on Home */}
      {exitToastVisible && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 bottom-[calc(max(14px,env(safe-area-inset-bottom))+82px)] z-[130] mx-auto flex w-full max-w-[430px] justify-center px-4"
        >
          <div className="rounded-full border border-white/15 bg-black/75 px-4 py-2 text-xs font-medium text-white shadow-xl backdrop-blur-xl">
            Press back again to exit
          </div>
        </div>
      )}

      {/* Optional or force app update popup */}
      {updatePrompt && (
        <UpdateModal
          manifest={updatePrompt.manifest}
          force={updatePrompt.force}
          iconUrl={activeAppIconUrl}
          logoStyle={settings.logoStyle}
          logoAnimation={settings.logoAnimation}
          glowColor={settings.logoGlowColor || effectiveAccentColor}
          onLater={() => {
            if (updatePrompt.force) return;
            dismissUpdateFor24Hours();
            setUpdatePrompt(null);
          }}
        />
      )}

      {/* First-play Android notification permission prompt */}
      {showNotifPrompt && (
        <NotificationPermissionSheet
          onAllow={() => {
            try {
              window.localStorage.setItem(STORAGE_KEYS.notifPermissionAsked, '1');
            } catch {
              // Ignore
            }
            setShowNotifPrompt(false);
            requestNativeNotifPermission();
          }}
          onDismiss={() => {
            try {
              window.localStorage.setItem(STORAGE_KEYS.notifPermissionAsked, '1');
            } catch {
              // Ignore
            }
            setShowNotifPrompt(false);
          }}
        />
      )}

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
              iconUrl={activeAppIconUrl}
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
