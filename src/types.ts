export type SectionKey =
  | 'trending'
  | 'bollywood'
  | 'haryanvi'
  | 'punjabi'
  | 'english';

export type MoodKey =
  | 'sad'
  | 'party'
  | 'workout'
  | 'chill'
  | 'romantic'
  | 'focus'
  | 'drive';

export interface Song {
  id: string; // YouTube Video ID
  title: string;
  artist: string;
  section: SectionKey | 'search';
  duration: number; // seconds
  thumbnail: string;
  fallbackCover: string;
  plays?: string;
}

export interface CatalogSection {
  key: SectionKey;
  title: string;
  subtitle: string;
  songs: Song[];
}

export interface MoodPlaylist {
  key: MoodKey;
  title: string;
  subtitle: string;
  gradient: string;
  accent: string;
  cover: string;
  songIds: string[];
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  songIds: string[];
  createdAt: number;
}

export type ThemePresetId =
  | 'liquid-glass'
  | 'amoled-royal'
  | 'neon-gaming'
  | 'sunset-orange'
  | 'ocean-blue'
  | 'purple-dream'
  | 'rose-pink'
  | 'forest-green'
  | 'golden-luxury';

export type BackgroundMode =
  | 'gradient'
  | 'photo'
  | 'cover-blur'
  | 'animated-gradient'
  | 'stars'
  | 'snow'
  | 'bubbles';

export type FontStyleId = 'iphone' | 'modern' | 'serif' | 'gaming' | 'handwritten';
export type NavStyleId = 'floating-pill' | 'floating-circle' | 'full-bar' | 'minimal-dots';
export type PlayerStyle = 'big' | 'round' | 'full-cover' | 'vinyl' | 'cassette' | 'glass-card';
export type MiniPlayerStyle = 'floating-glass' | 'bottom-bar' | 'circle-bubble';
export type VisualizerStyle = 'bars' | 'wave' | 'circle' | 'none';
export type GreetingStyle = 'classic' | 'minimal' | 'poetic' | 'time-emoji';
export type AnimationSpeed = 'slow' | 'normal' | 'fast';
export type PageTransitionStyle = 'fade' | 'slide' | 'zoom';

export type ThemeMode = 'dark' | 'light';
export type TabId = 'home' | 'search' | 'library' | 'settings';
export type RepeatMode = 'off' | 'all' | 'one';

export type EqPresetKey = 'flat' | 'bass-boost' | 'vocal' | 'party' | 'chill' | 'rock';

export interface EqBands {
  bass: number; // -12 to +12
  mid: number; // -12 to +12
  treble: number; // -12 to +12
}

export interface EqSettings {
  preset: EqPresetKey;
  bands: EqBands;
  bassBoost: boolean;
}

export type SleepTimerOption = 'off' | '5' | '10' | '15' | '30' | '45' | '60' | 'end';

export interface AppSettings {
  // Core appearance
  themePreset: ThemePresetId;
  backgroundImage: string | null;
  bgMode: BackgroundMode;
  bgBlur: number; // 0 to 40 px
  bgDarkness: number; // 0 to 85 %
  glassOpacity: number; // 0.08 to 0.72
  blurAmount: number; // 4 to 44 px
  borderGlow: number; // 0 to 100 %
  cornerRadius: number; // 8 to 36 px
  shadowStrength: number; // 0 to 100 %
  accentColor: string;
  dynamicColor: boolean;
  themeMode: ThemeMode;

  // Typography
  fontStyle: FontStyleId;
  fontSizeScale: number; // 0.88 to 1.16

  // Navigation & players
  navStyle: NavStyleId;
  navScale: number; // 0.85 to 1.18
  playerStyle: PlayerStyle;
  miniPlayerStyle: MiniPlayerStyle;
  visualizerStyle: VisualizerStyle;

  // Personal touch
  userName: string;
  profilePhoto: string | null;
  greetingStyle: GreetingStyle;
  splashText: string;
  logoGlowColor: string;

  // Motion
  animSpeed: AnimationSpeed;
  pageTransition: PageTransitionStyle;

  // Audio FX
  equalizer: EqSettings;
}

export interface LyricLine {
  time: number; // seconds
  text: string;
}

export interface LyricsResult {
  synced: LyricLine[];
  plain: string | null;
  source: 'lrclib' | 'none';
}
