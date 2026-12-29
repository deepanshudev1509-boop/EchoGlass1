import type { AppSettings, EqBands, EqPresetKey } from './types';

/**
 * =========================================================================
 *  YOUTUBE DATA API v3 KEY
 *  Paste your YouTube Data API v3 key below to enable live YouTube search.
 *  You can also save your key directly inside Customize -> YouTube API Key.
 * =========================================================================
 */
export const YOUTUBE_API_KEY = '';

export const DEFAULT_WALLPAPER = '/src/assets/images/echoglass_wallpaper_1798534050292.jpg';

export const CATEGORY_COVERS = {
  trending: '/src/assets/images/cover_trending_1798534049689.jpg',
  bollywood: '/src/assets/images/cover_bollywood_1798534050201.jpg',
  haryanvi: '/src/assets/images/cover_haryanvi_1798534051980.jpg',
  punjabi: '/src/assets/images/cover_punjabi_1798534052407.jpg',
  english: '/src/assets/images/cover_english_1798534051114.jpg',
} as const;

export const ACCENT_PRESETS = [
  { name: 'Emerald', value: '#34d399' },
  { name: 'Sky', value: '#38bdf8' },
  { name: 'Rose', value: '#fb7185' },
  { name: 'Amber', value: '#fbbf24' },
  { name: 'Coral', value: '#fb923c' },
  { name: 'Purple', value: '#c084fc' },
  { name: 'Cyan', value: '#22d3ee' },
  { name: 'Silver', value: '#e2e8f0' },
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
  borderGlow: 38,
  cornerRadius: 26,
  shadowStrength: 38,
  accentColor: '#34d399',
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
  logoGlowColor: '#34d399',
  animSpeed: 'normal',
  pageTransition: 'fade',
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
} as const;

/** Returns the YouTube API key saved in localStorage, falling back to YOUTUBE_API_KEY above. */
export function getActiveYouTubeApiKey(): string {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEYS.youtubeApiKey)?.trim();
    if (saved) return saved;
  } catch {
    // Ignore storage access errors
  }
  return YOUTUBE_API_KEY.trim();
}
