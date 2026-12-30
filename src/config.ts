import type { AppSettings, EqBands, EqPresetKey, HomeSectionConfig } from './types';

/**
 * =========================================================================
 *  YOUTUBE DATA API v3 KEY
 *  Paste your YouTube Data API v3 key below to enable live YouTube search.
 *  You can also save your key directly inside Settings -> YouTube API Key.
 * =========================================================================
 */
export const YOUTUBE_API_KEY = '';

/**
 * Optional GitHub raw URL for a songs.json file used as fallback for Latest Songs
 * when YouTube Music InnerTube is unavailable (e.g. https://raw.githubusercontent.com/user/repo/main/songs.json).
 */
export const GITHUB_SONGS_JSON_URL = '';

/**
 * =========================================================================
 *  DEVELOPER UPI ID (Support the Developer)
 * =========================================================================
 */
export const DEVELOPER_UPI_ID = '8619294580@ybl';
export const DEVELOPER_QR_IMAGE_URL = '/assets/aistudio/IMG-20261027-WA0029_32baa2d1.jpg';

/**
 * =========================================================================
 *  APP VERSION & UPDATE CHECK
 * =========================================================================
 */
export const APP_VERSION = '1.0.0';
export const VERSION_CHECK_URL =
  'https://raw.githubusercontent.com/deepanshudev1509-boop/EchoGlass1/main/version.json';

/**
 * =========================================================================
 *  VERCEL API BASE URL (Required for Capacitor Android APK)
 *  Paste your deployed Vercel URL below (without trailing slash), e.g.:
 *  export const API_BASE_URL = 'https://your-echoglass-app.vercel.app';
 *  In web preview / AI Studio, relative '/api/...' is used automatically.
 * =========================================================================
 */
export const API_BASE_URL = 'PASTE_YOUR_VERCEL_URL_HERE';

export const APP_ICON_URL = '/icons/icon-512x512.png';
export const DEFAULT_WALLPAPER = '/src/assets/images/echoglass_wallpaper_1798534050292.jpg';

export const CATEGORY_COVERS = {
  new_releases: '/src/assets/images/cover_trending_1798534049689.jpg',
  trending: '/src/assets/images/cover_trending_1798534049689.jpg',
  bollywood: '/src/assets/images/cover_bollywood_1798534050201.jpg',
  haryanvi: '/src/assets/images/cover_haryanvi_1798534051980.jpg',
  punjabi: '/src/assets/images/cover_punjabi_1798534052407.jpg',
  english: '/src/assets/images/cover_english_1798534051114.jpg',
  phonk: '/src/assets/images/cover_english_1798534051114.jpg',
} as const;

export const DEFAULT_HOME_SECTIONS: HomeSectionConfig[] = [
  { id: 'recent', label: 'Recently Played', visible: true },
  { id: 'mood', label: 'Mood', visible: true },
  { id: 'new_releases', label: 'New Releases', visible: true },
  { id: 'trending', label: 'Trending in India', visible: true },
  { id: 'haryanvi', label: 'Haryanvi', visible: true },
  { id: 'punjabi', label: 'Punjabi', visible: true },
  { id: 'bollywood', label: 'Latest Hindi', visible: true },
  { id: 'phonk', label: 'Phonk', visible: true },
  { id: 'english', label: 'English', visible: true },
  { id: 'top50', label: 'Top 50', visible: true },
];

export const ACCENT_PRESETS = [
  { name: 'Cyan', value: '#22d3ee' },
  { name: 'Emerald', value: '#34d399' },
  { name: 'Purple', value: '#a855f7' },
  { name: 'Pink', value: '#f472b6' },
  { name: 'Amber', value: '#fbbf24' },
  { name: 'Coral', value: '#fb923c' },
  { name: 'Sky', value: '#38bdf8' },
  { name: 'Silver', value: '#e2e8f0' },
];

export const GRADIENT_PRESETS = [
  { name: 'Blue-Purple', c1: '#22d3ee', c2: '#a855f7' },
  { name: 'Orange-Pink', c1: '#fb923c', c2: '#ec4899' },
  { name: 'Green-Blue', c1: '#34d399', c2: '#38bdf8' },
  { name: 'Gold-Black', c1: '#fbbf24', c2: '#1f2937' },
  { name: 'Red-Black', c1: '#f43f5e', c2: '#18181b' },
];

export const EQ_PRESETS: Array<{ key: EqPresetKey; label: string; bands: EqBands; bassBoost: boolean }> = [
  { key: 'flat', label: 'Flat', bands: { bass: 0, mid: 0, treble: 0 }, bassBoost: false },
  { key: 'bass-boost', label: 'Bass Boost', bands: { bass: 9, mid: -1, treble: 2 }, bassBoost: true },
  { key: 'vocal', label: 'Vocal', bands: { bass: -2, mid: 7, treble: 4 }, bassBoost: false },
  { key: 'party', label: 'Party', bands: { bass: 8, mid: 2, treble: 7 }, bassBoost: true },
  { key: 'chill', label: 'Chill', bands: { bass: 4, mid: 3, treble: -2 }, bassBoost: false },
  { key: 'rock', label: 'Rock', bands: { bass: 6, mid: -2, treble: 8 }, bassBoost: false },
];

export const DEFAULT_SETTINGS: AppSettings = {
  themePreset: 'liquid-glass',
  backgroundImage: null,
  bgMode: 'photo',
  bgBlur: 0,
  bgDarkness: 38,
  glassOpacity: 0.24,
  blurAmount: 24,
  borderGlow: 42,
  cornerRadius: 26,
  shadowStrength: 38,
  accentColor: '#22d3ee',
  dynamicColor: true,
  themeMode: 'dark',
  fontStyle: 'modern',
  fontSizeScale: 1,
  navStyle: 'floating-pill',
  navScale: 1,
  playerStyle: 'big',
  miniPlayerStyle: 'floating-glass',
  visualizerStyle: 'bars',
  userName: '',
  profilePhoto: null,
  greetingStyle: 'classic',
  splashText: 'EchoGlass',
  logoGlowColor: '#22d3ee',
  animSpeed: 'normal',
  pageTransition: 'fade',
  vibrationLevel: 'light',
  songChangeAnimation: 'slide',

  // Part 2 defaults
  homeSections: DEFAULT_HOME_SECTIONS,
  homeCardStyle: 'big-cards',
  homeCardScale: 1,
  appDisplayName: 'EchoGlass',
  logoStyle: 'neon-icon',
  logoSize: 40,
  logoAnimation: 'pulse',
  gradientEnabled: false,
  gradientColor1: '#22d3ee',
  gradientColor2: '#a855f7',
  gradientAnimated: true,
  borderStyle: 'normal',
  borderThickness: 1,
  lyricsFontSize: 18,
  lyricsColor: 'rgba(255,255,255,0.68)',
  lyricsHighlightColor: '#22d3ee',
  lyricsHighlightStyle: 'glow',
  lyricsAlign: 'left',
  playButtonShape: 'circle',
  playButtonSize: 68,
  progressBarStyle: 'thin',
  seasonalTheme: 'none',
  profileBanner: null,
  profileFrame: 'neon-ring',
  userNameFont: 'modern',
  userNameColor: '#f8fafc',
  totalSongsPlayed: 0,
  splashEnabled: true,
  splashAnimation: 'wave-ripple',
  iconStyle: 'outline',
  iconScale: 1,

  musicSource: 'ytmusic',
  dataSaver: true,
  backgroundPlay: true,

  equalizer: {
    preset: 'flat',
    bands: { bass: 0, mid: 0, treble: 0 },
    bassBoost: false,
  },
};

export const STORAGE_KEYS = {
  likedSongs: 'echoglass_liked_songs_v1',
  playlists: 'echoglass_playlists_v1',
  settings: 'echoglass_settings_v1',
  recentSongs: 'echoglass_recent_songs_v1',
  youtubeApiKey: 'echoglass_youtube_api_key',
  ytMusicSearchCache: 'echoglass_ytm_search_cache_v1',
  ytMusicHomeCache: 'echoglass_ytm_home_cache_v1',
  updateLastCheck: 'echoglass_update_last_check_v1',
  updateDismissedAt: 'echoglass_update_dismissed_at_v1',
  notifPermissionAsked: 'echoglass_notif_prompt_asked_v1',
} as const;

/** Parses one or multiple YouTube Data API keys (comma/newline separated) for automatic rotation. */
export function parseYouTubeApiKeys(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[\s,;]+/)
        .map((k) => k.trim())
        .filter((k) => k.length >= 10)
    )
  );
}

export function getYouTubeApiKeys(overrideRaw?: string): string[] {
  const sources: string[] = [];
  if (overrideRaw && overrideRaw.trim()) {
    sources.push(...parseYouTubeApiKeys(overrideRaw));
  }
  try {
    const saved = window.localStorage.getItem(STORAGE_KEYS.youtubeApiKey)?.trim();
    if (saved) sources.push(...parseYouTubeApiKeys(saved));
  } catch {
    // Ignore
  }
  if (YOUTUBE_API_KEY.trim()) {
    sources.push(...parseYouTubeApiKeys(YOUTUBE_API_KEY));
  }
  return Array.from(new Set(sources));
}

export function getActiveYouTubeApiKey(): string {
  return getYouTubeApiKeys()[0] ?? '';
}

function isCapacitorRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (cap?.isNativePlatform?.()) return true;
  if (
    window.location.protocol === 'capacitor:' ||
    window.location.protocol === 'ionic:' ||
    window.location.protocol === 'file:'
  ) {
    return true;
  }
  return (
    window.location.hostname === 'localhost' &&
    Boolean((window as { EchoGlassNative?: unknown }).EchoGlassNative)
  );
}

/**
 * Resolves '/api/...' paths: uses relative paths in web preview/dev and
 * switches to the absolute Vercel deployment URL inside the Capacitor APK.
 */
export function getApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (!isCapacitorRuntime()) {
    return normalizedPath;
  }

  const envUrl = String(
    (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL ?? ''
  ).trim();
  const rawBase = (envUrl || API_BASE_URL || '').trim();
  if (!rawBase || rawBase.includes('PASTE_YOUR_VERCEL_URL_HERE')) {
    return normalizedPath;
  }

  const cleanBase = rawBase.replace(/\/+$/, '');
  if (!/^https?:\/\/[^\s/]+/i.test(cleanBase)) {
    return normalizedPath;
  }
  return `${cleanBase}${normalizedPath}`;
}
