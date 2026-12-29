import type { BackgroundMode, FontStyleId, SeasonalThemeId, ThemeMode, ThemePresetId } from '../types';

export interface ThemePreset {
  id: ThemePresetId;
  name: string;
  accentColor: string;
  glassSurfaceRgb: string;
  logoGlowColor: string;
  themeMode: ThemeMode;
  gradient: string;
  animatedGradient: string;
  bgDarkness: number;
  borderGlow: number;
  glassOpacity: number;
  swatch: string;
}

export interface SeasonalTheme {
  id: SeasonalThemeId;
  name: string;
  greeting: string;
  color1: string;
  color2: string;
  accent: string;
  bgMode: BackgroundMode;
  gradient: string;
  swatch: string;
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'liquid-glass',
    name: 'iPhone Liquid Glass',
    accentColor: '#22d3ee',
    glassSurfaceRgb: '10, 16, 28',
    logoGlowColor: '#22d3ee',
    themeMode: 'dark',
    gradient: 'linear-gradient(155deg, #06131c 0%, #0d2433 42%, #071923 72%, #04090f 100%)',
    animatedGradient: 'linear-gradient(135deg, #071a26, #0d3b3e, #1e1b4b, #06111c)',
    bgDarkness: 38,
    borderGlow: 42,
    glassOpacity: 0.24,
    swatch: 'linear-gradient(135deg, #22d3ee, #a855f7, #f472b6)',
  },
  {
    id: 'amoled-royal',
    name: 'AMOLED Black Royal',
    accentColor: '#60a5fa',
    glassSurfaceRgb: '6, 8, 14',
    logoGlowColor: '#60a5fa',
    themeMode: 'dark',
    gradient: 'linear-gradient(160deg, #000000 0%, #090d1a 50%, #020308 100%)',
    animatedGradient: 'linear-gradient(135deg, #000000, #111b3a, #05070e, #1a2448)',
    bgDarkness: 65,
    borderGlow: 50,
    glassOpacity: 0.36,
    swatch: 'linear-gradient(135deg, #0f172a, #3b82f6)',
  },
  {
    id: 'neon-gaming',
    name: 'Neon Gaming',
    accentColor: '#22d3ee',
    glassSurfaceRgb: '10, 12, 26',
    logoGlowColor: '#e879f9',
    themeMode: 'dark',
    gradient: 'linear-gradient(145deg, #09061a 0%, #160c36 45%, #072235 80%, #060914 100%)',
    animatedGradient: 'linear-gradient(135deg, #0f0729, #064e63, #581c87, #0b1120)',
    bgDarkness: 34,
    borderGlow: 82,
    glassOpacity: 0.22,
    swatch: 'linear-gradient(135deg, #22d3ee, #c026d3)',
  },
  {
    id: 'sunset-orange',
    name: 'Sunset Orange',
    accentColor: '#fb923c',
    glassSurfaceRgb: '28, 14, 14',
    logoGlowColor: '#f97316',
    themeMode: 'dark',
    gradient: 'linear-gradient(155deg, #1f0a0f 0%, #4a1919 38%, #7c2d12 72%, #14080a 100%)',
    animatedGradient: 'linear-gradient(135deg, #3b0d1b, #9a3412, #701a37, #1c0b09)',
    bgDarkness: 32,
    borderGlow: 48,
    glassOpacity: 0.24,
    swatch: 'linear-gradient(135deg, #fb923c, #e11d48)',
  },
  {
    id: 'ocean-blue',
    name: 'Ocean Blue',
    accentColor: '#38bdf8',
    glassSurfaceRgb: '8, 22, 36',
    logoGlowColor: '#38bdf8',
    themeMode: 'dark',
    gradient: 'linear-gradient(155deg, #041322 0%, #0b3a5b 42%, #072844 75%, #020b16 100%)',
    animatedGradient: 'linear-gradient(135deg, #042138, #0369a1, #0d9488, #051626)',
    bgDarkness: 30,
    borderGlow: 44,
    glassOpacity: 0.23,
    swatch: 'linear-gradient(135deg, #38bdf8, #0d9488)',
  },
  {
    id: 'purple-dream',
    name: 'Purple Dream',
    accentColor: '#c084fc',
    glassSurfaceRgb: '22, 12, 36',
    logoGlowColor: '#a855f7',
    themeMode: 'dark',
    gradient: 'linear-gradient(155deg, #120824 0%, #311459 44%, #1e1b4b 78%, #0a0616 100%)',
    animatedGradient: 'linear-gradient(135deg, #2e1065, #6b21a8, #312e81, #130724)',
    bgDarkness: 34,
    borderGlow: 58,
    glassOpacity: 0.24,
    swatch: 'linear-gradient(135deg, #c084fc, #6366f1)',
  },
  {
    id: 'rose-pink',
    name: 'Rose Pink',
    accentColor: '#fb7185',
    glassSurfaceRgb: '32, 12, 22',
    logoGlowColor: '#f43f5e',
    themeMode: 'dark',
    gradient: 'linear-gradient(155deg, #1e0814 0%, #501630 44%, #2d1124 78%, #10050b 100%)',
    animatedGradient: 'linear-gradient(135deg, #4c0519, #be185d, #6d2848, #19070f)',
    bgDarkness: 34,
    borderGlow: 48,
    glassOpacity: 0.23,
    swatch: 'linear-gradient(135deg, #fb7185, #ec4899)',
  },
  {
    id: 'forest-green',
    name: 'Forest Green',
    accentColor: '#4ade80',
    glassSurfaceRgb: '10, 24, 18',
    logoGlowColor: '#22c55e',
    themeMode: 'dark',
    gradient: 'linear-gradient(155deg, #051610 0%, #0f3d2b 44%, #0a291f 78%, #030e0a 100%)',
    animatedGradient: 'linear-gradient(135deg, #052e16, #15803d, #115e59, #061810)',
    bgDarkness: 34,
    borderGlow: 42,
    glassOpacity: 0.24,
    swatch: 'linear-gradient(135deg, #4ade80, #0d9488)',
  },
  {
    id: 'golden-luxury',
    name: 'Golden Luxury',
    accentColor: '#fbbf24',
    glassSurfaceRgb: '24, 18, 8',
    logoGlowColor: '#f59e0b',
    themeMode: 'dark',
    gradient: 'linear-gradient(155deg, #140f05 0%, #3a2a0b 42%, #1d160a 76%, #0b0803 100%)',
    animatedGradient: 'linear-gradient(135deg, #1c1505, #92400e, #422006, #0d0a04)',
    bgDarkness: 36,
    borderGlow: 62,
    glassOpacity: 0.26,
    swatch: 'linear-gradient(135deg, #fbbf24, #b45309)',
  },
];

export const SEASONAL_THEMES: SeasonalTheme[] = [
  {
    id: 'diwali',
    name: 'Diwali Gold Diya',
    greeting: 'Happy Diwali',
    color1: '#fbbf24',
    color2: '#f97316',
    accent: '#fbbf24',
    bgMode: 'diyas',
    gradient: 'linear-gradient(155deg, #1b0f03 0%, #4a2607 48%, #261205 100%)',
    swatch: 'linear-gradient(135deg, #fbbf24, #ea580c)',
  },
  {
    id: 'holi',
    name: 'Holi Colors',
    greeting: 'Happy Holi',
    color1: '#ec4899',
    color2: '#22d3ee',
    accent: '#f472b6',
    bgMode: 'confetti',
    gradient: 'linear-gradient(155deg, #1f0a2d 0%, #46174f 45%, #0e3148 100%)',
    swatch: 'linear-gradient(135deg, #ec4899, #fbbf24, #22d3ee)',
  },
  {
    id: 'christmas',
    name: 'Christmas Snow',
    greeting: 'Merry Christmas',
    color1: '#ef4444',
    color2: '#22c55e',
    accent: '#f87171',
    bgMode: 'snow',
    gradient: 'linear-gradient(155deg, #071b16 0%, #163327 46%, #2a0d12 100%)',
    swatch: 'linear-gradient(135deg, #ef4444, #22c55e)',
  },
  {
    id: 'independence',
    name: 'Independence Tricolor',
    greeting: 'Happy Independence Day',
    color1: '#fb923c',
    color2: '#22c55e',
    accent: '#fb923c',
    bgMode: 'stars',
    gradient: 'linear-gradient(160deg, #431a05 0%, #172033 50%, #062b16 100%)',
    swatch: 'linear-gradient(135deg, #fb923c, #ffffff, #22c55e)',
  },
  {
    id: 'valentine',
    name: 'Valentine Rose',
    greeting: 'Happy Valentine’s',
    color1: '#fb7185',
    color2: '#e11d48',
    accent: '#fb7185',
    bgMode: 'hearts',
    gradient: 'linear-gradient(155deg, #240712 0%, #5a122c 50%, #1f0614 100%)',
    swatch: 'linear-gradient(135deg, #fb7185, #be123c)',
  },
  {
    id: 'monsoon',
    name: 'Monsoon Rain',
    greeting: 'Cozy Monsoon Vibes',
    color1: '#38bdf8',
    color2: '#14b8a6',
    accent: '#38bdf8',
    bgMode: 'rain',
    gradient: 'linear-gradient(155deg, #04131f 0%, #0d2e42 46%, #051822 100%)',
    swatch: 'linear-gradient(135deg, #38bdf8, #0f766e)',
  },
];

export const FONT_STYLES: Array<{
  id: FontStyleId;
  label: string;
  sample: string;
  displayFont: string;
  bodyFont: string;
}> = [
  {
    id: 'iphone',
    label: 'iPhone Style',
    sample: 'Crisp & clean',
    displayFont: "-apple-system, BlinkMacSystemFont, 'Plus Jakarta Sans', sans-serif",
    bodyFont: "-apple-system, BlinkMacSystemFont, 'Plus Jakarta Sans', sans-serif",
  },
  {
    id: 'modern',
    label: 'Bold Modern',
    sample: 'Fresh geometry',
    displayFont: "'Outfit', system-ui, sans-serif",
    bodyFont: "'Plus Jakarta Sans', system-ui, sans-serif",
  },
  {
    id: 'serif',
    label: 'Elegant Serif',
    sample: 'Timeless editorial',
    displayFont: "'Playfair Display', Georgia, serif",
    bodyFont: "'Plus Jakarta Sans', system-ui, sans-serif",
  },
  {
    id: 'gaming',
    label: 'Gaming Style',
    sample: 'Sharp kinetic',
    displayFont: "'Chakra Petch', sans-serif",
    bodyFont: "'Chakra Petch', system-ui, sans-serif",
  },
  {
    id: 'handwritten',
    label: 'Handwritten',
    sample: 'Personal vibe',
    displayFont: "'Caveat', cursive",
    bodyFont: "'Plus Jakarta Sans', system-ui, sans-serif",
  },
];

export function getThemePreset(id: ThemePresetId): ThemePreset {
  return THEME_PRESETS.find((t) => t.id === id) ?? THEME_PRESETS[0];
}

export function getSeasonalTheme(id: SeasonalThemeId): SeasonalTheme | undefined {
  return SEASONAL_THEMES.find((t) => t.id === id);
}
