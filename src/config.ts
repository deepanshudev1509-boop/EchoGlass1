import type { AppSettings, EqBands, EqPresetKey, HomeSectionConfig } from './types';

/**
 * =========================================================================
 *  YOUTUBE DATA API v3 KEY
 *  Paste your YouTube Data API v3 key below to enable live YouTube search.
 *  You can also save your key directly inside Settings -> YouTube API Key.
 * =========================================================================
 */
export const YOUTUBE_API_KEY = '';

export const APP_ICON_URL = '/icons/icon-512x512.png';
export const DEFAULT_WALLPAPER = '/src/assets/images/echoglass_wallpaper_1798534050292.jpg';

export const CATEGORY_COVERS = {
  trending: '/src/assets/images/cover_trending_1798534049689.jpg',
  bollywood: '/src/assets/images/cover_bollywood_1798534050201.jpg',
  haryanvi: '/src/assets/images/cover_haryanvi_1798534051980.jpg',
  punjabi: '/src/assets/images/cover_punjabi_1798534052407.jpg',
  english: '/src/assets/images/cover_english_1798534051114.jpg',
} as const;

export const DEFAULT_HOME_SECTIONS: HomeSectionConfig[] = [
  { id: 'recent', label: 'Recently Played', visible: true },
  { id: 'mood', label: 'Mood', visible: true },
  { id: 'trending', label: 'Trending', visible: true },
  { id: 'bollywood', label: 'Bollywood', visible: true },
  { id: 'haryanvi', label: 'Haryanvi', visible: true },
  { id: 'punjabi', label: 'Punjabi', visible: true },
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

  dataSaver: true,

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

export function getActiveYouTubeApiKey(): string {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEYS.youtubeApiKey)?.trim();
    if (saved) return saved;
  } catch {
    // Ignore
  }
  return YOUTUBE_API_KEY.trim();
}
