export type SectionKey =
  | 'new_releases'
  | 'trending'
  | 'bollywood'
  | 'haryanvi'
  | 'punjabi'
  | 'english'
  | 'phonk';

export type HomeSectionId =
  | 'downloads'
  | 'recent'
  | 'mood'
  | 'new_releases'
  | 'trending'
  | 'bollywood'
  | 'haryanvi'
  | 'punjabi'
  | 'phonk'
  | 'english'
  | 'top50';

export type MoodKey =
  | 'sad'
  | 'party'
  | 'workout'
  | 'chill'
  | 'romantic'
  | 'focus'
  | 'drive';

export interface Song {
  id: string; // YouTube Video ID or local-... IndexedDB ID
  title: string;
  artist: string;
  album?: string;
  section: SectionKey | 'search' | 'local';
  duration: number; // seconds
  thumbnail: string;
  fallbackCover: string;
  plays?: string;
  isLocal?: boolean;
  isDownloaded?: boolean;
  fileName?: string;
  sizeBytes?: number;
  mimeType?: string;
  addedAt?: number;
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
  | 'golden-luxury'
  | 'synthwave'
  | 'matrix'
  | 'dracula'
  | 'nord'
  | 'sakura'
  | 'sunset'
  | 'ocean'
  | 'gameboy'
  | 'cyberpunk-hud'
  | 'amoled-pure';

export type SeasonalThemeId =
  | 'none'
  | 'diwali'
  | 'holi'
  | 'christmas'
  | 'independence'
  | 'valentine'
  | 'monsoon';

export type BackgroundMode =
  | 'gradient'
  | 'photo'
  | 'cover-blur'
  | 'animated-gradient'
  | 'stars'
  | 'snow'
  | 'bubbles'
  | 'rain'
  | 'confetti'
  | 'diyas'
  | 'hearts';

export type FontStyleId = 'iphone' | 'modern' | 'serif' | 'gaming' | 'handwritten';
export type NavStyleId = 'floating-pill' | 'floating-circle' | 'full-bar' | 'minimal-dots';
export type PlayerStyle = 'big' | 'round' | 'full-cover' | 'vinyl' | 'cassette' | 'glass-card';
export type MiniPlayerStyle = 'floating-glass' | 'bottom-bar' | 'circle-bubble';
export type VisualizerStyle =
  | 'bars'
  | 'wave'
  | 'circle'
  | 'radial'
  | 'mirror'
  | 'matrix'
  | 'peaks'
  | 'dna'
  | 'aurora'
  | 'particles'
  | 'horizon'
  | 'heartbeat'
  | 'pillars'
  | 'orbit'
  | 'flame'
  | 'none';
export type GreetingStyle = 'classic' | 'minimal' | 'poetic' | 'time-emoji';
export type AnimationSpeed = 'slow' | 'normal' | 'fast';
export type PageTransitionStyle = 'fade' | 'slide' | 'zoom';
export type VibrationLevel = 'off' | 'light' | 'medium' | 'strong';
export type SongChangeAnimation = 'slide' | 'flip' | 'zoom' | 'fade';

// Part 2 types
export type HomeCardStyle = 'big-cards' | 'small-cards' | 'list-view' | 'grid-view';
export type LogoStyle = 'neon-icon' | 'wave-circle' | 'music-note' | 'headphone' | 'letter-e';
export type LogoAnimation = 'pulse' | 'rotate-slow' | 'wave-move' | 'none';
export type BorderStyle = 'normal' | 'glowing' | 'rainbow' | 'golden-shine' | 'neon-pulse';
export type LyricsHighlightStyle = 'glow' | 'pill' | 'big-bold';
export type LyricsAlign = 'center' | 'left';
export type PlayButtonShape = 'circle' | 'rounded-square' | 'glass-bubble';
export type ProgressBarStyle = 'thin' | 'thick-glass' | 'waveform' | 'dots';
export type ProfileFrame = 'gold-ring' | 'neon-ring' | 'glass-ring' | 'none';
export type SplashAnimation = 'zoom-in' | 'wave-ripple' | 'fade-glow';
export type IconStyle = 'outline' | 'bold' | 'neon-glow' | 'minimal-thin';
export type DownloadQuality = 'normal' | 'high';
export type AppIconPackId =
  | 'classic-blue'
  | 'neon-gaming'
  | 'golden-royal'
  | 'pink-dream'
  | 'purple-galaxy'
  | 'green-forest'
  | 'red-fire'
  | 'orange-sunset'
  | 'cyan-ice'
  | 'black-amoled'
  | 'white-minimal'
  | 'rainbow-party'
  | 'music-note'
  | 'headphone'
  | 'vinyl-disc'
  | 'cassette'
  | 'guitar'
  | 'mic'
  | 'dj-disc'
  | 'heart-music'
  | 'star-glow'
  | 'crown-royal'
  | 'diamond'
  | 'flame'
  | 'my-photo';

export interface HomeSectionConfig {
  id: HomeSectionId;
  label: string;
  visible: boolean;
}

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
  // Core appearance (Part 1)
  themePreset: ThemePresetId;
  backgroundImage: string | null;
  bgMode: BackgroundMode;
  bgBlur: number;
  bgDarkness: number;
  glassOpacity: number;
  blurAmount: number;
  borderGlow: number;
  cornerRadius: number;
  shadowStrength: number;
  accentColor: string;
  dynamicColor: boolean;
  themeMode: ThemeMode;

  // Typography (Part 1)
  fontStyle: FontStyleId;
  fontSizeScale: number;

  // Navigation & players (Part 1)
  navStyle: NavStyleId;
  navScale: number;
  playerStyle: PlayerStyle;
  miniPlayerStyle: MiniPlayerStyle;
  visualizerStyle: VisualizerStyle;

  // Personal touch (Part 1)
  userName: string;
  profilePhoto: string | null;
  greetingStyle: GreetingStyle;
  splashText: string;
  logoGlowColor: string;

  // Motion (Part 1)
  animSpeed: AnimationSpeed;
  pageTransition: PageTransitionStyle;
  vibrationLevel: VibrationLevel;
  songChangeAnimation: SongChangeAnimation;

  // Part 2: Home Layout
  homeSections: HomeSectionConfig[];
  homeCardStyle: HomeCardStyle;
  homeCardScale: number; // 0.85 to 1.18

  // Part 2: Logo & Name Customize
  appDisplayName: string;
  logoStyle: LogoStyle;
  logoSize: number; // 32 to 54
  logoAnimation: LogoAnimation;

  // Part 2: Double Color Gradient
  gradientEnabled: boolean;
  gradientColor1: string;
  gradientColor2: string;
  gradientAnimated: boolean;

  // Part 2: Border Animation
  borderStyle: BorderStyle;
  borderThickness: number; // 1 to 3.5 px

  // Part 2: Lyrics Customize
  lyricsFontSize: number; // 14 to 28 px
  lyricsColor: string;
  lyricsHighlightColor: string;
  lyricsHighlightStyle: LyricsHighlightStyle;
  lyricsAlign: LyricsAlign;

  // Part 2: Button & Slider Style
  playButtonShape: PlayButtonShape;
  playButtonSize: number; // 56 to 80 px
  progressBarStyle: ProgressBarStyle;

  // Part 2: Seasonal Themes
  seasonalTheme: SeasonalThemeId;

  // Part 2: Profile Customize
  profileBanner: string | null;
  profileFrame: ProfileFrame;
  userNameFont: FontStyleId;
  userNameColor: string;
  totalSongsPlayed: number;

  // Part 2: Splash Screen
  splashEnabled: boolean;
  splashAnimation: SplashAnimation;

  // Part 2: Icon Pack
  iconStyle: IconStyle;
  iconScale: number; // 0.85 to 1.2

  // Music source selection
  musicSource: MusicSource;

  // Playback quality & background play
  dataSaver: boolean;
  backgroundPlay: boolean;
  downloadQuality: DownloadQuality;

  // App Home Screen Icon Pack (25 packs)
  appIconPack: AppIconPackId;
  customAppIcon: string | null;

  // All-theme layout overrides (lets HUD / AMOLED themes use any custom layout)
  customHomeLayout?: boolean;
  customMiniPlayerLayout?: boolean;
  customFullPlayerLayout?: boolean;
  customNavLayout?: boolean;
  customBackgroundOverride?: boolean;

  // Audio FX
  equalizer: EqSettings;
}

export type MusicSource = 'ytmusic' | 'standard';

export interface LyricLine {
  time: number;
  text: string;
}

export interface LyricsResult {
  synced: LyricLine[];
  plain: string | null;
  source: 'lrclib' | 'none';
}
