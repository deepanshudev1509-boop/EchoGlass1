import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Eye,
  EyeOff,
  GripVertical,
  ImagePlus,
  RotateCcw,
  Search,
  Shuffle,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useRef, useState } from 'react';
import {
  ACCENT_PRESETS,
  DEFAULT_WALLPAPER,
  GRADIENT_PRESETS,
} from '../config';
import { FONT_STYLES, SEASONAL_THEMES, THEME_PRESETS } from '../data/themes';
import type {
  AnimationSpeed,
  AppSettings,
  BackgroundMode,
  BorderStyle,
  GreetingStyle,
  HomeCardStyle,
  IconStyle,
  LogoAnimation,
  LogoStyle,
  LyricsAlign,
  LyricsHighlightStyle,
  MiniPlayerStyle,
  NavStyleId,
  PageTransitionStyle,
  PlayButtonShape,
  PlayerStyle,
  ProfileFrame,
  ProgressBarStyle,
  SeasonalThemeId,
  Song,
  SongChangeAnimation,
  SplashAnimation,
  ThemePresetId,
  VibrationLevel,
} from '../types';
import { buildGreeting } from '../utils/greeting';
import {
  getSongChangeAnimationClass,
  isVibrationSupported,
  triggerVibration,
} from '../utils/haptics';
import { compressImageFile } from '../utils/image';
import { AppIconPackPicker } from './AppIconPackPicker';
import { AudioVisualizer, VISUALIZER_OPTIONS } from './AudioVisualizer';
import { GlassLogo } from './GlassLogo';

interface CustomizeStudioProps {
  settings: AppSettings;
  effectiveAccentColor: string;
  currentSong: Song | null;
  isPlaying: boolean;
  onUpdate: (patch: Partial<AppSettings>) => void;
  onApplyTheme: (presetId: ThemePresetId) => void;
  onReset: () => void;
  onClose: () => void;
}

type StudioSectionId =
  | 'themes'
  | 'seasonal'
  | 'gradient'
  | 'layout'
  | 'logo'
  | 'background'
  | 'glass'
  | 'border'
  | 'fonts'
  | 'lyrics'
  | 'buttons'
  | 'nav'
  | 'player'
  | 'visualizer'
  | 'profile'
  | 'splash'
  | 'icons'
  | 'app-icon'
  | 'motion'
  | 'vibration'
  | 'song-anim';

const SECTION_KEYWORDS: Record<StudioSectionId, string> = {
  themes: 'theme preset liquid glass amoled neon sunset ocean purple rose forest golden',
  seasonal: 'seasonal festival diwali holi christmas independence valentine monsoon rain snow diya',
  gradient: 'double color gradient two colors animated blue purple orange pink green gold red',
  layout: 'home layout reorder drag hide show trending bollywood haryanvi punjabi english recent mood top 50 card style big small list grid size',
  logo: 'logo app name display wave circle music note headphone letter e glow size animation pulse rotate',
  background: 'live background photo cover blur animated gradient stars snow bubbles rain confetti darkness',
  glass: 'glass blur opacity transparency border glow corner roundness shadow strength',
  border: 'border animation normal glowing rainbow moving golden shine neon pulse thickness',
  fonts: 'font style size iphone modern serif gaming handwritten',
  lyrics: 'lyrics font size color highlight glow pill big bold align center left',
  buttons: 'play button shape circle rounded square glass bubble size progress bar thin thick waveform dots',
  nav: 'bottom nav navigation style floating pill circle full bar minimal dots size',
  player: 'full mini player style square disc cover vinyl cassette floating bar bubble',
  visualizer: 'visualizer bars wave circle radial mirror matrix peaks dna aurora particles horizon heartbeat pillars orbit flame neon sync off',
  profile: 'profile banner photo frame gold neon glass ring username font color greeting level badge beginner music lover dj king',
  splash: 'splash screen toggle on off text animation zoom wave ripple fade glow',
  icons: 'icon pack style outline bold neon glow minimal thin size',
  'app-icon': 'app icon home screen launcher 25 packs classic blue neon gaming golden royal pink dream purple galaxy green forest red fire orange sunset cyan ice black amoled white minimal rainbow party music note headphone vinyl disc cassette guitar mic dj heart star crown diamond flame my photo gallery',
  motion: 'animation speed slow normal fast page transition fade slide zoom',
  vibration: 'vibration haptic feedback off light medium strong test vibrate',
  'song-anim': 'song change animation slide flip zoom fade cover preview',
};

const STUDIO_TABS: Array<{ id: 'all' | StudioSectionId; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'app-icon', label: 'App Icon' },
  { id: 'themes', label: 'Themes' },
  { id: 'seasonal', label: 'Seasonal' },
  { id: 'gradient', label: 'Gradient' },
  { id: 'layout', label: 'Home Layout' },
  { id: 'logo', label: 'Logo & Name' },
  { id: 'background', label: 'Background' },
  { id: 'glass', label: 'Glass' },
  { id: 'border', label: 'Borders' },
  { id: 'fonts', label: 'Fonts' },
  { id: 'lyrics', label: 'Lyrics' },
  { id: 'buttons', label: 'Buttons' },
  { id: 'nav', label: 'Nav' },
  { id: 'player', label: 'Player' },
  { id: 'visualizer', label: 'Visualizer' },
  { id: 'profile', label: 'Profile' },
  { id: 'splash', label: 'Splash' },
  { id: 'icons', label: 'Icons' },
  { id: 'motion', label: 'Motion' },
  { id: 'vibration', label: 'Vibration' },
  { id: 'song-anim', label: 'Song Anim' },
];

export function getListeningLevel(count: number): { label: string; hint: string } {
  if (count >= 40) return { label: 'DJ King', hint: `${count} plays` };
  if (count >= 12) return { label: 'Music Lover', hint: `${count} plays` };
  return { label: 'Beginner', hint: `${count} plays` };
}

function StudioSlider({
  id,
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (next: number) => void;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="glass-text-primary text-xs font-semibold">
          {label}
        </label>
        <span className="glass-text-secondary text-[11px] font-medium tabular-nums">{display}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="glass-slider w-full"
        style={{
          background: `linear-gradient(to right, var(--accent-color) ${pct}%, rgba(255,255,255,0.2) ${pct}%)`,
          height: '6px',
          borderRadius: '9999px',
        }}
      />
    </div>
  );
}

export function CustomizeStudio({
  settings,
  effectiveAccentColor,
  currentSong,
  isPlaying,
  onUpdate,
  onApplyTheme,
  onReset,
  onClose,
}: CustomizeStudioProps) {
  const [tab, setTab] = useState<'all' | StudioSectionId>('all');
  const [query, setQuery] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [previewTick, setPreviewTick] = useState(0);
  const [previewDir, setPreviewDir] = useState<'next' | 'prev'>('next');
  const bgInputRef = useRef<HTMLInputElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const bannerInputRef = useRef<HTMLInputElement | null>(null);
  const canVibrate = isVibrationSupported();

  const q = query.trim().toLowerCase();
  const show = (id: StudioSectionId) => {
    if (q) {
      return SECTION_KEYWORDS[id].includes(q) || id.includes(q);
    }
    return tab === 'all' || tab === id;
  };

  const handleUploadBg = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const url = await compressImageFile(file, 1280, 0.8);
    onUpdate({
      backgroundImage: url,
      bgMode: 'photo',
      seasonalTheme: 'none',
      customBackgroundOverride: true,
    });
    e.target.value = '';
  };

  const handleUploadAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const url = await compressImageFile(file, 360, 0.82);
    onUpdate({ profilePhoto: url });
    e.target.value = '';
  };

  const handleUploadBanner = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const url = await compressImageFile(file, 1080, 0.78);
    onUpdate({ profileBanner: url });
    e.target.value = '';
  };

  const moveHomeSection = (from: number, to: number) => {
    if (from === to || to < 0 || to >= settings.homeSections.length) return;
    const copy = [...settings.homeSections];
    const [moved] = copy.splice(from, 1);
    copy.splice(to, 0, moved);
    onUpdate({ homeSections: copy, customHomeLayout: true });
  };

  const toggleHomeSectionVisible = (idx: number) => {
    const copy = settings.homeSections.map((s, i) =>
      i === idx ? { ...s, visible: !s.visible } : s
    );
    onUpdate({ homeSections: copy, customHomeLayout: true });
  };

  const handleSelectSeasonal = (id: SeasonalThemeId) => {
    triggerVibration(settings.vibrationLevel);
    const theme = SEASONAL_THEMES.find((t) => t.id === id);
    if (!theme) {
      onUpdate({ seasonalTheme: 'none' });
      return;
    }
    onUpdate({
      seasonalTheme: id,
      accentColor: theme.accent,
      dynamicColor: false,
      gradientEnabled: true,
      gradientColor1: theme.color1,
      gradientColor2: theme.color2,
      logoGlowColor: theme.accent,
    });
  };

  const handleSurpriseMe = () => {
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    const theme = pick(THEME_PRESETS);
    const gp = pick(GRADIENT_PRESETS);
    onApplyTheme(theme.id);
    onUpdate({
      seasonalTheme: 'none',
      gradientEnabled: true,
      gradientColor1: gp.c1,
      gradientColor2: gp.c2,
      gradientAnimated: true,
      bgMode: pick(['gradient', 'animated-gradient', 'stars', 'snow', 'bubbles'] as BackgroundMode[]),
      borderStyle: pick(['normal', 'glowing', 'rainbow', 'golden-shine', 'neon-pulse'] as BorderStyle[]),
      fontStyle: pick(FONT_STYLES.map((f) => f.id)),
      playerStyle: pick(['big', 'round', 'full-cover', 'vinyl', 'cassette'] as PlayerStyle[]),
      playButtonShape: pick(['circle', 'rounded-square', 'glass-bubble'] as PlayButtonShape[]),
      progressBarStyle: pick(['thin', 'thick-glass', 'waveform', 'dots'] as ProgressBarStyle[]),
      visualizerStyle: pick(
        VISUALIZER_OPTIONS.filter((o) => o.id !== 'none').map((o) => o.id)
      ),
      cornerRadius: 16 + Math.floor(Math.random() * 18),
      customHomeLayout: true,
      customMiniPlayerLayout: true,
      customFullPlayerLayout: true,
      customNavLayout: true,
      customBackgroundOverride: true,
    });
  };

  const level = getListeningLevel(settings.totalSongsPlayed);
  const seasonal = SEASONAL_THEMES.find((t) => t.id === settings.seasonalTheme);
  const previewGreeting = seasonal
    ? `${seasonal.greeting}${settings.userName.trim() ? `, ${settings.userName.trim()}` : ''}`
    : buildGreeting(settings.greetingStyle, settings.userName);

  const previewBgImg =
    settings.bgMode === 'cover-blur' && currentSong
      ? currentSong.thumbnail
      : settings.backgroundImage || DEFAULT_WALLPAPER;

  const frameStyle = (frame: ProfileFrame): React.CSSProperties => {
    if (frame === 'gold-ring') {
      return { border: '2.5px solid #fbbf24', boxShadow: '0 0 12px rgba(251,191,36,0.65)' };
    }
    if (frame === 'neon-ring') {
      return { border: '2.5px solid var(--accent-color)', boxShadow: '0 0 14px rgba(var(--accent-rgb), 0.78)' };
    }
    if (frame === 'glass-ring') {
      return { border: '2.5px solid rgba(255,255,255,0.65)', boxShadow: '0 0 10px rgba(255,255,255,0.3)' };
    }
    return {};
  };

  return (
    <div className="animate-fade-in space-y-4 pb-6">
      <header className="flex items-center justify-between gap-2 pt-2">
        <button
          type="button"
          onClick={onClose}
          className="liquid-glass-button glass-text-primary flex h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Done</span>
        </button>
        <h1 className="font-display glass-text-primary text-lg font-bold tracking-tight">
          Customize Studio
        </h1>
        <button
          type="button"
          onClick={handleSurpriseMe}
          className="accent-button flex h-10 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold"
        >
          <Shuffle className="h-3.5 w-3.5" />
          <span>Surprise</span>
        </button>
      </header>

      {/* Sticky Live Preview */}
      <div className="sticky top-2 z-20 space-y-2">
        <div
          className="liquid-glass-strong relative overflow-hidden p-3.5"
          style={{ borderRadius: `${settings.cornerRadius}px` }}
          aria-label="Live preview"
        >
          {settings.profileBanner ? (
            <img
              src={settings.profileBanner}
              alt=""
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
            />
          ) : settings.bgMode === 'photo' || settings.bgMode === 'cover-blur' ? (
            <img
              src={previewBgImg}
              alt=""
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
            />
          ) : null}

          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              {settings.profilePhoto ? (
                <img
                  src={settings.profilePhoto}
                  alt="Profile"
                  className="h-11 w-11 shrink-0 rounded-full object-cover"
                  style={frameStyle(settings.profileFrame)}
                />
              ) : (
                <GlassLogo
                  size={Math.min(44, settings.logoSize)}
                  isPlaying={isPlaying}
                  logoStyle={settings.logoStyle}
                  logoAnimation={settings.logoAnimation}
                  glowColor={settings.logoGlowColor}
                />
              )}
              <div className="min-w-0">
                <p
                  className="truncate text-[10px] font-medium"
                  style={{ color: settings.userNameColor }}
                >
                  {previewGreeting}
                </p>
                <p className="font-display glass-text-primary truncate text-sm font-bold leading-tight">
                  {settings.appDisplayName || 'EchoGlass'}
                </p>
                <p className="glass-text-secondary truncate text-[10.5px]">
                  {level.label} · {settings.homeCardStyle.replace('-', ' ')}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <AudioVisualizer style={settings.visualizerStyle} isPlaying={isPlaying} compact />
              <span
                className="h-6 w-6 rounded-full border border-white/40 shadow-md"
                style={{ background: settings.gradientEnabled ? `linear-gradient(135deg, ${settings.gradientColor1}, ${settings.gradientColor2})` : effectiveAccentColor }}
              />
            </div>
          </div>
        </div>

        {/* Search inside Customize Studio */}
        <div className="liquid-glass-strong flex items-center gap-2.5 rounded-full px-3.5 py-2">
          <Search className="glass-text-secondary h-4 w-4 shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search any customization..."
            aria-label="Search settings"
            className="glass-text-primary placeholder:glass-text-muted min-w-0 flex-1 bg-transparent text-xs focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="glass-text-secondary flex h-6 w-6 items-center justify-center rounded-full bg-white/15"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Category tabs (hidden while typing search) */}
      {!q && (
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {STUDIO_TABS.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className="shrink-0 whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-semibold transition-all active:scale-95"
                style={{
                  background: active ? 'var(--accent-gradient)' : 'rgba(255,255,255,0.08)',
                  color: active ? '#061016' : 'var(--text-primary)',
                  borderColor: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.16)',
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      )}

      {/* 0. 25 APP ICON PACKS (Home Screen & In-App Icon) */}
      {show('app-icon') && (
        <AppIconPackPicker
          activePackId={settings.appIconPack}
          customAppIcon={settings.customAppIcon}
          onApply={(packId, customPhoto) =>
            onUpdate({ appIconPack: packId, customAppIcon: customPhoto })
          }
        />
      )}

      {/* 1. THEME MODE (HUD cards with 3-color dots + Dynamic Color toggle) */}
      {show('themes') && (
        <section className="liquid-glass space-y-3.5 p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display glass-text-primary text-[15px] font-semibold uppercase tracking-wide">
                Theme Mode
              </h2>
              <p className="glass-text-muted text-[11px]">
                {THEME_PRESETS.length} styles · Saved automatically
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.dynamicColor}
              onClick={() => onUpdate({ dynamicColor: !settings.dynamicColor })}
              className="flex shrink-0 items-center gap-2 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors"
              style={{
                background: settings.dynamicColor
                  ? 'rgba(var(--accent-rgb), 0.2)'
                  : 'color-mix(in srgb, var(--text) 7%, transparent)',
                borderColor: settings.dynamicColor
                  ? 'var(--accent-color)'
                  : 'color-mix(in srgb, var(--text) 16%, transparent)',
                color: settings.dynamicColor ? 'var(--accent-color)' : 'var(--text-secondary)',
              }}
            >
              <span>Song Color: {settings.dynamicColor ? 'ON' : 'OFF'}</span>
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {THEME_PRESETS.map((preset) => {
              const active =
                !settings.dynamicColor &&
                settings.themePreset === preset.id &&
                settings.seasonalTheme === 'none';
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onApplyTheme(preset.id)}
                  aria-pressed={active}
                  className="group relative flex flex-col gap-2 rounded-2xl border p-2.5 text-left transition-all duration-200 active:scale-[0.97]"
                  style={{
                    background: active
                      ? `color-mix(in srgb, ${preset.primary} 15%, var(--surface))`
                      : 'color-mix(in srgb, var(--text) 5%, transparent)',
                    borderColor: active
                      ? preset.primary
                      : 'color-mix(in srgb, var(--text) 14%, transparent)',
                    boxShadow: active
                      ? `0 0 0 1px ${preset.primary}, 0 0 18px -2px ${preset.primary}, 0 0 28px -8px ${preset.accentColor}`
                      : 'none',
                  }}
                >
                  {/* Mini HUD preview screen */}
                  <div
                    className="relative flex h-14 w-full flex-col justify-between overflow-hidden rounded-xl border p-2"
                    style={{
                      background: preset.gradient,
                      borderColor: active
                        ? `color-mix(in srgb, ${preset.primary} 65%, transparent)`
                        : 'rgba(255,255,255,0.16)',
                    }}
                  >
                    {/* Soft accent glow in corner */}
                    <span
                      className="pointer-events-none absolute -right-4 -top-4 h-12 w-12 rounded-full opacity-55 blur-md"
                      style={{ background: preset.accentGradient ?? preset.accentColor }}
                    />
                    {/* Top row: 3 HUD color dots + active indicator */}
                    <div className="relative z-10 flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        {preset.dots.map((dot, idx) => (
                          <span
                            key={`${preset.id}-dot-${idx}`}
                            className="h-2.5 w-2.5 rounded-full border border-white/45"
                            style={{
                              backgroundColor: dot,
                              boxShadow: active && idx > 0 ? `0 0 8px ${dot}` : '0 1px 2px rgba(0,0,0,0.4)',
                            }}
                          />
                        ))}
                      </div>
                      {active && (
                        <span
                          className="h-1.5 w-4 rounded-full"
                          style={{
                            background: preset.accentGradient ?? preset.primary,
                            boxShadow: `0 0 8px ${preset.primary}`,
                          }}
                        />
                      )}
                    </div>
                    {/* Bottom row: mini player bar HUD hint */}
                    <div className="relative z-10 flex items-center justify-between gap-2">
                      <div
                        className="h-1.5 flex-1 overflow-hidden rounded-full"
                        style={{ backgroundColor: 'rgba(255,255,255,0.2)' }}
                      >
                        <div
                          className="h-full w-3/5 rounded-full"
                          style={{ background: preset.accentGradient ?? preset.primary }}
                        />
                      </div>
                      <span
                        className="h-3 w-3 shrink-0 rounded-full"
                        style={{ background: preset.primary }}
                      />
                    </div>
                  </div>

                  {/* Theme name + subtitle */}
                  <div className="flex items-center justify-between gap-1.5 px-0.5">
                    <div className="min-w-0">
                      <p
                        className="truncate text-[11px] font-bold leading-tight tracking-wide"
                        style={{
                          color: 'var(--text)',
                          fontFamily: preset.fontDisplay ?? 'inherit',
                        }}
                      >
                        {preset.name}
                      </p>
                      <p
                        className="truncate text-[9.5px] uppercase tracking-wider"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {preset.subtitle ?? (preset.themeMode === 'light' ? 'Light Mode' : 'Dark Mode')}
                      </p>
                    </div>
                    <span
                      className="h-2 w-2 shrink-0 rounded-full transition-opacity"
                      style={{
                        backgroundColor: preset.primary,
                        opacity: active ? 1 : 0.35,
                        boxShadow: active ? `0 0 8px ${preset.primary}` : 'none',
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          {(settings.themePreset === 'cyberpunk-hud' || settings.themePreset === 'amoled-pure') && (
            <div className="space-y-2 border-t border-white/10 pt-3">
              <div className="flex items-center justify-between gap-2">
                <p className="glass-text-primary text-[11.5px] font-semibold">
                  Mix &amp; Match Layouts
                </p>
                <button
                  type="button"
                  onClick={() =>
                    onUpdate({
                      customHomeLayout: false,
                      customMiniPlayerLayout: false,
                      customFullPlayerLayout: false,
                      customNavLayout: false,
                      customBackgroundOverride: false,
                    })
                  }
                  className="text-[10.5px] font-semibold"
                  style={{ color: 'var(--accent-color)' }}
                >
                  Reset Theme Default
                </button>
              </div>
              <p className="glass-text-muted text-[10.5px]">
                Keep this theme&apos;s colors while customizing any screen layout
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { key: 'customHomeLayout', label: 'Home' },
                    { key: 'customMiniPlayerLayout', label: 'Mini Player' },
                    { key: 'customFullPlayerLayout', label: 'Full Player' },
                    { key: 'customNavLayout', label: 'Bottom Nav' },
                    { key: 'customBackgroundOverride', label: 'Background' },
                  ] as const
                ).map((item) => {
                  const active = Boolean(settings[item.key]);
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => onUpdate({ [item.key]: !active })}
                      className="rounded-full border px-2.5 py-1 text-[10.5px] font-semibold transition-all active:scale-95"
                      style={{
                        background: active ? 'var(--accent-gradient)' : 'rgba(255,255,255,0.06)',
                        color: active ? '#061016' : 'var(--text-secondary)',
                        borderColor: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                      }}
                    >
                      {item.label}: {active ? 'Custom' : 'Theme'}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* 2. SEASONAL THEMES */}
      {show('seasonal') && (
        <section className="liquid-glass space-y-3 p-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display glass-text-primary text-[15px] font-semibold">Seasonal Themes</h2>
              <p className="glass-text-muted text-xs">Festival colors, particles, and greeting</p>
            </div>
            {settings.seasonalTheme !== 'none' && (
              <button
                type="button"
                onClick={() => handleSelectSeasonal('none')}
                className="liquid-glass-button glass-text-primary rounded-full px-3 py-1.5 text-[11px] font-semibold"
              >
                Off
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {SEASONAL_THEMES.map((t) => {
              const active = settings.seasonalTheme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleSelectSeasonal(t.id)}
                  className="flex items-center gap-2.5 rounded-2xl border p-2.5 text-left transition-all active:scale-95"
                  style={{
                    background: active ? 'rgba(var(--accent-rgb), 0.2)' : 'rgba(255,255,255,0.06)',
                    borderColor: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                  }}
                >
                  <span className="h-8 w-8 shrink-0 rounded-xl" style={{ background: t.swatch }} />
                  <div className="min-w-0">
                    <p className="glass-text-primary truncate text-xs font-semibold">{t.name}</p>
                    <p className="glass-text-muted truncate text-[10px]">{t.greeting}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. DOUBLE COLOR GRADIENT */}
      {show('gradient') && (
        <section className="liquid-glass space-y-3.5 p-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display glass-text-primary text-[15px] font-semibold">
                Double Color Gradient
              </h2>
              <p className="glass-text-muted text-xs">Blend two colors across buttons & backdrop</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.gradientEnabled}
              onClick={() => onUpdate({ gradientEnabled: !settings.gradientEnabled })}
              className="relative h-7 w-12 shrink-0 rounded-full border transition-colors"
              style={{
                backgroundColor: settings.gradientEnabled ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                borderColor: settings.gradientEnabled ? 'var(--accent-color)' : 'rgba(255,255,255,0.22)',
              }}
            >
              <span
                className="absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform"
                style={{ transform: settings.gradientEnabled ? 'translateX(20px)' : 'translateX(0)' }}
              />
            </button>
          </div>

          <div className="flex items-center gap-3">
            <label className="liquid-glass-subtle flex flex-1 cursor-pointer items-center gap-2 rounded-2xl p-2">
              <input
                type="color"
                value={settings.gradientColor1}
                onChange={(e) => onUpdate({ gradientColor1: e.target.value, gradientEnabled: true })}
                className="h-7 w-7 cursor-pointer rounded-lg border-0 bg-transparent"
              />
              <span className="glass-text-primary text-xs font-medium">Color 1</span>
            </label>
            <label className="liquid-glass-subtle flex flex-1 cursor-pointer items-center gap-2 rounded-2xl p-2">
              <input
                type="color"
                value={settings.gradientColor2}
                onChange={(e) => onUpdate({ gradientColor2: e.target.value, gradientEnabled: true })}
                className="h-7 w-7 cursor-pointer rounded-lg border-0 bg-transparent"
              />
              <span className="glass-text-primary text-xs font-medium">Color 2</span>
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            {GRADIENT_PRESETS.map((gp) => (
              <button
                key={gp.name}
                type="button"
                onClick={() =>
                  onUpdate({
                    gradientEnabled: true,
                    gradientColor1: gp.c1,
                    gradientColor2: gp.c2,
                    accentColor: gp.c1,
                    dynamicColor: false,
                  })
                }
                className="flex items-center gap-1.5 rounded-full border border-white/20 bg-white/5 px-3 py-1.5 text-[11px] font-semibold glass-text-primary active:scale-95"
              >
                <span
                  className="h-3.5 w-3.5 rounded-full"
                  style={{ background: `linear-gradient(135deg, ${gp.c1}, ${gp.c2})` }}
                />
                {gp.name}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="glass-text-primary text-xs font-semibold">Animated Gradient</span>
            <button
              type="button"
              role="switch"
              aria-checked={settings.gradientAnimated}
              onClick={() => onUpdate({ gradientAnimated: !settings.gradientAnimated })}
              className="relative h-7 w-12 rounded-full border transition-colors"
              style={{
                backgroundColor: settings.gradientAnimated ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                borderColor: settings.gradientAnimated ? 'var(--accent-color)' : 'rgba(255,255,255,0.22)',
              }}
            >
              <span
                className="absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform"
                style={{ transform: settings.gradientAnimated ? 'translateX(20px)' : 'translateX(0)' }}
              />
            </button>
          </div>
        </section>
      )}

      {/* 4. HOME LAYOUT (Drag reorder + show/hide + card style + size) */}
      {show('layout') && (
        <section className="liquid-glass space-y-4 p-4">
          <div>
            <h2 className="font-display glass-text-primary text-[15px] font-semibold">Home Layout</h2>
            <p className="glass-text-muted text-xs">Drag or use arrows to reorder; tap eye to show/hide</p>
          </div>

          <div className="space-y-1.5">
            {settings.homeSections.map((sec, idx) => (
              <div
                key={sec.id}
                draggable
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIndex !== null) moveHomeSection(dragIndex, idx);
                  setDragIndex(null);
                }}
                className="liquid-glass-subtle flex items-center justify-between gap-2 rounded-2xl px-3 py-2"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <GripVertical className="glass-text-muted h-4 w-4 shrink-0 cursor-grab" />
                  <span
                    className={`truncate text-xs font-semibold ${
                      sec.visible ? 'glass-text-primary' : 'glass-text-muted line-through'
                    }`}
                  >
                    {sec.label}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    aria-label={`Move ${sec.label} up`}
                    disabled={idx === 0}
                    onClick={() => moveHomeSection(idx, idx - 1)}
                    className="glass-text-secondary flex h-7 w-7 items-center justify-center rounded-full disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${sec.label} down`}
                    disabled={idx === settings.homeSections.length - 1}
                    onClick={() => moveHomeSection(idx, idx + 1)}
                    className="glass-text-secondary flex h-7 w-7 items-center justify-center rounded-full disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={sec.visible ? `Hide ${sec.label}` : `Show ${sec.label}`}
                    onClick={() => toggleHomeSectionVisible(idx)}
                    className="flex h-7 w-7 items-center justify-center rounded-full"
                    style={{ color: sec.visible ? 'var(--accent-color)' : 'var(--text-muted)' }}
                  >
                    {sec.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <p className="glass-text-primary text-xs font-semibold">Card Style</p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'big-cards', label: 'Big Cards' },
                  { id: 'small-cards', label: 'Small Cards' },
                  { id: 'list-view', label: 'List View' },
                  { id: 'grid-view', label: 'Grid View' },
                ] as Array<{ id: HomeCardStyle; label: string }>
              ).map((c) => {
                const active = settings.homeCardStyle === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onUpdate({ homeCardStyle: c.id, customHomeLayout: true })}
                    className="h-10 rounded-2xl border text-xs font-semibold transition-all active:scale-95"
                    style={{
                      background: active ? 'var(--accent-gradient)' : 'rgba(255,255,255,0.06)',
                      color: active ? '#061016' : 'var(--text-primary)',
                      borderColor: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                    }}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>
          </div>

          <StudioSlider
            id="studio-card-scale"
            label="Card Size"
            value={settings.homeCardScale}
            min={0.85}
            max={1.18}
            step={0.02}
            display={`${Math.round(settings.homeCardScale * 100)}%`}
            onChange={(homeCardScale) => onUpdate({ homeCardScale, customHomeLayout: true })}
          />
        </section>
      )}

      {/* 5. LOGO & NAME CUSTOMIZE */}
      {show('logo') && (
        <section className="liquid-glass space-y-3.5 p-4">
          <h2 className="font-display glass-text-primary text-[15px] font-semibold">
            Logo & App Name
          </h2>
          <input
            type="text"
            value={settings.appDisplayName}
            onChange={(e) => onUpdate({ appDisplayName: e.target.value })}
            placeholder="EchoGlass"
            aria-label="App display name"
            className="liquid-glass-subtle glass-text-primary w-full rounded-2xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-white/30"
          />

          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'neon-icon', label: 'Official Neon' },
                { id: 'wave-circle', label: 'Wave Circle' },
                { id: 'music-note', label: 'Music Note' },
                { id: 'headphone', label: 'Headphone' },
                { id: 'letter-e', label: 'Letter E' },
              ] as Array<{ id: LogoStyle; label: string }>
            ).map((l) => {
              const active = settings.logoStyle === l.id;
              return (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => onUpdate({ logoStyle: l.id })}
                  className="rounded-full border px-3 py-1.5 text-xs font-semibold"
                  style={{
                    background: active ? 'var(--accent-gradient)' : 'rgba(255,255,255,0.06)',
                    color: active ? '#061016' : 'var(--text-primary)',
                    borderColor: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                  }}
                >
                  {l.label}
                </button>
              );
            })}
          </div>

          <div className="space-y-2">
            <p className="glass-text-primary text-xs font-semibold">Logo Animation</p>
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  { id: 'pulse', label: 'Pulse' },
                  { id: 'rotate-slow', label: 'Rotate' },
                  { id: 'wave-move', label: 'Wave' },
                  { id: 'none', label: 'None' },
                ] as Array<{ id: LogoAnimation; label: string }>
              ).map((a) => {
                const active = settings.logoAnimation === a.id;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => onUpdate({ logoAnimation: a.id })}
                    className="h-9 rounded-xl border text-[11px] font-semibold"
                    style={{
                      background: active ? 'var(--accent-gradient)' : 'rgba(255,255,255,0.06)',
                      color: active ? '#061016' : 'var(--text-primary)',
                      borderColor: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                    }}
                  >
                    {a.label}
                  </button>
                );
              })}
            </div>
          </div>

          <StudioSlider
            id="studio-logo-size"
            label="Logo Size"
            value={settings.logoSize}
            min={30}
            max={54}
            step={1}
            display={`${settings.logoSize}px`}
            onChange={(logoSize) => onUpdate({ logoSize })}
          />

          <div className="flex flex-wrap items-center gap-2">
            <span className="glass-text-primary mr-1 text-xs font-semibold">Glow:</span>
            {ACCENT_PRESETS.map((p) => (
              <button
                key={p.value}
                type="button"
                aria-label={`${p.name} glow`}
                onClick={() => onUpdate({ logoGlowColor: p.value })}
                className="h-7 w-7 rounded-full"
                style={{
                  backgroundColor: p.value,
                  boxShadow:
                    settings.logoGlowColor.toLowerCase() === p.value.toLowerCase()
                      ? `0 0 0 2px #fff, 0 0 12px ${p.value}`
                      : undefined,
                }}
              />
            ))}
          </div>
        </section>
      )}

      {/* 6. LIVE BACKGROUND */}
      {show('background') && (
        <section className="liquid-glass space-y-4 p-4">
          <h2 className="font-display glass-text-primary text-[15px] font-semibold">Live Background</h2>
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'gradient', label: 'Gradient' },
                { id: 'photo', label: 'My Photo' },
                { id: 'cover-blur', label: 'Cover Blur' },
                { id: 'animated-gradient', label: 'Animated' },
                { id: 'stars', label: 'Stars' },
                { id: 'snow', label: 'Snow' },
                { id: 'bubbles', label: 'Bubbles' },
                { id: 'rain', label: 'Rain' },
              ] as Array<{ id: BackgroundMode; label: string }>
            ).map((m) => {
              const active = settings.bgMode === m.id && settings.seasonalTheme === 'none';
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() =>
                    onUpdate({ bgMode: m.id, seasonalTheme: 'none', customBackgroundOverride: true })
                  }
                  className="rounded-full border px-3 py-1.5 text-xs font-semibold"
                  style={{
                    background: active ? 'var(--accent-gradient)' : 'rgba(255,255,255,0.06)',
                    color: active ? '#061016' : 'var(--text-primary)',
                    borderColor: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                  }}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
          <input ref={bgInputRef} type="file" accept="image/*" onChange={handleUploadBg} className="hidden" />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => bgInputRef.current?.click()}
              className="liquid-glass-button glass-text-primary flex h-10 flex-1 items-center justify-center gap-2 rounded-full text-xs font-semibold"
            >
              <ImagePlus className="h-4 w-4" />
              <span>{settings.backgroundImage ? 'Photo Badlo' : 'Meri Photo Lagao'}</span>
            </button>
            {settings.backgroundImage && (
              <button
                type="button"
                onClick={() => onUpdate({ backgroundImage: null })}
                aria-label="Remove background photo"
                className="liquid-glass-button flex h-10 w-10 items-center justify-center rounded-full text-rose-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
          <StudioSlider id="bg-blur" label="Background Blur" value={settings.bgBlur} min={0} max={40} step={1} display={`${settings.bgBlur}px`} onChange={(bgBlur) => onUpdate({ bgBlur })} />
          <StudioSlider id="bg-dark" label="Background Darkness" value={settings.bgDarkness} min={0} max={85} step={1} display={`${settings.bgDarkness}%`} onChange={(bgDarkness) => onUpdate({ bgDarkness })} />
        </section>
      )}

      {/* 7. GLASS CONTROL */}
      {show('glass') && (
        <section className="liquid-glass space-y-3.5 p-4">
          <h2 className="font-display glass-text-primary text-[15px] font-semibold">Glass Control</h2>
          <StudioSlider id="g-blur" label="Glass Blur" value={settings.blurAmount} min={4} max={44} step={1} display={`${settings.blurAmount}px`} onChange={(blurAmount) => onUpdate({ blurAmount })} />
          <StudioSlider id="g-op" label="Glass Opacity" value={settings.glassOpacity} min={0.08} max={0.72} step={0.01} display={`${Math.round(settings.glassOpacity * 100)}%`} onChange={(glassOpacity) => onUpdate({ glassOpacity })} />
          <StudioSlider id="g-glow" label="Border Glow" value={settings.borderGlow} min={0} max={100} step={1} display={`${settings.borderGlow}%`} onChange={(borderGlow) => onUpdate({ borderGlow })} />
          <StudioSlider id="g-rad" label="Corner Roundness" value={settings.cornerRadius} min={8} max={36} step={1} display={`${settings.cornerRadius}px`} onChange={(cornerRadius) => onUpdate({ cornerRadius })} />
          <StudioSlider id="g-shd" label="Shadow Strength" value={settings.shadowStrength} min={0} max={100} step={1} display={`${settings.shadowStrength}%`} onChange={(shadowStrength) => onUpdate({ shadowStrength })} />
        </section>
      )}

      {/* 8. BORDER ANIMATION */}
      {show('border') && (
        <section className="liquid-glass space-y-3.5 p-4">
          <h2 className="font-display glass-text-primary text-[15px] font-semibold">Border Animation</h2>
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'normal', label: 'Normal' },
                { id: 'glowing', label: 'Glowing' },
                { id: 'rainbow', label: 'Rainbow Moving' },
                { id: 'golden-shine', label: 'Golden Shine' },
                { id: 'neon-pulse', label: 'Neon Pulse' },
              ] as Array<{ id: BorderStyle; label: string }>
            ).map((b) => {
              const active = settings.borderStyle === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onUpdate({ borderStyle: b.id })}
                  className="rounded-full border px-3 py-1.5 text-xs font-semibold"
                  style={{
                    background: active ? 'var(--accent-gradient)' : 'rgba(255,255,255,0.06)',
                    color: active ? '#061016' : 'var(--text-primary)',
                    borderColor: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                  }}
                >
                  {b.label}
                </button>
              );
            })}
          </div>
          <StudioSlider
            id="b-thick"
            label="Border Thickness"
            value={settings.borderThickness}
            min={0.5}
            max={3.5}
            step={0.25}
            display={`${settings.borderThickness.toFixed(2)}px`}
            onChange={(borderThickness) => onUpdate({ borderThickness })}
          />
        </section>
      )}

      {/* 9. FONT STYLE */}
      {show('fonts') && (
        <section className="liquid-glass space-y-3.5 p-4">
          <h2 className="font-display glass-text-primary text-[15px] font-semibold">Font Style</h2>
          <div className="grid grid-cols-2 gap-2">
            {FONT_STYLES.map((font) => {
              const active = settings.fontStyle === font.id;
              return (
                <button
                  key={font.id}
                  type="button"
                  onClick={() => onUpdate({ fontStyle: font.id })}
                  className="rounded-2xl border p-3 text-left"
                  style={{
                    background: active ? 'rgba(var(--accent-rgb), 0.18)' : 'rgba(255,255,255,0.06)',
                    borderColor: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                  }}
                >
                  <p className="glass-text-primary text-sm font-bold" style={{ fontFamily: font.displayFont }}>
                    {font.label}
                  </p>
                  <p className="glass-text-muted text-[11px]">{font.sample}</p>
                </button>
              );
            })}
          </div>
          <StudioSlider
            id="f-size"
            label="Font Size"
            value={settings.fontSizeScale}
            min={0.88}
            max={1.14}
            step={0.01}
            display={`${Math.round(settings.fontSizeScale * 100)}%`}
            onChange={(fontSizeScale) => onUpdate({ fontSizeScale })}
          />
        </section>
      )}

      {/* 10. LYRICS CUSTOMIZE */}
      {show('lyrics') && (
        <section className="liquid-glass space-y-3.5 p-4">
          <h2 className="font-display glass-text-primary text-[15px] font-semibold">Lyrics Customize</h2>
          <StudioSlider
            id="lyr-size"
            label="Lyrics Font Size"
            value={settings.lyricsFontSize}
            min={14}
            max={28}
            step={1}
            display={`${settings.lyricsFontSize}px`}
            onChange={(lyricsFontSize) => onUpdate({ lyricsFontSize })}
          />
          <div className="flex items-center gap-3">
            <label className="liquid-glass-subtle flex flex-1 cursor-pointer items-center gap-2 rounded-2xl p-2">
              <input
                type="color"
                value={settings.lyricsHighlightColor}
                onChange={(e) => onUpdate({ lyricsHighlightColor: e.target.value })}
                className="h-7 w-7 cursor-pointer rounded-lg border-0 bg-transparent"
              />
              <span className="glass-text-primary text-xs font-medium">Highlight Color</span>
            </label>
            <label className="liquid-glass-subtle flex flex-1 cursor-pointer items-center gap-2 rounded-2xl p-2">
              <input
                type="color"
                value={settings.lyricsColor.startsWith('#') ? settings.lyricsColor : '#cbd5e1'}
                onChange={(e) => onUpdate({ lyricsColor: e.target.value })}
                className="h-7 w-7 cursor-pointer rounded-lg border-0 bg-transparent"
              />
              <span className="glass-text-primary text-xs font-medium">Lyrics Color</span>
            </label>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'glow', label: 'Glow' },
                { id: 'pill', label: 'Pill' },
                { id: 'big-bold', label: 'Big Bold' },
              ] as Array<{ id: LyricsHighlightStyle; label: string }>
            ).map((h) => {
              const active = settings.lyricsHighlightStyle === h.id;
              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => onUpdate({ lyricsHighlightStyle: h.id })}
                  className="h-9 rounded-xl border text-xs font-semibold"
                  style={{
                    background: active ? 'var(--accent-gradient)' : 'rgba(255,255,255,0.06)',
                    color: active ? '#061016' : 'var(--text-primary)',
                    borderColor: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                  }}
                >
                  {h.label}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(['left', 'center'] as LyricsAlign[]).map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => onUpdate({ lyricsAlign: a })}
                className="h-9 rounded-xl border text-xs font-semibold capitalize"
                style={{
                  background: settings.lyricsAlign === a ? 'var(--accent-gradient)' : 'rgba(255,255,255,0.06)',
                  color: settings.lyricsAlign === a ? '#061016' : 'var(--text-primary)',
                  borderColor: settings.lyricsAlign === a ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                }}
              >
                Align {a}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 11. BUTTON & SLIDER STYLE */}
      {show('buttons') && (
        <section className="liquid-glass space-y-3.5 p-4">
          <h2 className="font-display glass-text-primary text-[15px] font-semibold">
            Button & Slider Style
          </h2>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'circle', label: 'Circle' },
                { id: 'rounded-square', label: 'Square' },
                { id: 'glass-bubble', label: 'Glass Bubble' },
              ] as Array<{ id: PlayButtonShape; label: string }>
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onUpdate({ playButtonShape: s.id, customFullPlayerLayout: true })}
                className="h-10 rounded-2xl border px-1 text-[11px] font-semibold"
                style={{
                  background: settings.playButtonShape === s.id ? 'var(--accent-gradient)' : 'rgba(255,255,255,0.06)',
                  color: settings.playButtonShape === s.id ? '#061016' : 'var(--text-primary)',
                  borderColor: settings.playButtonShape === s.id ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                }}
              >
                {s.label}
              </button>
            ))}
          </div>
          <StudioSlider
            id="pb-size"
            label="Play Button Size"
            value={settings.playButtonSize}
            min={56}
            max={80}
            step={2}
            display={`${settings.playButtonSize}px`}
            onChange={(playButtonSize) =>
              onUpdate({ playButtonSize, customFullPlayerLayout: true })
            }
          />
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'thin', label: 'Thin Line' },
                { id: 'thick-glass', label: 'Thick Glass' },
                { id: 'waveform', label: 'Waveform' },
                { id: 'dots', label: 'Dots' },
              ] as Array<{ id: ProgressBarStyle; label: string }>
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onUpdate({ progressBarStyle: p.id, customFullPlayerLayout: true })}
                className="h-10 rounded-2xl border text-xs font-semibold"
                style={{
                  background: settings.progressBarStyle === p.id ? 'var(--accent-gradient)' : 'rgba(255,255,255,0.06)',
                  color: settings.progressBarStyle === p.id ? '#061016' : 'var(--text-primary)',
                  borderColor: settings.progressBarStyle === p.id ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 12. BOTTOM NAV STYLE */}
      {show('nav') && (
        <section className="liquid-glass space-y-3.5 p-4">
          <h2 className="font-display glass-text-primary text-[15px] font-semibold">Bottom Nav Style</h2>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'floating-pill', label: 'Floating Pill' },
                { id: 'floating-circle', label: 'Floating Circle' },
                { id: 'full-bar', label: 'Full Bar' },
                { id: 'minimal-dots', label: 'Minimal Dots' },
              ] as Array<{ id: NavStyleId; label: string }>
            ).map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => onUpdate({ navStyle: n.id, customNavLayout: true })}
                className="h-10 rounded-2xl border text-xs font-semibold"
                style={{
                  background: settings.navStyle === n.id ? 'var(--accent-gradient)' : 'rgba(255,255,255,0.06)',
                  color: settings.navStyle === n.id ? '#061016' : 'var(--text-primary)',
                  borderColor: settings.navStyle === n.id ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                }}
              >
                {n.label}
              </button>
            ))}
          </div>
          <StudioSlider id="n-scale" label="Nav Size" value={settings.navScale} min={0.88} max={1.16} step={0.02} display={`${Math.round(settings.navScale * 100)}%`} onChange={(navScale) => onUpdate({ navScale })} />
        </section>
      )}

      {/* 13. PLAYER STYLE */}
      {show('player') && (
        <section className="liquid-glass space-y-4 p-4">
          <div className="space-y-2">
            <h2 className="font-display glass-text-primary text-[15px] font-semibold">Full Player Style</h2>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'big', label: 'Classic Square' },
                  { id: 'round', label: 'Rotating Disc' },
                  { id: 'full-cover', label: 'Big Cover' },
                  { id: 'vinyl', label: 'Vinyl Record' },
                  { id: 'cassette', label: 'Cassette Tape' },
                ] as Array<{ id: PlayerStyle; label: string }>
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onUpdate({ playerStyle: p.id, customFullPlayerLayout: true })}
                  className="h-10 rounded-2xl border text-xs font-semibold"
                  style={{
                    background: settings.playerStyle === p.id ? 'var(--accent-gradient)' : 'rgba(255,255,255,0.06)',
                    color: settings.playerStyle === p.id ? '#061016' : 'var(--text-primary)',
                    borderColor: settings.playerStyle === p.id ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                  }}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <h3 className="font-display glass-text-primary text-sm font-semibold">Mini Player Style</h3>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'floating-glass', label: 'Floating' },
                  { id: 'bottom-bar', label: 'Bottom Bar' },
                  { id: 'circle-bubble', label: 'Bubble' },
                ] as Array<{ id: MiniPlayerStyle; label: string }>
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onUpdate({ miniPlayerStyle: m.id, customMiniPlayerLayout: true })}
                  className="h-10 rounded-2xl border text-xs font-semibold"
                  style={{
                    background: settings.miniPlayerStyle === m.id ? 'var(--accent-gradient)' : 'rgba(255,255,255,0.06)',
                    color: settings.miniPlayerStyle === m.id ? '#061016' : 'var(--text-primary)',
                    borderColor: settings.miniPlayerStyle === m.id ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                  }}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 14. VISUALIZER (15 Song-Synced Effects + Off) */}
      {show('visualizer') && (
        <section className="liquid-glass space-y-3.5 p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display glass-text-primary text-[15px] font-semibold">
                Song-Synced Visualizer
              </h2>
              <p className="glass-text-muted text-[11px]">
                15 live effects synced to the playing song
              </p>
            </div>
            <span
              className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
              style={{
                background: 'rgba(var(--accent-rgb), 0.16)',
                color: 'var(--accent-color)',
              }}
            >
              {VISUALIZER_OPTIONS.find((o) => o.id === settings.visualizerStyle)?.label ?? 'Off'}
            </span>
          </div>

          <div className="flex h-[68px] items-center justify-center rounded-2xl border border-white/10 bg-black/35 px-3">
            {settings.visualizerStyle === 'none' ? (
              <span className="glass-text-muted text-xs font-medium">Visualizer Off</span>
            ) : (
              <AudioVisualizer
                style={settings.visualizerStyle}
                isPlaying={isPlaying}
                songKey={currentSong?.id ?? 'preview'}
                songTitle={currentSong?.title ?? 'Preview Beat'}
                songArtist={currentSong?.artist ?? 'EchoGlass'}
                duration={currentSong?.duration ?? 180}
                isLocalAudio={Boolean(currentSong?.isLocal || currentSong?.isDownloaded)}
              />
            )}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {VISUALIZER_OPTIONS.map((v) => {
              const active = settings.visualizerStyle === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => onUpdate({ visualizerStyle: v.id, customFullPlayerLayout: true })}
                  className="h-9 truncate rounded-xl border px-1.5 text-[11px] font-semibold transition-transform active:scale-95"
                  style={{
                    background: active ? 'var(--accent-gradient)' : 'rgba(255,255,255,0.06)',
                    color: active ? '#061016' : 'var(--text-primary)',
                    borderColor: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                  }}
                >
                  {v.label}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 15. PROFILE CUSTOMIZE */}
      {show('profile') && (
        <section className="liquid-glass space-y-3.5 p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display glass-text-primary text-[15px] font-semibold">Profile Customize</h2>
            <span
              className="rounded-full px-2.5 py-1 text-[10.5px] font-bold"
              style={{ backgroundColor: 'rgba(var(--accent-rgb), 0.22)', color: 'var(--accent-color)' }}
            >
              {level.label} · {level.hint}
            </span>
          </div>

          <input ref={avatarInputRef} type="file" accept="image/*" onChange={handleUploadAvatar} className="hidden" />
          <input ref={bannerInputRef} type="file" accept="image/*" onChange={handleUploadBanner} className="hidden" />

          <div className="flex items-center gap-2.5">
            {settings.profilePhoto ? (
              <img
                src={settings.profilePhoto}
                alt="Profile"
                className="h-12 w-12 shrink-0 rounded-full object-cover"
                style={frameStyle(settings.profileFrame)}
              />
            ) : (
              <div
                className="liquid-glass-subtle flex h-12 w-12 shrink-0 items-center justify-center rounded-full glass-text-secondary"
                style={frameStyle(settings.profileFrame)}
              >
                <User className="h-5 w-5" />
              </div>
            )}
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              className="liquid-glass-button glass-text-primary h-10 flex-1 rounded-full text-xs font-semibold"
            >
              {settings.profilePhoto ? 'Change Photo' : 'Profile Photo'}
            </button>
            <button
              type="button"
              onClick={() => bannerInputRef.current?.click()}
              className="liquid-glass-button glass-text-primary h-10 flex-1 rounded-full text-xs font-semibold"
            >
              {settings.profileBanner ? 'Change Banner' : 'Banner Photo'}
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {(
              [
                { id: 'gold-ring', label: 'Gold' },
                { id: 'neon-ring', label: 'Neon' },
                { id: 'glass-ring', label: 'Glass' },
                { id: 'none', label: 'None' },
              ] as Array<{ id: ProfileFrame; label: string }>
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => onUpdate({ profileFrame: f.id })}
                className="h-9 rounded-xl border text-[11px] font-semibold"
                style={{
                  background: settings.profileFrame === f.id ? 'var(--accent-gradient)' : 'rgba(255,255,255,0.06)',
                  color: settings.profileFrame === f.id ? '#061016' : 'var(--text-primary)',
                  borderColor: settings.profileFrame === f.id ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                }}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={settings.userName}
              onChange={(e) => onUpdate({ userName: e.target.value })}
              placeholder="Your name for greeting"
              className="liquid-glass-subtle glass-text-primary placeholder:glass-text-muted min-w-0 flex-1 rounded-2xl px-3.5 py-2.5 text-sm focus:outline-none"
            />
            <label className="relative flex h-10 w-10 shrink-0 cursor-pointer overflow-hidden rounded-full border border-white/40" style={{ backgroundColor: settings.userNameColor }}>
              <input
                type="color"
                aria-label="Username color"
                value={settings.userNameColor}
                onChange={(e) => onUpdate({ userNameColor: e.target.value })}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'classic', label: 'Classic Greeting' },
                { id: 'minimal', label: 'Minimal' },
                { id: 'poetic', label: 'Poetic' },
                { id: 'time-emoji', label: 'With Emoji' },
              ] as Array<{ id: GreetingStyle; label: string }>
            ).map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => onUpdate({ greetingStyle: g.id })}
                className="h-9 rounded-xl border text-xs font-semibold"
                style={{
                  background: settings.greetingStyle === g.id ? 'var(--accent-gradient)' : 'rgba(255,255,255,0.06)',
                  color: settings.greetingStyle === g.id ? '#061016' : 'var(--text-primary)',
                  borderColor: settings.greetingStyle === g.id ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                }}
              >
                {g.label}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 16. SPLASH SCREEN */}
      {show('splash') && (
        <section className="liquid-glass space-y-3.5 p-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display glass-text-primary text-[15px] font-semibold">Splash Screen</h2>
              <p className="glass-text-muted text-xs">2-second intro with your EchoGlass icon</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.splashEnabled}
              onClick={() => onUpdate({ splashEnabled: !settings.splashEnabled })}
              className="relative h-7 w-12 rounded-full border transition-colors"
              style={{
                backgroundColor: settings.splashEnabled ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                borderColor: settings.splashEnabled ? 'var(--accent-color)' : 'rgba(255,255,255,0.22)',
              }}
            >
              <span
                className="absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform"
                style={{ transform: settings.splashEnabled ? 'translateX(20px)' : 'translateX(0)' }}
              />
            </button>
          </div>
          <input
            type="text"
            value={settings.splashText}
            onChange={(e) => onUpdate({ splashText: e.target.value })}
            placeholder="EchoGlass"
            aria-label="Splash text"
            className="liquid-glass-subtle glass-text-primary w-full rounded-2xl px-4 py-2.5 text-sm focus:outline-none"
          />
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'zoom-in', label: 'Zoom In' },
                { id: 'wave-ripple', label: 'Wave Ripple' },
                { id: 'fade-glow', label: 'Fade Glow' },
              ] as Array<{ id: SplashAnimation; label: string }>
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onUpdate({ splashAnimation: s.id })}
                className="h-9 rounded-xl border text-[11px] font-semibold"
                style={{
                  background: settings.splashAnimation === s.id ? 'var(--accent-gradient)' : 'rgba(255,255,255,0.06)',
                  color: settings.splashAnimation === s.id ? '#061016' : 'var(--text-primary)',
                  borderColor: settings.splashAnimation === s.id ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                }}
              >
                {s.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <span className="glass-text-primary mr-1 text-xs font-semibold">Logo Glow:</span>
            {ACCENT_PRESETS.map((p) => (
              <button
                key={`splash-glow-${p.value}`}
                type="button"
                aria-label={`${p.name} splash glow`}
                onClick={() => onUpdate({ logoGlowColor: p.value })}
                className="h-7 w-7 rounded-full transition-transform active:scale-90"
                style={{
                  backgroundColor: p.value,
                  boxShadow:
                    settings.logoGlowColor.toLowerCase() === p.value.toLowerCase()
                      ? `0 0 0 2px #fff, 0 0 12px ${p.value}`
                      : undefined,
                }}
              />
            ))}
          </div>
        </section>
      )}

      {/* 17. ICON PACK */}
      {show('icons') && (
        <section className="liquid-glass space-y-3.5 p-4">
          <h2 className="font-display glass-text-primary text-[15px] font-semibold">Icon Pack</h2>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'outline', label: 'iPhone Outline' },
                { id: 'bold', label: 'Filled Bold' },
                { id: 'neon-glow', label: 'Neon Glow' },
                { id: 'minimal-thin', label: 'Minimal Thin' },
              ] as Array<{ id: IconStyle; label: string }>
            ).map((ic) => (
              <button
                key={ic.id}
                type="button"
                onClick={() => onUpdate({ iconStyle: ic.id })}
                className="h-10 rounded-2xl border text-xs font-semibold"
                style={{
                  background: settings.iconStyle === ic.id ? 'var(--accent-gradient)' : 'rgba(255,255,255,0.06)',
                  color: settings.iconStyle === ic.id ? '#061016' : 'var(--text-primary)',
                  borderColor: settings.iconStyle === ic.id ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                }}
              >
                {ic.label}
              </button>
            ))}
          </div>
          <StudioSlider
            id="ic-scale"
            label="Icon Size"
            value={settings.iconScale}
            min={0.85}
            max={1.2}
            step={0.05}
            display={`${Math.round(settings.iconScale * 100)}%`}
            onChange={(iconScale) => onUpdate({ iconScale })}
          />
        </section>
      )}

      {/* 18. ANIMATION */}
      {show('motion') && (
        <section className="liquid-glass space-y-3.5 p-4">
          <h2 className="font-display glass-text-primary text-[15px] font-semibold">Animation</h2>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'slow', label: 'Slow Smooth' },
                { id: 'normal', label: 'Normal' },
                { id: 'fast', label: 'Fast Snappy' },
              ] as Array<{ id: AnimationSpeed; label: string }>
            ).map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => onUpdate({ animSpeed: a.id })}
                className="h-10 rounded-2xl border text-[11px] font-semibold"
                style={{
                  background: settings.animSpeed === a.id ? 'var(--accent-gradient)' : 'rgba(255,255,255,0.06)',
                  color: settings.animSpeed === a.id ? '#061016' : 'var(--text-primary)',
                  borderColor: settings.animSpeed === a.id ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                }}
              >
                {a.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(['fade', 'slide', 'zoom'] as PageTransitionStyle[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => onUpdate({ pageTransition: t })}
                className="h-10 rounded-2xl border text-xs font-semibold capitalize"
                style={{
                  background: settings.pageTransition === t ? 'var(--accent-gradient)' : 'rgba(255,255,255,0.06)',
                  color: settings.pageTransition === t ? '#061016' : 'var(--text-primary)',
                  borderColor: settings.pageTransition === t ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                }}
              >
                {t}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 19. VIBRATION (HAPTIC FEEDBACK) — hidden silently if unsupported */}
      {canVibrate && show('vibration') && (
        <section className="liquid-glass space-y-3.5 p-4" aria-label="Vibration">
          <div>
            <h2 className="font-display glass-text-primary text-[15px] font-semibold">Vibration</h2>
            <p className="glass-text-muted text-xs">
              Haptic feedback for controls, tabs, saving songs, and themes
            </p>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {(
              [
                { id: 'off', label: 'Off' },
                { id: 'light', label: 'Light' },
                { id: 'medium', label: 'Medium' },
                { id: 'strong', label: 'Strong' },
              ] as Array<{ id: VibrationLevel; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  onUpdate({ vibrationLevel: opt.id });
                  if (opt.id !== 'off') triggerVibration(opt.id);
                }}
                className="h-10 rounded-2xl border text-xs font-semibold transition-transform active:scale-95"
                style={{
                  background:
                    settings.vibrationLevel === opt.id
                      ? 'var(--accent-gradient)'
                      : 'rgba(255,255,255,0.06)',
                  color: settings.vibrationLevel === opt.id ? '#061016' : 'var(--text-primary)',
                  borderColor:
                    settings.vibrationLevel === opt.id
                      ? 'var(--accent-color)'
                      : 'rgba(255,255,255,0.14)',
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => triggerVibration(settings.vibrationLevel === 'off' ? 'light' : settings.vibrationLevel)}
            className="liquid-glass-button glass-text-primary flex h-10 w-full items-center justify-center rounded-full text-xs font-semibold"
          >
            Test Vibration
          </button>
        </section>
      )}

      {/* 20. SONG CHANGE ANIMATION */}
      {show('song-anim') && (
        <section className="liquid-glass space-y-3.5 p-4" aria-label="Song Change Animation">
          <div>
            <h2 className="font-display glass-text-primary text-[15px] font-semibold">
              Song Change Animation
            </h2>
            <p className="glass-text-muted text-xs">
              Applies to cover art, title, and artist in full & mini players
            </p>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {(
              [
                { id: 'slide', label: 'Slide' },
                { id: 'flip', label: 'Flip' },
                { id: 'zoom', label: 'Zoom' },
                { id: 'fade', label: 'Fade' },
              ] as Array<{ id: SongChangeAnimation; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  onUpdate({ songChangeAnimation: opt.id });
                  setPreviewDir((d) => (d === 'next' ? 'prev' : 'next'));
                  setPreviewTick((t) => t + 1);
                }}
                className="h-10 rounded-2xl border text-xs font-semibold transition-transform active:scale-95"
                style={{
                  background:
                    settings.songChangeAnimation === opt.id
                      ? 'var(--accent-gradient)'
                      : 'rgba(255,255,255,0.06)',
                  color:
                    settings.songChangeAnimation === opt.id ? '#061016' : 'var(--text-primary)',
                  borderColor:
                    settings.songChangeAnimation === opt.id
                      ? 'var(--accent-color)'
                      : 'rgba(255,255,255,0.14)',
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Live sample preview card */}
          <div className="liquid-glass-subtle flex items-center justify-between gap-3 overflow-hidden rounded-2xl p-3">
            <div
              key={`preview-${previewTick}-${settings.songChangeAnimation}`}
              className={`flex min-w-0 flex-1 items-center gap-3 ${getSongChangeAnimationClass(
                settings.songChangeAnimation,
                previewDir
              )}`}
            >
              <img
                src={currentSong?.thumbnail || DEFAULT_WALLPAPER}
                alt="Sample cover"
                referrerPolicy="no-referrer"
                className="h-12 w-12 shrink-0 rounded-xl object-cover shadow-md"
              />
              <div className="min-w-0 flex-1">
                <p className="glass-text-primary truncate text-xs font-bold">
                  {previewTick % 2 === 0 ? 'Midnight Echoes' : 'Neon Horizon'}
                </p>
                <p className="glass-text-muted truncate text-[11px]">
                  {previewTick % 2 === 0 ? 'EchoGlass Mix' : 'Liquid Session'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setPreviewDir((d) => (d === 'next' ? 'prev' : 'next'));
                setPreviewTick((t) => t + 1);
              }}
              className="accent-button h-9 shrink-0 rounded-full px-3.5 text-xs font-semibold"
            >
              Preview
            </button>
          </div>
        </section>
      )}

      {/* RESET & SURPRISE ME */}
      <div className="grid grid-cols-2 gap-2.5 pt-1">
        <button
          type="button"
          onClick={onReset}
          className="liquid-glass-button glass-text-primary flex h-12 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold"
        >
          <RotateCcw className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Sab Pehle Jaisa Kar Do</span>
        </button>
        <button
          type="button"
          onClick={handleSurpriseMe}
          className="accent-button flex h-12 items-center justify-center gap-2 rounded-full text-sm font-semibold"
        >
          <Shuffle className="h-4 w-4" />
          <span>Surprise Me</span>
        </button>
      </div>
    </div>
  );
}
