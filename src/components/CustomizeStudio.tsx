import {
  ArrowLeft,
  ImagePlus,
  RotateCcw,
  Shuffle,
  Trash2,
  User,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { ACCENT_PRESETS, DEFAULT_WALLPAPER } from '../config';
import { FONT_STYLES, THEME_PRESETS } from '../data/themes';
import type {
  AnimationSpeed,
  AppSettings,
  BackgroundMode,
  GreetingStyle,
  MiniPlayerStyle,
  NavStyleId,
  PageTransitionStyle,
  PlayerStyle,
  Song,
  ThemePresetId,
  VisualizerStyle,
} from '../types';
import { buildGreeting } from '../utils/greeting';
import { compressImageFile } from '../utils/image';
import { AudioVisualizer } from './AudioVisualizer';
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

type StudioTab =
  | 'all'
  | 'themes'
  | 'background'
  | 'glass'
  | 'fonts'
  | 'nav'
  | 'player'
  | 'visualizer'
  | 'personal'
  | 'motion';

const STUDIO_TABS: Array<{ id: StudioTab; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'themes', label: 'Themes' },
  { id: 'background', label: 'Background' },
  { id: 'glass', label: 'Glass' },
  { id: 'fonts', label: 'Fonts' },
  { id: 'nav', label: 'Nav' },
  { id: 'player', label: 'Player' },
  { id: 'visualizer', label: 'Visualizer' },
  { id: 'personal', label: 'Personal' },
  { id: 'motion', label: 'Motion' },
];

const BG_MODES: Array<{ id: BackgroundMode; label: string }> = [
  { id: 'gradient', label: 'Gradient' },
  { id: 'photo', label: 'My Photo' },
  { id: 'cover-blur', label: 'Cover Blur' },
  { id: 'animated-gradient', label: 'Animated' },
  { id: 'stars', label: 'Stars' },
  { id: 'snow', label: 'Snow' },
  { id: 'bubbles', label: 'Bubbles' },
];

const NAV_STYLES: Array<{ id: NavStyleId; label: string }> = [
  { id: 'floating-pill', label: 'Floating Pill' },
  { id: 'floating-circle', label: 'Floating Circle' },
  { id: 'full-bar', label: 'Full Bar' },
  { id: 'minimal-dots', label: 'Minimal Dots' },
];

const FULL_PLAYER_STYLES: Array<{ id: PlayerStyle; label: string }> = [
  { id: 'big', label: 'Classic Square' },
  { id: 'round', label: 'Rotating Disc' },
  { id: 'full-cover', label: 'Big Cover' },
  { id: 'vinyl', label: 'Vinyl Record' },
  { id: 'cassette', label: 'Cassette Tape' },
];

const MINI_PLAYER_STYLES: Array<{ id: MiniPlayerStyle; label: string }> = [
  { id: 'floating-glass', label: 'Floating Glass' },
  { id: 'bottom-bar', label: 'Bottom Bar' },
  { id: 'circle-bubble', label: 'Circle Bubble' },
];

const VISUALIZER_STYLES: Array<{ id: VisualizerStyle; label: string }> = [
  { id: 'bars', label: 'Bars' },
  { id: 'wave', label: 'Wave' },
  { id: 'circle', label: 'Circle' },
  { id: 'none', label: 'None' },
];

const GREETING_STYLES: Array<{ id: GreetingStyle; label: string }> = [
  { id: 'classic', label: 'Classic' },
  { id: 'minimal', label: 'Minimal' },
  { id: 'poetic', label: 'Poetic' },
  { id: 'time-emoji', label: 'With Emoji' },
];

const ANIM_SPEEDS: Array<{ id: AnimationSpeed; label: string }> = [
  { id: 'slow', label: 'Slow Smooth' },
  { id: 'normal', label: 'Normal' },
  { id: 'fast', label: 'Fast Snappy' },
];

const PAGE_TRANSITIONS: Array<{ id: PageTransitionStyle; label: string }> = [
  { id: 'fade', label: 'Fade' },
  { id: 'slide', label: 'Slide' },
  { id: 'zoom', label: 'Zoom' },
];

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
        <span className="glass-text-secondary text-[11px] font-medium tabular-nums">
          {display}
        </span>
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
  const [tab, setTab] = useState<StudioTab>('all');
  const [uploadErr, setUploadErr] = useState<string | null>(null);
  const bgInputRef = useRef<HTMLInputElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const show = (section: Exclude<StudioTab, 'all'>) => tab === 'all' || tab === section;

  const handleUploadBg = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadErr(null);
    if (!file.type.startsWith('image/')) {
      setUploadErr('Please select an image file.');
      return;
    }
    try {
      const url = await compressImageFile(file, 1280, 0.8);
      onUpdate({ backgroundImage: url, bgMode: 'photo' });
    } catch {
      setUploadErr('Could not load that image.');
    }
    e.target.value = '';
  };

  const handleUploadAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return;
    try {
      const url = await compressImageFile(file, 360, 0.82);
      onUpdate({ profilePhoto: url });
    } catch {
      // Ignore
    }
    e.target.value = '';
  };

  const handleSurpriseMe = () => {
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    const theme = pick(THEME_PRESETS);
    const bgChoices: BackgroundMode[] = ['gradient', 'animated-gradient', 'stars', 'snow', 'bubbles'];
    const fontChoices = FONT_STYLES.map((f) => f.id);
    const navChoices: NavStyleId[] = ['floating-pill', 'floating-circle', 'full-bar', 'minimal-dots'];
    const playerChoices: PlayerStyle[] = ['big', 'round', 'full-cover', 'vinyl', 'cassette'];
    const miniChoices: MiniPlayerStyle[] = ['floating-glass', 'bottom-bar', 'circle-bubble'];
    const vizChoices: VisualizerStyle[] = ['bars', 'wave', 'circle'];
    const transChoices: PageTransitionStyle[] = ['fade', 'slide', 'zoom'];

    onApplyTheme(theme.id);
    onUpdate({
      bgMode: pick(bgChoices),
      fontStyle: pick(fontChoices),
      navStyle: pick(navChoices),
      playerStyle: pick(playerChoices),
      miniPlayerStyle: pick(miniChoices),
      visualizerStyle: pick(vizChoices),
      pageTransition: pick(transChoices),
      cornerRadius: 16 + Math.floor(Math.random() * 18),
      borderGlow: 30 + Math.floor(Math.random() * 60),
    });
  };

  const previewGreeting = buildGreeting(settings.greetingStyle, settings.userName);
  const previewBgImg =
    settings.bgMode === 'cover-blur' && currentSong
      ? currentSong.thumbnail
      : settings.backgroundImage || DEFAULT_WALLPAPER;

  return (
    <div className="animate-fade-in space-y-4 pb-6">
      {/* Studio header */}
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

      {/* Sticky Live Preview Card */}
      <div className="sticky top-2 z-20">
        <div
          className="liquid-glass-strong relative overflow-hidden p-3.5"
          style={{ borderRadius: `${settings.cornerRadius}px` }}
          aria-label="Live theme preview"
        >
          {settings.bgMode === 'photo' || settings.bgMode === 'cover-blur' ? (
            <img
              src={previewBgImg}
              alt=""
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
              style={{ filter: `blur(${Math.max(4, settings.bgBlur / 2)}px)` }}
            />
          ) : null}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: `linear-gradient(125deg, rgba(var(--accent-rgb), 0.28) 0%, transparent 55%, rgba(0,0,0,0.35) 100%)`,
            }}
          />

          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              {settings.profilePhoto ? (
                <img
                  src={settings.profilePhoto}
                  alt="Profile preview"
                  className="h-10 w-10 shrink-0 rounded-full border border-white/40 object-cover"
                />
              ) : (
                <GlassLogo size={38} isPlaying={isPlaying} />
              )}
              <div className="min-w-0">
                <p className="glass-text-muted truncate text-[10px] font-medium">
                  {previewGreeting}
                </p>
                <p className="font-display glass-text-primary truncate text-sm font-bold leading-tight">
                  {currentSong ? currentSong.title : settings.splashText || 'EchoGlass'}
                </p>
                <p className="glass-text-secondary truncate text-[11px]">
                  {settings.bgMode.replace('-', ' ')} · {settings.playerStyle}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <AudioVisualizer style={settings.visualizerStyle} isPlaying={isPlaying} compact />
              <span
                className="h-6 w-6 rounded-full border border-white/40 shadow-md"
                style={{ backgroundColor: effectiveAccentColor }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Category filter strip */}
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
                background: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.08)',
                color: active ? '#061016' : 'var(--text-primary)',
                borderColor: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.16)',
              }}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* 1. THEME PRESETS */}
      {show('themes') && (
        <section className="liquid-glass space-y-3 p-4">
          <div>
            <h2 className="font-display glass-text-primary text-[15px] font-semibold">
              Theme Presets
            </h2>
            <p className="glass-text-muted text-xs">One tap updates colors, glass tint, and glow</p>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {THEME_PRESETS.map((preset) => {
              const active = settings.themePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onApplyTheme(preset.id)}
                  className="flex flex-col items-center gap-1.5 rounded-2xl border p-2 text-center transition-all active:scale-95"
                  style={{
                    background: active ? 'rgba(var(--accent-rgb), 0.18)' : 'rgba(255,255,255,0.05)',
                    borderColor: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                  }}
                >
                  <span
                    className="h-8 w-full rounded-xl shadow-inner"
                    style={{ background: preset.swatch }}
                  />
                  <span className="glass-text-primary line-clamp-2 text-[10.5px] font-semibold leading-tight">
                    {preset.name}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 2. LIVE BACKGROUND */}
      {show('background') && (
        <section className="liquid-glass space-y-4 p-4">
          <div>
            <h2 className="font-display glass-text-primary text-[15px] font-semibold">
              Live Background
            </h2>
            <p className="glass-text-muted text-xs">
              Choose static, animated, photo, or particle backgrounds
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {BG_MODES.map((m) => {
              const active = settings.bgMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onUpdate({ bgMode: m.id })}
                  className="rounded-full border px-3 py-2 text-xs font-semibold transition-all active:scale-95"
                  style={{
                    background: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.07)',
                    color: active ? '#061016' : 'var(--text-primary)',
                    borderColor: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.16)',
                  }}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          <input
            ref={bgInputRef}
            type="file"
            accept="image/*"
            onChange={handleUploadBg}
            className="hidden"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => bgInputRef.current?.click()}
              className="liquid-glass-button glass-text-primary flex h-10 flex-1 items-center justify-center gap-2 rounded-full text-xs font-semibold"
            >
              <ImagePlus className="h-4 w-4" />
              <span>{settings.backgroundImage ? 'Change Photo' : 'Upload My Photo'}</span>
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
          {uploadErr && <p className="text-xs text-rose-400">{uploadErr}</p>}

          <div className="space-y-3 pt-1">
            <StudioSlider
              id="studio-bg-blur"
              label="Background Blur"
              value={settings.bgBlur}
              min={0}
              max={40}
              step={1}
              display={`${settings.bgBlur}px`}
              onChange={(bgBlur) => onUpdate({ bgBlur })}
            />
            <StudioSlider
              id="studio-bg-darkness"
              label="Background Darkness"
              value={settings.bgDarkness}
              min={0}
              max={85}
              step={1}
              display={`${settings.bgDarkness}%`}
              onChange={(bgDarkness) => onUpdate({ bgDarkness })}
            />
            <StudioSlider
              id="studio-bg-transparency"
              label="Glass Transparency"
              value={settings.glassOpacity}
              min={0.08}
              max={0.72}
              step={0.01}
              display={`${Math.round(settings.glassOpacity * 100)}%`}
              onChange={(glassOpacity) => onUpdate({ glassOpacity })}
            />
          </div>
        </section>
      )}

      {/* 3. GLASS CONTROL */}
      {show('glass') && (
        <section className="liquid-glass space-y-3.5 p-4">
          <h2 className="font-display glass-text-primary text-[15px] font-semibold">
            Glass Control
          </h2>
          <StudioSlider
            id="studio-glass-blur"
            label="Glass Blur"
            value={settings.blurAmount}
            min={4}
            max={44}
            step={1}
            display={`${settings.blurAmount}px`}
            onChange={(blurAmount) => onUpdate({ blurAmount })}
          />
          <StudioSlider
            id="studio-glass-opacity"
            label="Glass Opacity"
            value={settings.glassOpacity}
            min={0.08}
            max={0.72}
            step={0.01}
            display={`${Math.round(settings.glassOpacity * 100)}%`}
            onChange={(glassOpacity) => onUpdate({ glassOpacity })}
          />
          <StudioSlider
            id="studio-border-glow"
            label="Border Glow"
            value={settings.borderGlow}
            min={0}
            max={100}
            step={1}
            display={`${settings.borderGlow}%`}
            onChange={(borderGlow) => onUpdate({ borderGlow })}
          />
          <StudioSlider
            id="studio-corner-radius"
            label="Corner Roundness"
            value={settings.cornerRadius}
            min={8}
            max={36}
            step={1}
            display={`${settings.cornerRadius}px`}
            onChange={(cornerRadius) => onUpdate({ cornerRadius })}
          />
          <StudioSlider
            id="studio-shadow-strength"
            label="Shadow Strength"
            value={settings.shadowStrength}
            min={0}
            max={100}
            step={1}
            display={`${settings.shadowStrength}%`}
            onChange={(shadowStrength) => onUpdate({ shadowStrength })}
          />
        </section>
      )}

      {/* 4. FONT STYLE */}
      {show('fonts') && (
        <section className="liquid-glass space-y-3.5 p-4">
          <h2 className="font-display glass-text-primary text-[15px] font-semibold">
            Font Style
          </h2>
          <div className="grid grid-cols-2 gap-2">
            {FONT_STYLES.map((font) => {
              const active = settings.fontStyle === font.id;
              return (
                <button
                  key={font.id}
                  type="button"
                  onClick={() => onUpdate({ fontStyle: font.id })}
                  className="rounded-2xl border p-3 text-left transition-all active:scale-95"
                  style={{
                    background: active ? 'rgba(var(--accent-rgb), 0.18)' : 'rgba(255,255,255,0.06)',
                    borderColor: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                  }}
                >
                  <p
                    className="glass-text-primary text-sm font-bold leading-tight"
                    style={{ fontFamily: font.displayFont }}
                  >
                    {font.label}
                  </p>
                  <p className="glass-text-muted mt-0.5 text-[11px]">{font.sample}</p>
                </button>
              );
            })}
          </div>
          <StudioSlider
            id="studio-font-size"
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

      {/* 5. BOTTOM NAV STYLE */}
      {show('nav') && (
        <section className="liquid-glass space-y-3.5 p-4">
          <h2 className="font-display glass-text-primary text-[15px] font-semibold">
            Bottom Nav Style
          </h2>
          <div className="grid grid-cols-2 gap-2">
            {NAV_STYLES.map((item) => {
              const active = settings.navStyle === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onUpdate({ navStyle: item.id })}
                  className="h-11 rounded-2xl border text-xs font-semibold transition-all active:scale-95"
                  style={{
                    background: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.06)',
                    color: active ? '#061016' : 'var(--text-primary)',
                    borderColor: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                  }}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
          <StudioSlider
            id="studio-nav-size"
            label="Nav Size"
            value={settings.navScale}
            min={0.88}
            max={1.16}
            step={0.02}
            display={`${Math.round(settings.navScale * 100)}%`}
            onChange={(navScale) => onUpdate({ navScale })}
          />
        </section>
      )}

      {/* 6. PLAYER STYLE (Full & Mini) */}
      {show('player') && (
        <section className="liquid-glass space-y-4 p-4">
          <div className="space-y-2.5">
            <h2 className="font-display glass-text-primary text-[15px] font-semibold">
              Full Player Style
            </h2>
            <div className="grid grid-cols-2 gap-2">
              {FULL_PLAYER_STYLES.map((item) => {
                const active = settings.playerStyle === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onUpdate({ playerStyle: item.id })}
                    className="h-11 rounded-2xl border text-xs font-semibold transition-all active:scale-95"
                    style={{
                      background: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.06)',
                      color: active ? '#061016' : 'var(--text-primary)',
                      borderColor: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                    }}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5">
            <h3 className="font-display glass-text-primary text-sm font-semibold">
              Mini Player Style
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {MINI_PLAYER_STYLES.map((item) => {
                const active = settings.miniPlayerStyle === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onUpdate({ miniPlayerStyle: item.id })}
                    className="h-11 rounded-2xl border px-1 text-[11px] font-semibold transition-all active:scale-95"
                    style={{
                      background: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.06)',
                      color: active ? '#061016' : 'var(--text-primary)',
                      borderColor: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                    }}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 7. VISUALIZER */}
      {show('visualizer') && (
        <section className="liquid-glass space-y-3 p-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display glass-text-primary text-[15px] font-semibold">
                Visualizer
              </h2>
              <p className="glass-text-muted text-xs">Moves with playback and matches theme</p>
            </div>
            <AudioVisualizer style={settings.visualizerStyle} isPlaying={isPlaying} compact />
          </div>
          <div className="grid grid-cols-4 gap-2">
            {VISUALIZER_STYLES.map((item) => {
              const active = settings.visualizerStyle === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onUpdate({ visualizerStyle: item.id })}
                  className="h-10 rounded-2xl border text-xs font-semibold transition-all active:scale-95"
                  style={{
                    background: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.06)',
                    color: active ? '#061016' : 'var(--text-primary)',
                    borderColor: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                  }}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 8. PERSONAL TOUCH */}
      {show('personal') && (
        <section className="liquid-glass space-y-4 p-4">
          <h2 className="font-display glass-text-primary text-[15px] font-semibold">
            Personal Touch
          </h2>

          {/* Profile photo */}
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/*"
            onChange={handleUploadAvatar}
            className="hidden"
          />
          <div className="flex items-center gap-3">
            {settings.profilePhoto ? (
              <img
                src={settings.profilePhoto}
                alt="Your profile"
                className="h-12 w-12 shrink-0 rounded-full border border-white/40 object-cover"
              />
            ) : (
              <div className="liquid-glass-subtle flex h-12 w-12 shrink-0 items-center justify-center rounded-full glass-text-secondary">
                <User className="h-5 w-5" />
              </div>
            )}
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              className="liquid-glass-button glass-text-primary h-10 flex-1 rounded-full text-xs font-semibold"
            >
              {settings.profilePhoto ? 'Change Profile Photo' : 'Set Profile Photo'}
            </button>
            {settings.profilePhoto && (
              <button
                type="button"
                onClick={() => onUpdate({ profilePhoto: null })}
                aria-label="Remove profile photo"
                className="liquid-glass-button flex h-10 w-10 items-center justify-center rounded-full text-rose-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="studio-user-name" className="glass-text-primary text-xs font-semibold">
              Your Name
            </label>
            <input
              id="studio-user-name"
              type="text"
              value={settings.userName}
              onChange={(e) => onUpdate({ userName: e.target.value })}
              placeholder="e.g. Aarav"
              className="liquid-glass-subtle glass-text-primary placeholder:glass-text-muted w-full rounded-2xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-white/30"
            />
          </div>

          <div className="space-y-2">
            <p className="glass-text-primary text-xs font-semibold">Greeting Style</p>
            <div className="grid grid-cols-2 gap-2">
              {GREETING_STYLES.map((item) => {
                const active = settings.greetingStyle === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onUpdate({ greetingStyle: item.id })}
                    className="h-10 rounded-2xl border text-xs font-semibold transition-all active:scale-95"
                    style={{
                      background: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.06)',
                      color: active ? '#061016' : 'var(--text-primary)',
                      borderColor: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                    }}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="studio-splash-text" className="glass-text-primary text-xs font-semibold">
              Splash Screen Text
            </label>
            <input
              id="studio-splash-text"
              type="text"
              value={settings.splashText}
              onChange={(e) => onUpdate({ splashText: e.target.value })}
              placeholder="EchoGlass"
              className="liquid-glass-subtle glass-text-primary placeholder:glass-text-muted w-full rounded-2xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-white/30"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="glass-text-primary text-xs font-semibold">Logo Glow Color</p>
              <label
                className="relative h-7 w-7 cursor-pointer overflow-hidden rounded-full border border-white/50"
                style={{ backgroundColor: settings.logoGlowColor }}
              >
                <input
                  type="color"
                  aria-label="Pick logo glow color"
                  value={settings.logoGlowColor}
                  onChange={(e) => onUpdate({ logoGlowColor: e.target.value })}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              {ACCENT_PRESETS.map((p) => {
                const active = settings.logoGlowColor.toLowerCase() === p.value.toLowerCase();
                return (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => onUpdate({ logoGlowColor: p.value })}
                    aria-label={`${p.name} logo glow`}
                    className="h-7 w-7 rounded-full transition-transform active:scale-90"
                    style={{
                      backgroundColor: p.value,
                      boxShadow: active ? `0 0 0 2px #fff, 0 0 12px ${p.value}` : undefined,
                    }}
                  />
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 9. ANIMATION */}
      {show('motion') && (
        <section className="liquid-glass space-y-4 p-4">
          <h2 className="font-display glass-text-primary text-[15px] font-semibold">
            Animation
          </h2>

          <div className="space-y-2">
            <p className="glass-text-primary text-xs font-semibold">Animation Speed</p>
            <div className="grid grid-cols-3 gap-2">
              {ANIM_SPEEDS.map((item) => {
                const active = settings.animSpeed === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onUpdate({ animSpeed: item.id })}
                    className="h-10 rounded-2xl border px-1 text-[11px] font-semibold transition-all active:scale-95"
                    style={{
                      background: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.06)',
                      color: active ? '#061016' : 'var(--text-primary)',
                      borderColor: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                    }}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="glass-text-primary text-xs font-semibold">Page Transition</p>
            <div className="grid grid-cols-3 gap-2">
              {PAGE_TRANSITIONS.map((item) => {
                const active = settings.pageTransition === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onUpdate({ pageTransition: item.id })}
                    className="h-10 rounded-2xl border text-xs font-semibold transition-all active:scale-95"
                    style={{
                      background: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.06)',
                      color: active ? '#061016' : 'var(--text-primary)',
                      borderColor: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                    }}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 10. RESET & SURPRISE ME */}
      <div className="grid grid-cols-2 gap-2.5 pt-1">
        <button
          type="button"
          onClick={onReset}
          className="liquid-glass-button glass-text-primary flex h-12 items-center justify-center gap-2 rounded-full text-sm font-semibold"
        >
          <RotateCcw className="h-4 w-4" />
          <span>Reset Default</span>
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
