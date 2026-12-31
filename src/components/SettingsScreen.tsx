import {
  BatteryCharging,
  CheckCircle2,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Heart,
  Headphones,
  History,
  ImagePlus,
  KeyRound,
  Loader2,
  Moon,
  Music2,
  Palette,
  Radio,
  RotateCcw,
  Sliders,
  Sparkles,
  Sun,
  Trash2,
  Wifi,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { ACCENT_PRESETS, APP_VERSION, EQ_PRESETS, STORAGE_KEYS, YOUTUBE_API_KEY } from '../config';
import { openNativeBatterySettings } from '../services/nativeMedia';
import { testYouTubeApiKey } from '../services/youtube';
import type { AppSettings, MusicSource, PlayerStyle } from '../types';
import { CyberpunkHudSettings } from './CyberpunkHudSettings';

interface SettingsScreenProps {
  settings: AppSettings;
  effectiveAccentColor: string;
  recentCount: number;
  isReloadingHome: boolean;
  onUpdate: (patch: Partial<AppSettings>) => void;
  onReset: () => void;
  onOpenEqualizer: () => void;
  onClearHistory: () => void;
  onOpenCustomize: () => void;
  onOpenSupport: () => void;
  onCheckForUpdates: () => Promise<'update' | 'force' | 'latest' | 'silent'>;
  onMusicSourceChange: (source: MusicSource) => Promise<void>;
  onYouTubeKeySaved: (key: string) => Promise<void>;
  onYouTubeKeyRemoved: () => Promise<void>;
  downloadsStorageText?: string;
  isHudTheme?: boolean;
}

const PLAYER_STYLE_OPTIONS: Array<{
  id: PlayerStyle;
  label: string;
  hint: string;
}> = [
  { id: 'big', label: 'Square Cover', hint: 'Rounded hero art' },
  { id: 'round', label: 'Rotating Disc', hint: 'Spinning glass ring' },
  { id: 'glass-card', label: 'Glass Card', hint: 'Framed glass plinth' },
];

function readSavedYouTubeKey(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEYS.youtubeApiKey) ?? '';
  } catch {
    return '';
  }
}

function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file'));
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        const maxSide = 1280;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          const ratio = Math.min(maxSide / width, maxSide / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function SettingsScreen({
  settings,
  effectiveAccentColor,
  recentCount,
  isReloadingHome,
  onUpdate,
  onReset,
  onOpenEqualizer,
  onClearHistory,
  onOpenCustomize,
  onOpenSupport,
  onCheckForUpdates,
  onMusicSourceChange,
  onYouTubeKeySaved,
  onYouTubeKeyRemoved,
  downloadsStorageText = '0 songs, 0 MB',
  isHudTheme = false,
}: SettingsScreenProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [clearedNote, setClearedNote] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateMessage, setUpdateMessage] = useState<string | null>(null);
  const [batteryHint, setBatteryHint] = useState<string | null>(null);

  // YouTube API Key state
  const [apiKeyInput, setApiKeyInput] = useState<string>(() => readSavedYouTubeKey());
  const [savedKeyExists, setSavedKeyExists] = useState<boolean>(() =>
    Boolean(readSavedYouTubeKey().trim())
  );
  const [showKey, setShowKey] = useState(false);
  const [keyBusy, setKeyBusy] = useState<'save' | 'test' | null>(null);
  const [keyStatus, setKeyStatus] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  const handleSaveKey = async () => {
    const trimmed = apiKeyInput.trim();
    if (!trimmed) {
      setKeyStatus({ type: 'error', text: 'Please paste your YouTube Data API v3 key first.' });
      return;
    }

    setKeyBusy('save');
    setKeyStatus(null);
    try {
      window.localStorage.setItem(STORAGE_KEYS.youtubeApiKey, trimmed);
      setSavedKeyExists(true);
    } catch {
      setKeyBusy(null);
      setKeyStatus({ type: 'error', text: 'Could not save key to localStorage.' });
      return;
    }

    const test = await testYouTubeApiKey(trimmed);
    if (test.ok) {
      setKeyStatus({
        type: 'success',
        text: `${test.message} — reloading Home songs...`,
      });
      await onYouTubeKeySaved(trimmed);
      setKeyStatus({
        type: 'success',
        text: 'Key Working - Songs Loaded',
      });
    } else {
      setKeyStatus({
        type: 'error',
        text: `Key saved, but test failed: ${test.message}`,
      });
    }
    setKeyBusy(null);
  };

  const handleTestKey = async () => {
    const keyToTest = apiKeyInput.trim() || readSavedYouTubeKey().trim() || YOUTUBE_API_KEY.trim();
    if (!keyToTest) {
      setKeyStatus({ type: 'error', text: 'No API key found. Enter one above to test.' });
      return;
    }

    setKeyBusy('test');
    setKeyStatus(null);
    const result = await testYouTubeApiKey(keyToTest);
    setKeyStatus({
      type: result.ok ? 'success' : 'error',
      text: result.message,
    });
    setKeyBusy(null);
  };

  const handleRemoveKey = async () => {
    try {
      window.localStorage.removeItem(STORAGE_KEYS.youtubeApiKey);
    } catch {
      // Ignore
    }
    setApiKeyInput('');
    setSavedKeyExists(false);
    setShowKey(false);
    setKeyStatus({
      type: 'info',
      text: YOUTUBE_API_KEY.trim()
        ? 'Saved key removed. Using config key.'
        : 'Saved key removed. Using built-in demo catalog.',
    });
    await onYouTubeKeyRemoved();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    if (!file.type.startsWith('image/')) {
      setUploadError('Please select a photo file.');
      return;
    }
    try {
      const compressed = await compressImageFile(file);
      onUpdate({ backgroundImage: compressed });
    } catch {
      setUploadError('Unable to load that photo. Try another image.');
    }
    e.target.value = '';
  };

  const handleClearHistory = () => {
    onClearHistory();
    setClearedNote(true);
    window.setTimeout(() => setClearedNote(false), 2000);
  };

  const opacityPercent = Math.round(settings.glassOpacity * 100);
  const eqLabel =
    EQ_PRESETS.find((p) => p.key === settings.equalizer.preset)?.label ?? 'Flat';

  if (isHudTheme) {
    return (
      <CyberpunkHudSettings
        settings={settings}
        recentCount={recentCount}
        isReloadingHome={isReloadingHome}
        downloadsStorageText={downloadsStorageText}
        onUpdate={onUpdate}
        onReset={onReset}
        onOpenEqualizer={onOpenEqualizer}
        onClearHistory={onClearHistory}
        onOpenCustomize={onOpenCustomize}
        onOpenSupport={onOpenSupport}
        onCheckForUpdates={onCheckForUpdates}
        onMusicSourceChange={onMusicSourceChange}
        onYouTubeKeySaved={onYouTubeKeySaved}
        onYouTubeKeyRemoved={onYouTubeKeyRemoved}
      />
    );
  }

  return (
    <div className="animate-fade-in space-y-5 pb-4">
      <header className="pt-2">
        <h1 className="font-display glass-text-primary text-[26px] font-bold tracking-tight">
          Customize
        </h1>
        <p className="glass-text-muted mt-0.5 text-xs">
          Personalize your glass atmosphere. Saved automatically.
        </p>
      </header>

      {/* Live glass sample + Customize Studio button */}
      <button
        type="button"
        onClick={onOpenCustomize}
        className="liquid-glass-strong flex w-full items-center justify-between gap-3 rounded-[30px] p-4 text-left transition-transform active:scale-[0.98]"
      >
        <div className="flex items-center gap-3">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
            style={{
              backgroundColor: 'var(--accent-color)',
              color: '#061016',
              boxShadow: `0 6px 18px ${effectiveAccentColor}66`,
            }}
          >
            <Palette className="h-5 w-5" />
          </div>
          <div>
            <p className="font-display glass-text-primary text-base font-bold">
              Customize Studio
            </p>
            <p className="glass-text-secondary text-xs">
              Themes, live backgrounds, fonts, nav & player styles
            </p>
          </div>
        </div>
        <ChevronRight className="glass-text-muted h-5 w-5 shrink-0" />
      </button>

      {/* Support the Developer (voluntary UPI) */}
      <button
        type="button"
        onClick={onOpenSupport}
        className="liquid-glass flex w-full items-center justify-between gap-3 rounded-[28px] p-4 text-left transition-transform active:scale-[0.98]"
      >
        <div className="flex items-center gap-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
            style={{
              background: 'rgba(var(--accent-rgb), 0.18)',
              color: 'var(--accent-color)',
            }}
          >
            <Heart className="h-[18px] w-[18px] fill-current" />
          </div>
          <div>
            <p className="font-display glass-text-primary text-[15px] font-semibold">
              Support the Developer
            </p>
            <p className="glass-text-muted text-xs">
              EchoGlass is free for everyone · Optional UPI support
            </p>
          </div>
        </div>
        <ChevronRight className="glass-text-muted h-4 w-4 shrink-0" />
      </button>

      {/* Music Source toggle (YouTube Music / Standard) */}
      <section className="liquid-glass space-y-3 rounded-[28px] p-4" aria-label="Music Source">
        <div className="flex items-center gap-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
            style={{
              background: 'rgba(var(--accent-rgb), 0.18)',
              color: 'var(--accent-color)',
            }}
          >
            {settings.musicSource === 'ytmusic' ? (
              <Music2 className="h-[18px] w-[18px]" />
            ) : (
              <Radio className="h-[18px] w-[18px]" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-display glass-text-primary text-[15px] font-semibold">
              Music Source
            </h2>
            <p className="glass-text-muted text-xs">
              {settings.musicSource === 'ytmusic'
                ? 'YouTube Music · No API quota required'
                : 'Standard · Uses YouTube Data API keys'}
            </p>
          </div>
        </div>

        <div className="liquid-glass-subtle grid grid-cols-2 rounded-full p-1">
          <button
            type="button"
            onClick={() => {
              if (settings.musicSource !== 'ytmusic') {
                onUpdate({ musicSource: 'ytmusic' });
                void onMusicSourceChange('ytmusic');
              }
            }}
            className="flex h-10 items-center justify-center gap-2 rounded-full text-xs font-semibold transition-all"
            style={
              settings.musicSource === 'ytmusic'
                ? { backgroundColor: 'var(--accent-color)', color: '#061016' }
                : { color: 'var(--text-secondary)' }
            }
          >
            <Music2 className="h-3.5 w-3.5" />
            <span>YouTube Music</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (settings.musicSource !== 'standard') {
                onUpdate({ musicSource: 'standard' });
                void onMusicSourceChange('standard');
              }
            }}
            className="flex h-10 items-center justify-center gap-2 rounded-full text-xs font-semibold transition-all"
            style={
              settings.musicSource === 'standard'
                ? { backgroundColor: 'var(--accent-color)', color: '#061016' }
                : { color: 'var(--text-secondary)' }
            }
          >
            <Radio className="h-3.5 w-3.5" />
            <span>Standard</span>
          </button>
        </div>
      </section>

      {/* YouTube API Key section */}
      <section className="liquid-glass space-y-3 rounded-[28px] p-4" aria-label="YouTube API Key">
        <div className="flex items-center gap-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
            style={{
              background: 'rgba(var(--accent-rgb), 0.18)',
              color: 'var(--accent-color)',
            }}
          >
            <KeyRound className="h-[18px] w-[18px]" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-display glass-text-primary text-[15px] font-semibold">
              YouTube API Key
            </h2>
            <p className="glass-text-muted text-xs">
              {savedKeyExists
                ? 'Saved on this device (comma-separate multiple keys for rotation)'
                : YOUTUBE_API_KEY.trim()
                  ? 'Using key from src/config.ts'
                  : 'Optional fallback · Comma-separate keys for auto rotation'}
            </p>
          </div>
        </div>

        <div className="relative flex items-center">
          <input
            type={showKey ? 'text' : 'password'}
            value={apiKeyInput}
            onChange={(e) => {
              setApiKeyInput(e.target.value);
              if (keyStatus) setKeyStatus(null);
            }}
            placeholder="AIzaSy..."
            autoComplete="off"
            spellCheck={false}
            aria-label="YouTube API Key"
            className="liquid-glass-subtle glass-text-primary placeholder:glass-text-muted w-full rounded-2xl py-3 pr-11 pl-4 text-sm focus:outline-none focus:ring-2 focus:ring-white/30"
          />
          <button
            type="button"
            onClick={() => setShowKey((prev) => !prev)}
            aria-label={showKey ? 'Hide API key' : 'Show API key'}
            className="glass-text-secondary absolute right-1.5 flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-white/10"
          >
            {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSaveKey}
            disabled={keyBusy !== null || isReloadingHome}
            className="accent-button flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full text-xs font-semibold disabled:opacity-50"
          >
            {keyBusy === 'save' || isReloadingHome ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : null}
            <span>Save</span>
          </button>

          <button
            type="button"
            onClick={handleTestKey}
            disabled={keyBusy !== null}
            className="liquid-glass-button glass-text-primary flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full text-xs font-semibold disabled:opacity-50"
          >
            {keyBusy === 'test' ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            <span>Test Key</span>
          </button>

          {(savedKeyExists || apiKeyInput.trim().length > 0) && (
            <button
              type="button"
              onClick={handleRemoveKey}
              disabled={keyBusy !== null}
              aria-label="Remove Key"
              className="liquid-glass-button flex h-11 items-center justify-center gap-1 rounded-full px-3.5 text-xs font-semibold text-rose-400 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="whitespace-nowrap">Remove Key</span>
            </button>
          )}
        </div>

        {keyStatus && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-2xl px-3 py-2 text-xs leading-snug"
            style={{
              background:
                keyStatus.type === 'success'
                  ? 'rgba(52, 211, 153, 0.16)'
                  : keyStatus.type === 'error'
                    ? 'rgba(244, 63, 94, 0.16)'
                    : 'rgba(255, 255, 255, 0.08)',
              color:
                keyStatus.type === 'success'
                  ? '#6ee7b7'
                  : keyStatus.type === 'error'
                    ? '#fda4af'
                    : 'var(--text-secondary)',
            }}
          >
            {keyStatus.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            ) : null}
            <span className="break-words">{keyStatus.text}</span>
          </div>
        )}
      </section>

      {/* Quick tools: Equalizer & History */}
      <section className="liquid-glass divide-y divide-white/10 overflow-hidden rounded-[28px]">
        <button
          type="button"
          onClick={onOpenEqualizer}
          className="flex w-full items-center justify-between gap-3 p-4 text-left transition-colors hover:bg-white/5 active:bg-white/10"
        >
          <div className="flex items-center gap-3">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
              style={{
                background: 'rgba(var(--accent-rgb), 0.18)',
                color: 'var(--accent-color)',
              }}
            >
              <Sliders className="h-[18px] w-[18px]" />
            </div>
            <div>
              <p className="glass-text-primary text-sm font-semibold">Equalizer & Bass Boost</p>
              <p className="glass-text-muted text-xs">
                {eqLabel}
                {settings.equalizer.bassBoost ? ' · Bass Boost On' : ''}
              </p>
            </div>
          </div>
          <ChevronRight className="glass-text-muted h-4 w-4 shrink-0" />
        </button>

        <div className="flex items-center justify-between gap-3 p-4">
          <div className="flex items-center gap-3">
            <div className="liquid-glass-subtle flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl glass-text-secondary">
              <History className="h-[18px] w-[18px]" />
            </div>
            <div>
              <p className="glass-text-primary text-sm font-semibold">Recently Played</p>
              <p className="glass-text-muted text-xs tabular-nums">
                {clearedNote
                  ? 'History cleared'
                  : `${recentCount} ${recentCount === 1 ? 'song' : 'songs'} stored`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClearHistory}
            disabled={recentCount === 0}
            className="liquid-glass-button glass-text-primary shrink-0 rounded-full px-3.5 py-2 text-xs font-semibold disabled:opacity-40"
          >
            Clear History
          </button>
        </div>
      </section>

      {/* Background photo uploader */}
      <section className="liquid-glass space-y-3 rounded-[28px] p-4">
        <div>
          <h2 className="font-display glass-text-primary text-[15px] font-semibold">
            App Background
          </h2>
          <p className="glass-text-muted text-xs">
            Choose a photo from your gallery to shine behind the glass
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
        />

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="accent-button flex h-11 flex-1 items-center justify-center gap-2 rounded-full text-sm font-semibold"
          >
            <ImagePlus className="h-4 w-4" />
            <span>{settings.backgroundImage ? 'Change photo' : 'Upload photo'}</span>
          </button>
          {settings.backgroundImage && (
            <button
              type="button"
              onClick={() => onUpdate({ backgroundImage: null })}
              aria-label="Remove custom background"
              className="liquid-glass-button flex h-11 w-11 shrink-0 items-center justify-center rounded-full glass-text-primary"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
        {uploadError && <p className="text-xs text-rose-400">{uploadError}</p>}
      </section>

      {/* Dynamic color toggle */}
      <section className="liquid-glass flex items-center justify-between gap-3 rounded-[28px] p-4">
        <div className="flex items-center gap-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
            style={{
              background: settings.dynamicColor
                ? 'rgba(var(--accent-rgb), 0.2)'
                : 'rgba(255,255,255,0.08)',
              color: settings.dynamicColor ? 'var(--accent-color)' : 'var(--text-secondary)',
            }}
          >
            <Sparkles className="h-[18px] w-[18px]" />
          </div>
          <div>
            <h2 className="font-display glass-text-primary text-[15px] font-semibold">
              Dynamic Color
            </h2>
            <p className="glass-text-muted text-xs">
              Match accent and glass glow to the playing song cover
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={settings.dynamicColor}
          onClick={() => onUpdate({ dynamicColor: !settings.dynamicColor })}
          className="relative h-8 w-14 shrink-0 rounded-full border transition-colors duration-200"
          style={{
            backgroundColor: settings.dynamicColor
              ? 'var(--accent-color)'
              : 'rgba(255,255,255,0.14)',
            borderColor: settings.dynamicColor
              ? 'var(--accent-color)'
              : 'rgba(255,255,255,0.22)',
          }}
        >
          <span
            className="absolute top-1 left-1 h-5.5 w-5.5 rounded-full bg-white shadow-md transition-transform duration-200"
            style={{
              transform: settings.dynamicColor ? 'translateX(22px)' : 'translateX(0)',
            }}
          />
        </button>
      </section>

      {/* Data Saver toggle (144p ON / 360p OFF) */}
      <section className="liquid-glass flex items-center justify-between gap-3 rounded-[28px] p-4">
        <div className="flex items-center gap-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
            style={{
              background: settings.dataSaver
                ? 'rgba(var(--accent-rgb), 0.2)'
                : 'rgba(255,255,255,0.08)',
              color: settings.dataSaver ? 'var(--accent-color)' : 'var(--text-secondary)',
            }}
          >
            <Wifi className="h-[18px] w-[18px]" />
          </div>
          <div>
            <h2 className="font-display glass-text-primary text-[15px] font-semibold">
              Data Saver
            </h2>
            <p className="glass-text-muted text-xs">
              {settings.dataSaver
                ? 'ON · Lower quality hint for smooth low-data playback'
                : 'OFF · Auto adaptive quality for buffer-free playback'}
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={settings.dataSaver}
          aria-label="Toggle Data Saver"
          onClick={() => onUpdate({ dataSaver: !settings.dataSaver })}
          className="relative h-8 w-14 shrink-0 rounded-full border transition-colors duration-200"
          style={{
            backgroundColor: settings.dataSaver
              ? 'var(--accent-color)'
              : 'rgba(255,255,255,0.14)',
            borderColor: settings.dataSaver
              ? 'var(--accent-color)'
              : 'rgba(255,255,255,0.22)',
          }}
        >
          <span
            className="absolute top-1 left-1 h-5.5 w-5.5 rounded-full bg-white shadow-md transition-transform duration-200"
            style={{
              transform: settings.dataSaver ? 'translateX(22px)' : 'translateX(0)',
            }}
          />
        </button>
      </section>

      {/* Background Play & Battery Optimization */}
      <section className="liquid-glass space-y-3 rounded-[28px] p-4" aria-label="Background Play">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
              style={{
                background: settings.backgroundPlay
                  ? 'rgba(var(--accent-rgb), 0.2)'
                  : 'rgba(255,255,255,0.08)',
                color: settings.backgroundPlay ? 'var(--accent-color)' : 'var(--text-secondary)',
              }}
            >
              <Headphones className="h-[18px] w-[18px]" />
            </div>
            <div>
              <h2 className="font-display glass-text-primary text-[15px] font-semibold">
                Background Play
              </h2>
              <p className="glass-text-muted text-xs">
                {settings.backgroundPlay
                  ? 'ON · Keep music playing with lock screen controls'
                  : 'OFF · Pause music when leaving the app'}
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.backgroundPlay}
            aria-label="Toggle Background Play"
            onClick={() => onUpdate({ backgroundPlay: !settings.backgroundPlay })}
            className="relative h-8 w-14 shrink-0 rounded-full border transition-colors duration-200"
            style={{
              backgroundColor: settings.backgroundPlay
                ? 'var(--accent-color)'
                : 'rgba(255,255,255,0.14)',
              borderColor: settings.backgroundPlay
                ? 'var(--accent-color)'
                : 'rgba(255,255,255,0.22)',
            }}
          >
            <span
              className="absolute top-1 left-1 h-5.5 w-5.5 rounded-full bg-white shadow-md transition-transform duration-200"
              style={{
                transform: settings.backgroundPlay ? 'translateX(22px)' : 'translateX(0)',
              }}
            />
          </button>
        </div>

        <div className="liquid-glass-subtle space-y-2.5 rounded-2xl p-3">
          <p className="glass-text-secondary text-xs leading-relaxed">
            If music stops in background, set battery to Unrestricted.
          </p>
          <button
            type="button"
            onClick={() => {
              const opened = openNativeBatterySettings();
              if (!opened) {
                setBatteryHint('Open battery settings in the EchoGlass Android app.');
              } else {
                setBatteryHint(null);
              }
            }}
            className="liquid-glass-button glass-text-primary flex h-10 w-full items-center justify-center gap-2 rounded-full text-xs font-semibold"
          >
            <BatteryCharging className="h-4 w-4" />
            <span>Fix Background Play</span>
          </button>
          {batteryHint && (
            <p className="glass-text-muted text-center text-[11px]">{batteryHint}</p>
          )}
        </div>
      </section>

      {/* Download Quality (Normal / High) */}
      <section className="liquid-glass space-y-3 rounded-[28px] p-4" aria-label="Download quality">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
              style={{
                background: 'rgba(52, 211, 153, 0.16)',
                color: '#34d399',
              }}
            >
              <Download className="h-[18px] w-[18px]" />
            </div>
            <div>
              <h2 className="font-display glass-text-primary text-[15px] font-semibold">
                Download quality
              </h2>
              <p className="glass-text-muted text-xs tabular-nums">
                {downloadsStorageText} used offline
              </p>
            </div>
          </div>
        </div>
        <div className="liquid-glass-subtle grid grid-cols-2 rounded-full p-1">
          <button
            type="button"
            onClick={() => onUpdate({ downloadQuality: 'normal' })}
            className="h-10 rounded-full text-xs font-semibold transition-all"
            style={
              settings.downloadQuality === 'normal'
                ? { backgroundColor: 'var(--accent-color)', color: '#061016' }
                : { color: 'var(--text-secondary)' }
            }
          >
            Normal (~128 kbps)
          </button>
          <button
            type="button"
            onClick={() => onUpdate({ downloadQuality: 'high' })}
            className="h-10 rounded-full text-xs font-semibold transition-all"
            style={
              settings.downloadQuality === 'high'
                ? { backgroundColor: 'var(--accent-color)', color: '#061016' }
                : { color: 'var(--text-secondary)' }
            }
          >
            High (Best audio)
          </button>
        </div>
      </section>

      {/* Glass opacity & blur sliders */}
      <section className="liquid-glass space-y-5 rounded-[28px] p-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label htmlFor="opacity-slider" className="glass-text-primary text-sm font-semibold">
              Glass Transparency
            </label>
            <span className="glass-text-secondary text-xs font-medium tabular-nums">
              {opacityPercent}%
            </span>
          </div>
          <input
            id="opacity-slider"
            type="range"
            min={0.08}
            max={0.72}
            step={0.01}
            value={settings.glassOpacity}
            onChange={(e) => onUpdate({ glassOpacity: Number(e.target.value) })}
            className="glass-slider w-full"
            style={{
              background: `linear-gradient(to right, var(--accent-color) ${((settings.glassOpacity - 0.08) / 0.64) * 100}%, rgba(255,255,255,0.2) ${((settings.glassOpacity - 0.08) / 0.64) * 100}%)`,
              height: '6px',
              borderRadius: '9999px',
            }}
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label htmlFor="blur-slider" className="glass-text-primary text-sm font-semibold">
              Blur Amount
            </label>
            <span className="glass-text-secondary text-xs font-medium tabular-nums">
              {settings.blurAmount}px
            </span>
          </div>
          <input
            id="blur-slider"
            type="range"
            min={4}
            max={44}
            step={1}
            value={settings.blurAmount}
            onChange={(e) => onUpdate({ blurAmount: Number(e.target.value) })}
            className="glass-slider w-full"
            style={{
              background: `linear-gradient(to right, var(--accent-color) ${((settings.blurAmount - 4) / 40) * 100}%, rgba(255,255,255,0.2) ${((settings.blurAmount - 4) / 40) * 100}%)`,
              height: '6px',
              borderRadius: '9999px',
            }}
          />
        </div>
      </section>

      {/* Glass mode toggle (Dark / Light) */}
      <section className="liquid-glass space-y-3 rounded-[28px] p-4">
        <h2 className="font-display glass-text-primary text-[15px] font-semibold">
          Glass Mode
        </h2>
        <div className="liquid-glass-subtle grid grid-cols-2 rounded-full p-1">
          <button
            type="button"
            onClick={() => onUpdate({ themeMode: 'dark' })}
            className="flex h-10 items-center justify-center gap-2 rounded-full text-sm font-semibold transition-all"
            style={
              settings.themeMode === 'dark'
                ? { backgroundColor: 'var(--accent-color)', color: '#061016' }
                : { color: 'var(--text-secondary)' }
            }
          >
            <Moon className="h-4 w-4" />
            <span>Dark Glass</span>
          </button>
          <button
            type="button"
            onClick={() => onUpdate({ themeMode: 'light' })}
            className="flex h-10 items-center justify-center gap-2 rounded-full text-sm font-semibold transition-all"
            style={
              settings.themeMode === 'light'
                ? { backgroundColor: 'var(--accent-color)', color: '#061016' }
                : { color: 'var(--text-secondary)' }
            }
          >
            <Sun className="h-4 w-4" />
            <span>Light Glass</span>
          </button>
        </div>
      </section>

      {/* Manual accent color picker */}
      <section className="liquid-glass space-y-3 rounded-[28px] p-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display glass-text-primary text-[15px] font-semibold">
              Accent Color
            </h2>
            <p className="glass-text-muted text-xs">
              {settings.dynamicColor
                ? 'Used when Dynamic Color is turned off'
                : 'Applied to buttons, player, and active tabs'}
            </p>
          </div>
          <label
            className="relative flex h-9 w-9 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-white/50 shadow-md"
            style={{ backgroundColor: settings.accentColor }}
            title="Pick custom color"
          >
            <input
              type="color"
              aria-label="Pick custom accent color"
              value={settings.accentColor}
              onChange={(e) => onUpdate({ accentColor: e.target.value, dynamicColor: false })}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          {ACCENT_PRESETS.map((preset) => {
            const active =
              !settings.dynamicColor &&
              settings.accentColor.toLowerCase() === preset.value.toLowerCase();
            return (
              <button
                key={preset.value}
                type="button"
                onClick={() => onUpdate({ accentColor: preset.value, dynamicColor: false })}
                aria-label={`${preset.name} accent color`}
                className="flex h-9 w-9 items-center justify-center rounded-full transition-transform active:scale-90"
                style={{
                  backgroundColor: preset.value,
                  boxShadow: active
                    ? `0 0 0 2px rgba(255,255,255,0.9), 0 0 14px ${preset.value}99`
                    : 'inset 0 1px 2px rgba(255,255,255,0.35)',
                }}
              />
            );
          })}
        </div>
      </section>

      {/* Player style selector */}
      <section className="liquid-glass space-y-3 rounded-[28px] p-4">
        <div>
          <h2 className="font-display glass-text-primary text-[15px] font-semibold">
            Player Style
          </h2>
          <p className="glass-text-muted text-xs">
            Choose Square Cover, Rotating Disc, or Glass Card
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {PLAYER_STYLE_OPTIONS.map((option) => {
            const active = settings.playerStyle === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onUpdate({ playerStyle: option.id })}
                className="flex flex-col items-center gap-2 rounded-[22px] border p-2.5 text-center transition-all active:scale-95"
                style={{
                  background: active ? 'rgba(var(--accent-rgb), 0.16)' : 'rgba(255,255,255,0.06)',
                  borderColor: active ? 'var(--accent-color)' : 'rgba(255,255,255,0.14)',
                }}
              >
                <div className="flex h-14 w-full items-center justify-center rounded-2xl bg-black/25">
                  {option.id === 'big' && (
                    <div className="h-10 w-10 rounded-xl bg-white/35 shadow-inner" />
                  )}
                  {option.id === 'round' && (
                    <div className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-white/45 bg-white/20">
                      <div className="h-2.5 w-2.5 rounded-full bg-white/80" />
                    </div>
                  )}
                  {option.id === 'glass-card' && (
                    <div className="flex h-11 w-10 flex-col items-center justify-center gap-1 rounded-xl border border-white/45 bg-white/15 p-1">
                      <div className="h-5 w-7 rounded-md bg-white/45" />
                      <div className="h-1 w-6 rounded-full bg-white/50" />
                    </div>
                  )}
                </div>
                <div>
                  <p className="glass-text-primary text-[11.5px] font-semibold leading-tight">
                    {option.label}
                  </p>
                  <p className="glass-text-muted mt-0.5 text-[10px] leading-tight">
                    {option.hint}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Check for Updates */}
      <section className="liquid-glass space-y-3 rounded-[28px] p-4" aria-label="App Updates">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
              style={{
                background: 'rgba(var(--accent-rgb), 0.18)',
                color: 'var(--accent-color)',
              }}
            >
              <Download className="h-[18px] w-[18px]" />
            </div>
            <div>
              <h2 className="font-display glass-text-primary text-[15px] font-semibold">
                App Updates
              </h2>
              <p className="glass-text-muted text-xs">
                {updateMessage ?? `Installed: v${APP_VERSION}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={checkingUpdate}
            onClick={async () => {
              setCheckingUpdate(true);
              setUpdateMessage(null);
              const result = await onCheckForUpdates();
              if (result === 'latest') {
                setUpdateMessage('You are on the latest version');
              }
              setCheckingUpdate(false);
            }}
            className="liquid-glass-button glass-text-primary flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold disabled:opacity-50"
          >
            {checkingUpdate ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            <span>Check for Updates</span>
          </button>
        </div>
      </section>

      {/* Reset to default */}
      <button
        type="button"
        onClick={onReset}
        className="liquid-glass-button glass-text-primary flex h-12 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold"
      >
        <RotateCcw className="h-4 w-4" />
        <span>Reset to default</span>
      </button>

      {/* About EchoGlass */}
      <section className="liquid-glass space-y-3 rounded-[28px] p-4" aria-label="About EchoGlass">
        <div className="space-y-1.5">
          <h2 className="font-display glass-text-primary text-[15px] font-semibold">
            About EchoGlass
          </h2>
          <p className="glass-text-secondary text-xs leading-relaxed">
            EchoGlass is a music player made for a beautiful listening experience.
          </p>
        </div>

        <div className="space-y-1">
          <h3 className="glass-text-primary text-xs font-semibold">Where do songs come from?</h3>
          <p className="glass-text-secondary text-xs leading-relaxed">
            Songs are streamed from public sources on the internet.
            <br />
            EchoGlass does not own, upload, or store any song on its own server.
            <br />
            All songs, album art, and lyrics belong to their original artists and companies.
          </p>
        </div>

        <div className="space-y-1">
          <h3 className="glass-text-primary text-xs font-semibold">Downloads</h3>
          <p className="glass-text-secondary text-xs leading-relaxed">
            Downloaded songs are saved only on your phone, for your personal use.
            <br />
            Please do not share or sell downloaded songs.
          </p>
        </div>

        <div className="space-y-1">
          <h3 className="glass-text-primary text-xs font-semibold">Copyright</h3>
          <p className="glass-text-secondary text-xs leading-relaxed">
            If you are an artist or company and want your content removed,
            <br />
            contact us and we will remove it quickly.
            <br />
            Email:{' '}
            <a
              href="mailto:deepanshudev1509@gmail.com"
              className="underline decoration-white/30 underline-offset-2"
              style={{ color: 'var(--accent-color)' }}
            >
              deepanshudev1509@gmail.com
            </a>
          </p>
        </div>

        <div className="border-t border-white/10 pt-2.5 text-xs leading-relaxed">
          <p className="glass-text-primary font-medium">Made with love by Deepanshu</p>
          <p className="glass-text-muted tabular-nums">Version: {APP_VERSION}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <a
            href="https://echo-glass-website.vercel.app/privacy"
            target="_blank"
            rel="noopener noreferrer"
            className="liquid-glass-button glass-text-primary rounded-full px-3.5 py-1.5 text-[11px] font-semibold"
          >
            Privacy Policy
          </a>
          <a
            href="https://echo-glass-website.vercel.app/terms"
            target="_blank"
            rel="noopener noreferrer"
            className="liquid-glass-button glass-text-primary rounded-full px-3.5 py-1.5 text-[11px] font-semibold"
          >
            Terms of Use
          </a>
        </div>
      </section>

      {/* App version footer */}
      <p className="glass-text-muted pt-1 pb-2 text-center text-xs font-medium tabular-nums">
        EchoGlass v{APP_VERSION}
      </p>
    </div>
  );
}
