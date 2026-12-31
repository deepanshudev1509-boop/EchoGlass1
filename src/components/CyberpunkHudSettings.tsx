import {
  BatteryCharging,
  Check,
  CheckCircle2,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Headphones,
  Heart,
  History,
  ImagePlus,
  KeyRound,
  Loader2,
  Moon,
  Music2,
  Palette,
  Radio,
  RotateCcw,
  Search,
  Sliders,
  Sparkles,
  Sun,
  Trash2,
  Wifi,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { ACCENT_PRESETS, APP_VERSION, EQ_PRESETS, STORAGE_KEYS, YOUTUBE_API_KEY } from '../config';
import { openNativeBatterySettings } from '../services/nativeMedia';
import { testYouTubeApiKey } from '../services/youtube';
import type { AppSettings, MusicSource } from '../types';

type HudFilterId = 'all' | 'audio' | 'account' | 'personalize';

const HUD_FILTERS: Array<{ id: HudFilterId; label: string }> = [
  { id: 'all', label: 'ALL' },
  { id: 'audio', label: 'AUDIO & DSP' },
  { id: 'account', label: 'ACCOUNT' },
  { id: 'personalize', label: 'PERSONALIZE' },
];

interface CyberpunkHudSettingsProps {
  settings: AppSettings;
  recentCount: number;
  isReloadingHome: boolean;
  downloadsStorageText: string;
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
}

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

function HudToggle({
  checked,
  label,
  onToggle,
}: {
  checked: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className="relative flex h-7 w-[54px] shrink-0 items-center rounded-full border p-0.5 transition-all duration-200"
      style={{
        backgroundColor: checked ? '#00E5FF' : '#0b1626',
        borderColor: checked ? '#00E5FF' : 'rgba(0,229,255,0.35)',
        boxShadow: checked ? '0 0 14px rgba(0,229,255,0.45)' : 'none',
      }}
    >
      <span
        className="flex h-5 w-5 items-center justify-center rounded-full transition-transform duration-200"
        style={{
          transform: checked ? 'translateX(26px)' : 'translateX(0px)',
          backgroundColor: checked ? '#050A12' : '#1e2c40',
          color: checked ? '#00E5FF' : '#94a3b8',
        }}
      >
        {checked ? <Check className="h-3 w-3 stroke-[3]" /> : <X className="h-3 w-3 stroke-[2.5]" />}
      </span>
    </button>
  );
}

export function CyberpunkHudSettings({
  settings,
  recentCount,
  isReloadingHome,
  downloadsStorageText,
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
}: CyberpunkHudSettingsProps) {
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<HudFilterId>('all');
  const [clearedNote, setClearedNote] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateMessage, setUpdateMessage] = useState<string | null>(null);
  const [batteryHint, setBatteryHint] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  const eqLabel = EQ_PRESETS.find((p) => p.key === settings.equalizer.preset)?.label ?? 'Flat';
  const opacityPercent = Math.round(settings.glassOpacity * 100);
  const q = search.trim().toLowerCase();

  const matches = useMemo(() => {
    return (text: string, group: Exclude<HudFilterId, 'all'>) => {
      if (activeFilter !== 'all' && activeFilter !== group) return false;
      if (!q) return true;
      return text.toLowerCase().includes(q);
    };
  }, [activeFilter, q]);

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
      setKeyStatus({ type: 'success', text: `${test.message} — reloading Home songs...` });
      await onYouTubeKeySaved(trimmed);
      setKeyStatus({ type: 'success', text: 'Key Working - Songs Loaded' });
    } else {
      setKeyStatus({ type: 'error', text: `Key saved, but test failed: ${test.message}` });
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
    setKeyStatus({ type: result.ok ? 'success' : 'error', text: result.message });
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

  const showAudioGroup =
    matches('equalizer bass boost audio dsp', 'audio') ||
    matches('data saver bandwidth low quality', 'audio') ||
    matches('background play lock screen battery', 'audio') ||
    matches('download quality normal high offline', 'audio') ||
    matches('music source youtube standard stream', 'audio');

  const showPersonalizeGroup =
    matches('customize studio theme hud colors fonts', 'personalize') ||
    matches('dynamic color cover glow', 'personalize') ||
    matches('glass mode dark light', 'personalize') ||
    matches('app background wallpaper photo upload', 'personalize') ||
    matches('glass transparency opacity blur amount', 'personalize') ||
    matches('accent color cyan pink', 'personalize');

  const showAccountGroup =
    matches('youtube api key rotation', 'account') ||
    matches('recently played history clear', 'account') ||
    matches('support developer upi', 'account') ||
    matches('app updates check version', 'account') ||
    matches('reset default settings', 'account');

  const showAboutGroup = matches('about echoglass privacy terms copyright deepanshu', 'account');

  return (
    <div className="space-y-5 pb-6">
      <header className="pt-2">
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.24em] text-[#00E5FF]">
          SYSTEM CONTROL MATRIX
        </p>
        <h1 className="font-display mt-0.5 text-[26px] font-bold uppercase tracking-[0.08em] text-white">
          // SETTINGS
        </h1>
      </header>

      {/* Cut-corner Search Box */}
      <div className="hud-frame">
        <div className="hud-frame-inner flex items-center gap-2.5 px-3.5 py-2.5">
          <Search className="h-4 w-4 shrink-0 text-[#00E5FF]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="SEARCH SETTINGS..."
            aria-label="Search settings"
            className="font-mono min-w-0 flex-1 bg-transparent text-xs uppercase tracking-[0.08em] text-white placeholder:text-slate-400 focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="flex h-6 w-6 shrink-0 items-center justify-center text-[#00E5FF]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Filter Chips */}
      <div className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4">
        {HUD_FILTERS.map((chip) => {
          const active = activeFilter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => setActiveFilter(chip.id)}
              className="hud-chip-frame shrink-0 transition-transform active:scale-95"
              style={active ? { background: '#00E5FF', boxShadow: '0 0 14px rgba(0,229,255,0.45)' } : undefined}
            >
              <span
                className="hud-chip-inner font-mono flex h-8 items-center px-3.5 text-[10.5px] font-bold uppercase tracking-[0.14em]"
                style={
                  active
                    ? { backgroundColor: '#00E5FF', color: '#050A12' }
                    : { backgroundColor: '#07111e', color: '#00E5FF' }
                }
              >
                {chip.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* GROUP: AUDIO & PLAYBACK */}
      {showAudioGroup && (
        <section className="space-y-2.5">
          <div>
            <p className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.22em] text-[#00E5FF]">
              SIGNAL PROCESSING
            </p>
            <h2 className="font-display text-lg font-bold uppercase tracking-[0.08em] text-white">
              // AUDIO &amp; PLAYBACK
            </h2>
          </div>

          <div className="hud-frame">
            <div className="hud-frame-inner px-3.5">
              {/* Equalizer */}
              {matches('equalizer bass boost audio dsp', 'audio') && (
                <button
                  type="button"
                  onClick={onOpenEqualizer}
                  className="flex w-full items-center gap-3 py-3.5 text-left transition-opacity active:opacity-75"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF]">
                    <Sliders className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-sm font-semibold uppercase tracking-[0.06em] text-white">
                      Equalizer &amp; Bass Boost
                    </p>
                    <p className="font-mono text-[10.5px] text-slate-400">
                      Preset: {eqLabel}
                      {settings.equalizer.bassBoost ? ' · Bass Boost ON' : ''}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#00E5FF]" />
                </button>
              )}

              {/* Data Saver */}
              {matches('data saver bandwidth low quality', 'audio') && (
                <div className="hud-dashed-divider flex items-center justify-between gap-3 py-3.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF]">
                      <Wifi className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-display text-sm font-semibold uppercase tracking-[0.06em] text-white">
                        Data Saver
                      </p>
                      <p className="font-mono text-[10.5px] text-slate-400">
                        {settings.dataSaver
                          ? 'Low-bandwidth mode active'
                          : 'Auto adaptive quality'}
                      </p>
                    </div>
                  </div>
                  <HudToggle
                    checked={settings.dataSaver}
                    label="Toggle Data Saver"
                    onToggle={() => onUpdate({ dataSaver: !settings.dataSaver })}
                  />
                </div>
              )}

              {/* Background Play */}
              {matches('background play lock screen battery', 'audio') && (
                <div className="hud-dashed-divider space-y-2.5 py-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF]">
                        <Headphones className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-display text-sm font-semibold uppercase tracking-[0.06em] text-white">
                          Background Play
                        </p>
                        <p className="font-mono text-[10.5px] text-slate-400">
                          {settings.backgroundPlay
                            ? 'Keep playing with lock screen controls'
                            : 'Pause when leaving the app'}
                        </p>
                      </div>
                    </div>
                    <HudToggle
                      checked={settings.backgroundPlay}
                      label="Toggle Background Play"
                      onToggle={() => onUpdate({ backgroundPlay: !settings.backgroundPlay })}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const opened = openNativeBatterySettings();
                      setBatteryHint(
                        opened ? null : 'Open battery settings in the EchoGlass Android app.'
                      );
                    }}
                    className="hud-chip-frame w-full"
                  >
                    <span className="hud-chip-inner font-mono flex h-9 w-full items-center justify-center gap-2 bg-[#0b192b] text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#00E5FF]">
                      <BatteryCharging className="h-3.5 w-3.5" />
                      <span>Fix Background Play</span>
                    </span>
                  </button>
                  {batteryHint && (
                    <p className="font-mono text-[10px] text-slate-400">{batteryHint}</p>
                  )}
                </div>
              )}

              {/* Download Quality */}
              {matches('download quality normal high offline', 'audio') && (
                <div className="hud-dashed-divider space-y-2.5 py-3.5">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF]">
                      <Download className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-display text-sm font-semibold uppercase tracking-[0.06em] text-white">
                        Download Quality
                      </p>
                      <p className="font-mono text-[10.5px] text-slate-400 tabular-nums">
                        {downloadsStorageText} used offline
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(['normal', 'high'] as const).map((level) => {
                      const active = settings.downloadQuality === level;
                      return (
                        <button
                          key={level}
                          type="button"
                          onClick={() => onUpdate({ downloadQuality: level })}
                          className="hud-chip-frame"
                          style={active ? { background: '#00E5FF' } : undefined}
                        >
                          <span
                            className="hud-chip-inner font-mono flex h-9 w-full items-center justify-center text-[10.5px] font-bold uppercase tracking-[0.1em]"
                            style={
                              active
                                ? { backgroundColor: '#00E5FF', color: '#050A12' }
                                : { backgroundColor: '#07111e', color: '#94a3b8' }
                            }
                          >
                            {level === 'normal' ? 'Normal (~128k)' : 'High (Best)'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Music Source */}
              {matches('music source youtube standard stream', 'audio') && (
                <div className="hud-dashed-divider space-y-2.5 py-3.5">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF]">
                      {settings.musicSource === 'ytmusic' ? (
                        <Music2 className="h-4 w-4" />
                      ) : (
                        <Radio className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-display text-sm font-semibold uppercase tracking-[0.06em] text-white">
                        Music Source
                      </p>
                      <p className="font-mono text-[10.5px] text-slate-400">
                        {settings.musicSource === 'ytmusic'
                          ? 'YouTube Music · No API quota required'
                          : 'Standard · Uses YouTube Data API keys'}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(['ytmusic', 'standard'] as const).map((src) => {
                      const active = settings.musicSource === src;
                      return (
                        <button
                          key={src}
                          type="button"
                          onClick={() => {
                            if (settings.musicSource !== src) {
                              onUpdate({ musicSource: src });
                              void onMusicSourceChange(src);
                            }
                          }}
                          className="hud-chip-frame"
                          style={active ? { background: '#00E5FF' } : undefined}
                        >
                          <span
                            className="hud-chip-inner font-mono flex h-9 w-full items-center justify-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.1em]"
                            style={
                              active
                                ? { backgroundColor: '#00E5FF', color: '#050A12' }
                                : { backgroundColor: '#07111e', color: '#94a3b8' }
                            }
                          >
                            {src === 'ytmusic' ? 'YT Music' : 'Standard'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* GROUP: PERSONALIZE */}
      {showPersonalizeGroup && (
        <section className="space-y-2.5">
          <div>
            <p className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.22em] text-[#00E5FF]">
              VISUAL INTERFACE
            </p>
            <h2 className="font-display text-lg font-bold uppercase tracking-[0.08em] text-white">
              // APPEARANCE &amp; HUD
            </h2>
          </div>

          <div className="hud-frame">
            <div className="hud-frame-inner px-3.5">
              {/* Customize Studio */}
              {matches('customize studio theme hud colors fonts', 'personalize') && (
                <button
                  type="button"
                  onClick={onOpenCustomize}
                  className="flex w-full items-center gap-3 py-3.5 text-left transition-opacity active:opacity-75"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#FF2E63]/60 bg-[#FF2E63]/15 text-[#FF2E63]">
                    <Palette className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-sm font-semibold uppercase tracking-[0.06em] text-white">
                      Customize Studio
                    </p>
                    <p className="font-mono text-[10.5px] text-slate-400">
                      Switch themes, icon packs, nav &amp; player styles
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#00E5FF]" />
                </button>
              )}

              {/* Dynamic Color */}
              {matches('dynamic color cover glow', 'personalize') && (
                <div className="hud-dashed-divider flex items-center justify-between gap-3 py-3.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF]">
                      <Sparkles className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-display text-sm font-semibold uppercase tracking-[0.06em] text-white">
                        Dynamic Color
                      </p>
                      <p className="font-mono text-[10.5px] text-slate-400">
                        Adapt HUD glow to album artwork
                      </p>
                    </div>
                  </div>
                  <HudToggle
                    checked={settings.dynamicColor}
                    label="Toggle Dynamic Color"
                    onToggle={() => onUpdate({ dynamicColor: !settings.dynamicColor })}
                  />
                </div>
              )}

              {/* Glass Mode */}
              {matches('glass mode dark light', 'personalize') && (
                <div className="hud-dashed-divider space-y-2.5 py-3.5">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF]">
                      {settings.themeMode === 'dark' ? (
                        <Moon className="h-4 w-4" />
                      ) : (
                        <Sun className="h-4 w-4" />
                      )}
                    </div>
                    <div>
                      <p className="font-display text-sm font-semibold uppercase tracking-[0.06em] text-white">
                        Glass Mode
                      </p>
                      <p className="font-mono text-[10.5px] text-slate-400">
                        Switch dark or light glass surface
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(['dark', 'light'] as const).map((mode) => {
                      const active = settings.themeMode === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => onUpdate({ themeMode: mode })}
                          className="hud-chip-frame"
                          style={active ? { background: '#00E5FF' } : undefined}
                        >
                          <span
                            className="hud-chip-inner font-mono flex h-9 w-full items-center justify-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.12em]"
                            style={
                              active
                                ? { backgroundColor: '#00E5FF', color: '#050A12' }
                                : { backgroundColor: '#07111e', color: '#94a3b8' }
                            }
                          >
                            {mode === 'dark' ? 'Dark' : 'Light'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Wallpaper upload */}
              {matches('app background wallpaper photo upload', 'personalize') && (
                <div className="hud-dashed-divider space-y-2.5 py-3.5">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF]">
                      <ImagePlus className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="font-display text-sm font-semibold uppercase tracking-[0.06em] text-white">
                        Background Photo
                      </p>
                      <p className="font-mono text-[10.5px] text-slate-400">
                        Upload a custom gallery wallpaper
                      </p>
                    </div>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="hud-chip-frame flex-1"
                    >
                      <span className="hud-chip-inner font-mono flex h-9 w-full items-center justify-center gap-1.5 bg-[#0b192b] text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#00E5FF]">
                        <ImagePlus className="h-3.5 w-3.5" />
                        <span>{settings.backgroundImage ? 'Change Photo' : 'Upload Photo'}</span>
                      </span>
                    </button>
                    {settings.backgroundImage && (
                      <button
                        type="button"
                        onClick={() => onUpdate({ backgroundImage: null })}
                        aria-label="Remove custom background"
                        className="hud-frame-pink shrink-0"
                      >
                        <span className="hud-chip-inner flex h-9 w-9 items-center justify-center bg-[#190a14] text-[#FF2E63]">
                          <Trash2 className="h-4 w-4" />
                        </span>
                      </button>
                    )}
                  </div>
                  {uploadError && (
                    <p className="font-mono text-[10px] text-[#FF2E63]">{uploadError}</p>
                  )}
                </div>
              )}

              {/* Opacity & Blur */}
              {matches('glass transparency opacity blur amount', 'personalize') && (
                <div className="hud-dashed-divider space-y-3 py-3.5">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between font-mono text-[10.5px]">
                      <span className="uppercase tracking-[0.1em] text-white">Glass Opacity</span>
                      <span className="tabular-nums text-[#00E5FF]">{opacityPercent}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.08}
                      max={0.72}
                      step={0.01}
                      value={settings.glassOpacity}
                      onChange={(e) => onUpdate({ glassOpacity: Number(e.target.value) })}
                      className="glass-slider w-full"
                      style={{
                        background: `linear-gradient(to right, #00E5FF ${((settings.glassOpacity - 0.08) / 0.64) * 100}%, rgba(0,229,255,0.2) ${((settings.glassOpacity - 0.08) / 0.64) * 100}%)`,
                        height: '5px',
                        borderRadius: '2px',
                      }}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between font-mono text-[10.5px]">
                      <span className="uppercase tracking-[0.1em] text-white">Blur Amount</span>
                      <span className="tabular-nums text-[#00E5FF]">{settings.blurAmount}px</span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={44}
                      step={1}
                      value={settings.blurAmount}
                      onChange={(e) => onUpdate({ blurAmount: Number(e.target.value) })}
                      className="glass-slider w-full"
                      style={{
                        background: `linear-gradient(to right, #00E5FF ${((settings.blurAmount - 4) / 40) * 100}%, rgba(0,229,255,0.2) ${((settings.blurAmount - 4) / 40) * 100}%)`,
                        height: '5px',
                        borderRadius: '2px',
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Accent swatches */}
              {matches('accent color cyan pink', 'personalize') && (
                <div className="hud-dashed-divider space-y-2.5 py-3.5">
                  <div>
                    <p className="font-display text-sm font-semibold uppercase tracking-[0.06em] text-white">
                      Accent Signal
                    </p>
                    <p className="font-mono text-[10.5px] text-slate-400">
                      Pick a primary glow hue
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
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
                          className="h-7 w-7 transition-transform active:scale-90"
                          style={{
                            backgroundColor: preset.value,
                            clipPath:
                              'polygon(5px 0, 100% 0, 100% calc(100% - 5px), calc(100% - 5px) 100%, 0 100%, 0 5px)',
                            boxShadow: active ? `0 0 12px ${preset.value}` : 'none',
                            outline: active ? '2px solid #ffffff' : 'none',
                          }}
                        />
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* GROUP: ACCOUNT & SYSTEM */}
      {showAccountGroup && (
        <section className="space-y-2.5">
          <div>
            <p className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.22em] text-[#00E5FF]">
              KEYS &amp; MAINTENANCE
            </p>
            <h2 className="font-display text-lg font-bold uppercase tracking-[0.08em] text-white">
              // ACCOUNT &amp; SYSTEM
            </h2>
          </div>

          <div className="hud-frame">
            <div className="hud-frame-inner px-3.5">
              {/* YouTube API Key */}
              {matches('youtube api key rotation', 'account') && (
                <div className="space-y-2.5 py-3.5">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF]">
                      <KeyRound className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-display text-sm font-semibold uppercase tracking-[0.06em] text-white">
                        YouTube API Key
                      </p>
                      <p className="font-mono text-[10.5px] text-slate-400">
                        {savedKeyExists
                          ? 'Saved locally (comma-separate to rotate)'
                          : 'Optional fallback key'}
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
                      className="font-mono w-full border border-[#00E5FF]/35 bg-[#050c17] py-2 pr-10 pl-3 text-xs text-white placeholder:text-slate-500 focus:border-[#00E5FF] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((prev) => !prev)}
                      aria-label={showKey ? 'Hide API key' : 'Show API key'}
                      className="absolute right-2 text-[#00E5FF]"
                    >
                      {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleSaveKey}
                      disabled={keyBusy !== null || isReloadingHome}
                      className="hud-chip-frame flex-1 disabled:opacity-50"
                      style={{ background: '#00E5FF' }}
                    >
                      <span className="hud-chip-inner font-mono flex h-9 items-center justify-center gap-1.5 bg-[#00E5FF] text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#050A12]">
                        {keyBusy === 'save' || isReloadingHome ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : null}
                        <span>Save</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={handleTestKey}
                      disabled={keyBusy !== null}
                      className="hud-chip-frame flex-1 disabled:opacity-50"
                    >
                      <span className="hud-chip-inner font-mono flex h-9 items-center justify-center gap-1.5 bg-[#07111e] text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#00E5FF]">
                        {keyBusy === 'test' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                        <span>Test</span>
                      </span>
                    </button>
                    {(savedKeyExists || apiKeyInput.trim().length > 0) && (
                      <button
                        type="button"
                        onClick={handleRemoveKey}
                        disabled={keyBusy !== null}
                        aria-label="Remove Key"
                        className="hud-frame-pink shrink-0 disabled:opacity-50"
                      >
                        <span className="hud-chip-inner flex h-9 w-9 items-center justify-center bg-[#190a14] text-[#FF2E63]">
                          <Trash2 className="h-3.5 w-3.5" />
                        </span>
                      </button>
                    )}
                  </div>
                  {keyStatus && (
                    <div
                      role="status"
                      className="font-mono flex items-start gap-2 border px-2.5 py-1.5 text-[10.5px]"
                      style={{
                        borderColor:
                          keyStatus.type === 'success'
                            ? '#00E5FF'
                            : keyStatus.type === 'error'
                              ? '#FF2E63'
                              : 'rgba(148,163,184,0.4)',
                        color:
                          keyStatus.type === 'success'
                            ? '#00E5FF'
                            : keyStatus.type === 'error'
                              ? '#FF2E63'
                              : '#cbd5e1',
                      }}
                    >
                      {keyStatus.type === 'success' && (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>{keyStatus.text}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Support Developer */}
              {matches('support developer upi', 'account') && (
                <button
                  type="button"
                  onClick={onOpenSupport}
                  className="hud-dashed-divider flex w-full items-center gap-3 py-3.5 text-left transition-opacity active:opacity-75"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#FF2E63]/55 bg-[#FF2E63]/15 text-[#FF2E63]">
                    <Heart className="h-4 w-4 fill-current" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-sm font-semibold uppercase tracking-[0.06em] text-white">
                      Support Developer
                    </p>
                    <p className="font-mono text-[10.5px] text-slate-400">
                      EchoGlass is free · Optional UPI support
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#00E5FF]" />
                </button>
              )}

              {/* History */}
              {matches('recently played history clear', 'account') && (
                <div className="hud-dashed-divider flex items-center justify-between gap-3 py-3.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF]">
                      <History className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-display text-sm font-semibold uppercase tracking-[0.06em] text-white">
                        Recently Played
                      </p>
                      <p className="font-mono text-[10.5px] text-slate-400 tabular-nums">
                        {clearedNote
                          ? 'History cleared'
                          : `${recentCount} ${recentCount === 1 ? 'song' : 'songs'} stored`}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={recentCount === 0}
                    onClick={() => {
                      onClearHistory();
                      setClearedNote(true);
                      window.setTimeout(() => setClearedNote(false), 2000);
                    }}
                    className="hud-chip-frame shrink-0 disabled:opacity-40"
                  >
                    <span className="hud-chip-inner font-mono flex h-8 items-center bg-[#07111e] px-3 text-[10px] font-bold uppercase tracking-[0.12em] text-[#FF2E63]">
                      Clear
                    </span>
                  </button>
                </div>
              )}

              {/* Check Updates */}
              {matches('app updates check version', 'account') && (
                <div className="hud-dashed-divider flex items-center justify-between gap-3 py-3.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF]">
                      <Download className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-display text-sm font-semibold uppercase tracking-[0.06em] text-white">
                        App Updates
                      </p>
                      <p className="font-mono text-[10.5px] text-slate-400 tabular-nums">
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
                    className="hud-chip-frame shrink-0 disabled:opacity-50"
                  >
                    <span className="hud-chip-inner font-mono flex h-8 items-center gap-1 bg-[#07111e] px-3 text-[10px] font-bold uppercase tracking-[0.12em] text-[#00E5FF]">
                      {checkingUpdate && <Loader2 className="h-3 w-3 animate-spin" />}
                      <span>Check</span>
                    </span>
                  </button>
                </div>
              )}

              {/* Reset */}
              {matches('reset default settings', 'account') && (
                <button
                  type="button"
                  onClick={onReset}
                  className="hud-dashed-divider flex w-full items-center gap-3 py-3.5 text-left transition-opacity active:opacity-75"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#FF2E63]/55 bg-[#FF2E63]/15 text-[#FF2E63]">
                    <RotateCcw className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-sm font-semibold uppercase tracking-[0.06em] text-white">
                      Reset to Default
                    </p>
                    <p className="font-mono text-[10.5px] text-slate-400">
                      Restore default theme and preferences
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#FF2E63]" />
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* GROUP: ABOUT ECHOGLASS */}
      {showAboutGroup && (
        <section className="space-y-2.5" aria-label="About EchoGlass">
          <div>
            <p className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.22em] text-[#00E5FF]">
              APP INFORMATION
            </p>
            <h2 className="font-display text-lg font-bold uppercase tracking-[0.08em] text-white">
              // ABOUT ECHOGLASS
            </h2>
          </div>

          <div className="hud-frame">
            <div className="hud-frame-inner space-y-3 p-4 text-xs leading-relaxed">
              <div className="space-y-1">
                <p className="font-display text-sm font-bold text-white">About EchoGlass</p>
                <p className="text-slate-300">
                  EchoGlass is a music player made for a beautiful listening experience.
                </p>
              </div>
              <div className="hud-dashed-divider space-y-1 pt-2.5">
                <p className="font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[#00E5FF]">
                  Where do songs come from?
                </p>
                <p className="text-slate-300">
                  Songs are streamed from public sources on the internet.
                  <br />
                  EchoGlass does not own, upload, or store any song on its own server.
                  <br />
                  All songs, album art, and lyrics belong to their original artists and companies.
                </p>
              </div>
              <div className="hud-dashed-divider space-y-1 pt-2.5">
                <p className="font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[#00E5FF]">
                  Downloads
                </p>
                <p className="text-slate-300">
                  Downloaded songs are saved only on your phone, for your personal use.
                  <br />
                  Please do not share or sell downloaded songs.
                </p>
              </div>
              <div className="hud-dashed-divider space-y-1 pt-2.5">
                <p className="font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[#00E5FF]">
                  Copyright
                </p>
                <p className="text-slate-300">
                  If you are an artist or company and want your content removed,
                  <br />
                  contact us and we will remove it quickly.
                  <br />
                  Email:{' '}
                  <a
                    href="mailto:deepanshudev1509@gmail.com"
                    className="text-[#FF2E63] underline underline-offset-2"
                  >
                    deepanshudev1509@gmail.com
                  </a>
                </p>
              </div>
              <div className="hud-dashed-divider pt-2.5 font-mono text-[11px]">
                <p className="text-white">Made with love by Deepanshu</p>
                <p className="tabular-nums text-slate-400">Version: {APP_VERSION}</p>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <a
                  href="https://echo-glass-website.vercel.app/privacy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hud-chip-frame"
                >
                  <span className="hud-chip-inner font-mono flex h-8 items-center bg-[#0b192b] px-3 text-[10px] font-bold uppercase tracking-[0.12em] text-[#00E5FF]">
                    Privacy Policy
                  </span>
                </a>
                <a
                  href="https://echo-glass-website.vercel.app/terms"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hud-chip-frame"
                >
                  <span className="hud-chip-inner font-mono flex h-8 items-center bg-[#0b192b] px-3 text-[10px] font-bold uppercase tracking-[0.12em] text-[#00E5FF]">
                    Terms of Use
                  </span>
                </a>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
