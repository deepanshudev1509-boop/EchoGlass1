import { ChevronLeft, ChevronRight, Download, Heart, Palette, Pause, Play } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type { CatalogSection, Song } from '../types';
import { Artwork } from './Artwork';
import { DownloadButton, type DownloadState } from './DownloadButton';
import { GlassLogo } from './GlassLogo';

const HUD_MOOD_CHIPS = [
  { id: 'romance', label: 'ROMANCE', keywords: ['love', 'dil', 'ishq', 'pyar', 'tum', 'kesariya', 'tere', 'romantic'] },
  { id: 'feel-good', label: 'FEEL GOOD', keywords: ['happy', 'feel', 'vibe', 'dance', 'chaleya', 'sun', 'smile', 'good'] },
  { id: 'party', label: 'PARTY', keywords: ['party', 'dj', 'bass', 'remix', 'club', 'phonk', 'beat', 'nach'] },
  { id: 'relax', label: 'RELAX', keywords: ['lofi', 'chill', 'calm', 'sleep', 'night', 'rain', 'slow', 'acoustic'] },
] as const;

interface CyberpunkHudHomeProps {
  sections: CatalogSection[];
  downloadedSongs: Song[];
  downloadsStorageText: string;
  currentSong: Song | null;
  isPlaying: boolean;
  appDisplayName: string;
  activeAppIconUrl?: string;
  getDownloadState: (songId: string) => DownloadState;
  onDownloadSong: (song: Song) => void;
  onPlaySong: (song: Song, queue: Song[]) => void;
  onOpenCustomize: () => void;
  onOpenSupport: () => void;
  onOpenSearchCategory: (query: string) => void;
}

const HUD_HEADINGS: Record<string, { kicker: string; title: string }> = {
  new_releases: { kicker: 'FRESH SIGNAL DROPS', title: '// NEW RELEASES' },
  trending: { kicker: 'HIGH VOLTAGE ROTATION', title: '// TRENDING NOW' },
  bollywood: { kicker: 'DESI HEARTBEAT STREAM', title: '// LATEST HINDI' },
  haryanvi: { kicker: 'BASSLINE FREQUENCY', title: '// HARYANVI' },
  punjabi: { kicker: 'HIGH ENERGY DRIVE', title: '// PUNJABI' },
  phonk: { kicker: 'NIGHT DRIFT OVERDRIVE', title: '// PHONK' },
  english: { kicker: 'GLOBAL AUDIO FEED', title: '// ENGLISH' },
};

export function CyberpunkHudHome({
  sections,
  downloadedSongs,
  downloadsStorageText,
  currentSong,
  isPlaying,
  appDisplayName,
  activeAppIconUrl,
  getDownloadState,
  onDownloadSong,
  onPlaySong,
  onOpenCustomize,
  onOpenSupport,
  onOpenSearchCategory,
}: CyberpunkHudHomeProps) {
  const [selectedChip, setSelectedChip] = useState<string>('romance');
  const [heroIndex, setHeroIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);

  const allSongs = useMemo(() => {
    const seen = new Set<string>();
    const out: Song[] = [];
    for (const sec of sections) {
      for (const s of sec.songs) {
        if (!seen.has(s.id)) {
          seen.add(s.id);
          out.push(s);
        }
      }
    }
    return out;
  }, [sections]);

  const activeChipMeta = HUD_MOOD_CHIPS.find((c) => c.id === selectedChip) ?? HUD_MOOD_CHIPS[0];

  const heroSongs = useMemo(() => {
    const matches = allSongs.filter((s) => {
      const hay = `${s.title} ${s.artist} ${s.album ?? ''}`.toLowerCase();
      return activeChipMeta.keywords.some((kw) => hay.includes(kw));
    });
    const source = matches.length >= 3 ? matches : allSongs;
    return source.slice(0, 6);
  }, [allSongs, activeChipMeta]);

  const safeHeroIndex = heroSongs.length > 0 ? heroIndex % heroSongs.length : 0;
  const activeHero = heroSongs[safeHeroIndex] ?? allSongs[0];
  const isHeroPlaying = Boolean(activeHero && currentSong?.id === activeHero.id && isPlaying);

  const shiftHero = (dir: 1 | -1) => {
    if (heroSongs.length <= 1) return;
    setHeroIndex((prev) => (prev + dir + heroSongs.length) % heroSongs.length);
  };

  return (
    <div className="space-y-6 pb-6">
      {/* Compact HUD Top Header */}
      <header className="flex items-center justify-between gap-2 pt-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <GlassLogo size={38} isPlaying={isPlaying} glowColor="#00E5FF" iconUrl={activeAppIconUrl} />
          <div className="min-w-0">
            <p className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.22em] text-[#00E5FF]">
              AUDIO INTERFACE
            </p>
            <h1 className="font-display truncate text-lg font-bold uppercase tracking-[0.12em] text-white">
              {appDisplayName || 'ECHOGLASS'}
            </h1>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onOpenSupport}
            aria-label="Support the Developer"
            className="hud-chip-frame transition-transform active:scale-95"
          >
            <span className="hud-chip-inner flex h-9 w-9 items-center justify-center bg-[#07111e] text-[#FF2E63]">
              <Heart className="h-4 w-4" />
            </span>
          </button>
          <button
            type="button"
            onClick={onOpenCustomize}
            className="hud-chip-frame transition-transform active:scale-95"
          >
            <span className="hud-chip-inner flex h-9 items-center gap-1.5 bg-[#07111e] px-3 font-mono text-[10.5px] font-bold uppercase tracking-wider text-[#00E5FF]">
              <Palette className="h-3.5 w-3.5" />
              <span>Customize</span>
            </span>
          </button>
        </div>
      </header>

      {/* Cut-corner top mood chips */}
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
        {HUD_MOOD_CHIPS.map((chip) => {
          const active = selectedChip === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => {
                setSelectedChip(chip.id);
                setHeroIndex(0);
              }}
              aria-pressed={active}
              className="hud-chip-frame shrink-0 transition-transform active:scale-95"
              style={active ? { background: '#00E5FF', filter: 'drop-shadow(0 0 10px rgba(0,229,255,0.5))' } : undefined}
            >
              <span
                className={`hud-chip-inner whitespace-nowrap px-3.5 py-2 font-mono text-[10.5px] font-bold uppercase tracking-[0.14em] ${
                  active ? 'bg-[#00E5FF] text-[#050A12]' : 'bg-[#07111e] text-[#c7e6f5]'
                }`}
              >
                {chip.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Big Hero Banner (full width cut corners, swipe left-right to change) */}
      {activeHero && (
        <section className="space-y-2.5" aria-label="Featured spotlight">
          <div className="px-0.5">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#00E5FF]">
              SNUG MUSIC THAT FEELS LIKE A HUG
            </p>
            <h2 className="font-display mt-0.5 text-[22px] font-bold uppercase tracking-[0.1em] text-white">
              // COSY SEASON
            </h2>
          </div>

          <div
            className="hud-frame"
            onTouchStart={(e) => {
              touchStartX.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              if (touchStartX.current === null) return;
              const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
              const dx = endX - touchStartX.current;
              touchStartX.current = null;
              if (Math.abs(dx) > 42) {
                shiftHero(dx < 0 ? 1 : -1);
              }
            }}
          >
            <div className="hud-frame-inner relative h-[228px] w-full overflow-hidden">
              <button
                type="button"
                onClick={() => onPlaySong(activeHero, heroSongs)}
                className="relative h-full w-full text-left focus-visible:outline-none"
              >
                <Artwork
                  src={activeHero.thumbnail}
                  fallbackSrc={activeHero.fallbackCover}
                  alt={activeHero.title}
                  className="h-full w-full"
                  imgClassName="transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#050A12] via-[#050A12]/40 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#00E5FF]">
                      {activeChipMeta.label} · {safeHeroIndex + 1}/{Math.max(1, heroSongs.length)}
                    </p>
                    <h3 className="font-display mt-0.5 truncate text-xl font-bold tracking-wide text-white">
                      {activeHero.title}
                    </h3>
                    <p className="truncate font-mono text-xs font-medium text-[#FF2E63]">
                      {activeHero.artist}
                    </p>
                  </div>
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#00E5FF] text-[#050A12] shadow-[0_0_18px_rgba(0,229,255,0.6)]">
                    {isHeroPlaying ? (
                      <Pause className="h-5 w-5 fill-current" />
                    ) : (
                      <Play className="ml-0.5 h-5 w-5 fill-current" />
                    )}
                  </div>
                </div>
              </button>

              {heroSongs.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      shiftHero(-1);
                    }}
                    aria-label="Previous featured song"
                    className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-[#050A12]/70 p-1.5 text-[#00E5FF] backdrop-blur-sm transition-transform active:scale-90"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      shiftHero(1);
                    }}
                    aria-label="Next featured song"
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-[#050A12]/70 p-1.5 text-[#00E5FF] backdrop-blur-sm transition-transform active:scale-90"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between px-0.5">
            <div className="flex items-center gap-1.5">
              {heroSongs.map((s, idx) => (
                <button
                  key={`dot-${s.id}`}
                  type="button"
                  onClick={() => setHeroIndex(idx)}
                  aria-label={`Show slide ${idx + 1}`}
                  className="h-1 transition-all"
                  style={{
                    width: idx === safeHeroIndex ? '20px' : '6px',
                    backgroundColor: idx === safeHeroIndex ? '#00E5FF' : 'rgba(0,229,255,0.28)',
                  }}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => onOpenSearchCategory(activeChipMeta.label)}
              className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#00E5FF]"
            >
              MORE {activeChipMeta.label} →
            </button>
          </div>
        </section>
      )}

      {/* Offline Downloads Row */}
      {downloadedSongs.length > 0 && (
        <section className="space-y-2.5" aria-label="Downloads">
          <div className="flex items-end justify-between px-0.5">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#00E5FF]">
                {downloadsStorageText}
              </p>
              <h2 className="font-display text-lg font-bold uppercase tracking-[0.1em] text-white">
                // DOWNLOADS
              </h2>
            </div>
            <Download className="h-4 w-4 text-[#00E5FF]" />
          </div>
          <div className="no-scrollbar flex gap-3 overflow-x-auto pb-1">
            {downloadedSongs.map((song) => (
              <button
                key={`hud-dl-${song.id}`}
                type="button"
                onClick={() => onPlaySong(song, downloadedSongs)}
                className="hud-frame w-[144px] shrink-0 text-left transition-transform active:scale-[0.97]"
              >
                <div className="hud-frame-inner flex h-full flex-col p-2">
                  <Artwork
                    src={song.thumbnail}
                    fallbackSrc={song.fallbackCover}
                    alt={song.title}
                    className="aspect-square w-full"
                  />
                  <p className="mt-2 truncate font-mono text-[11px] font-bold text-white">
                    {song.title}
                  </p>
                  <p className="truncate font-mono text-[10px] text-[#FF2E63]">{song.artist}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Horizontal playlist rows */}
      {sections.map((section) => {
        if (!section.songs || section.songs.length === 0) return null;
        const meta = HUD_HEADINGS[section.key] ?? {
          kicker: section.subtitle.toUpperCase(),
          title: `// ${section.title.toUpperCase()}`,
        };
        return (
          <section key={`hud-${section.key}`} className="space-y-2.5" aria-label={section.title}>
            <div className="flex items-end justify-between gap-2 px-0.5">
              <div className="min-w-0">
                <p className="truncate font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#00E5FF]">
                  {meta.kicker}
                </p>
                <h2 className="font-display truncate text-lg font-bold uppercase tracking-[0.1em] text-white">
                  {meta.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onOpenSearchCategory(section.title)}
                className="shrink-0 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#9fb8d4] hover:text-[#00E5FF]"
              >
                ALL →
              </button>
            </div>

            <div className="no-scrollbar flex gap-3 overflow-x-auto pb-1">
              {section.songs.slice(0, 12).map((song) => {
                const isActive = currentSong?.id === song.id;
                return (
                  <div
                    key={`hud-card-${section.key}-${song.id}`}
                    className="hud-frame w-[150px] shrink-0"
                    style={
                      isActive
                        ? { background: '#FF2E63', filter: 'drop-shadow(0 0 10px rgba(255,46,99,0.5))' }
                        : undefined
                    }
                  >
                    <div className="hud-frame-inner flex h-full flex-col p-2">
                      <button
                        type="button"
                        onClick={() => onPlaySong(song, section.songs)}
                        className="relative aspect-square w-full overflow-hidden text-left focus-visible:outline-none"
                      >
                        <Artwork
                          src={song.thumbnail}
                          fallbackSrc={song.fallbackCover}
                          alt={song.title}
                          className="h-full w-full"
                        />
                        {isActive && (
                          <div className="absolute inset-0 flex items-center justify-center bg-black/45 text-[#00E5FF]">
                            {isPlaying ? (
                              <Pause className="h-6 w-6 fill-current" />
                            ) : (
                              <Play className="ml-0.5 h-6 w-6 fill-current" />
                            )}
                          </div>
                        )}
                      </button>

                      <div className="mt-2 flex items-start justify-between gap-1">
                        <button
                          type="button"
                          onClick={() => onPlaySong(song, section.songs)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <p
                            className="truncate font-mono text-[11px] font-bold"
                            style={{ color: isActive ? '#00E5FF' : '#FFFFFF' }}
                          >
                            {song.title}
                          </p>
                          <p className="mt-0.5 truncate font-mono text-[10px] font-medium text-[#FF2E63]">
                            {song.artist}
                          </p>
                        </button>
                        {!song.isLocal && (
                          <DownloadButton
                            song={song}
                            state={getDownloadState(song.id)}
                            onDownload={onDownloadSong}
                            size="sm"
                          />
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
