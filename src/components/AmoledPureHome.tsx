import { ChevronLeft, ChevronRight, Download, Heart, Palette, Pause, Play } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type { CatalogSection, Song } from '../types';
import { Artwork } from './Artwork';
import { DownloadButton, type DownloadState } from './DownloadButton';
import { GlassLogo } from './GlassLogo';

const AMOLED_CHIPS = [
  { id: 'romance', label: 'Romance', keywords: ['love', 'dil', 'ishq', 'pyar', 'tum', 'kesariya', 'tere', 'romantic'] },
  { id: 'feel-good', label: 'Feel good', keywords: ['happy', 'feel', 'vibe', 'dance', 'chaleya', 'sun', 'smile', 'good'] },
  { id: 'party', label: 'Party', keywords: ['party', 'dj', 'bass', 'remix', 'club', 'phonk', 'beat', 'nach'] },
  { id: 'relax', label: 'Relax', keywords: ['lofi', 'chill', 'calm', 'sleep', 'night', 'rain', 'slow', 'acoustic'] },
] as const;

const SECTION_COPY: Record<string, { kicker: string; title: string }> = {
  new_releases: { kicker: 'FRESH OUT OF THE STUDIO', title: 'New Releases' },
  trending: { kicker: 'EVERYONE IS PLAYING THESE', title: 'Trending Right Now' },
  bollywood: { kicker: 'THROWBACK TO THE OG ERAS OF MUSIC', title: 'Brb, Being Nostalgic!' },
  haryanvi: { kicker: 'HEAVY BASS & LOCAL ENERGY', title: 'Desi Bassline' },
  punjabi: { kicker: 'TURN THE VOLUME UP', title: 'Punjabi Heat' },
  phonk: { kicker: 'MIDNIGHT DRIVE VIBES', title: 'Phonk Drift' },
  english: { kicker: 'GLOBAL CHARTS & HITS', title: 'Worldwide Picks' },
};

interface AmoledPureHomeProps {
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

export function AmoledPureHome({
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
}: AmoledPureHomeProps) {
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

  const activeChipMeta = AMOLED_CHIPS.find((c) => c.id === selectedChip) ?? AMOLED_CHIPS[0];

  const heroSongs = useMemo(() => {
    const matches = allSongs.filter((s) => {
      const hay = `${s.title} ${s.artist} ${s.album ?? ''}`.toLowerCase();
      return activeChipMeta.keywords.some((kw) => hay.includes(kw));
    });
    return (matches.length >= 3 ? matches : allSongs).slice(0, 6);
  }, [allSongs, activeChipMeta]);

  const safeIndex = heroSongs.length > 0 ? heroIndex % heroSongs.length : 0;
  const activeHero = heroSongs[safeIndex] ?? allSongs[0];
  const isHeroPlaying = Boolean(activeHero && currentSong?.id === activeHero.id && isPlaying);

  const shiftHero = (dir: 1 | -1) => {
    if (heroSongs.length <= 1) return;
    setHeroIndex((prev) => (prev + dir + heroSongs.length) % heroSongs.length);
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <header className="flex items-center justify-between gap-2 pt-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <GlassLogo size={38} isPlaying={isPlaying} glowColor="#1DB954" iconUrl={activeAppIconUrl} />
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold tracking-tight text-white">
              {appDisplayName || 'EchoGlass'}
            </h1>
            <p className="text-[11px] text-[#888888]">Listen in pure black</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onOpenSupport}
            aria-label="Support the Developer"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1A1A1A] text-[#1DB954] transition-transform active:scale-95"
          >
            <Heart className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onOpenCustomize}
            className="flex h-9 items-center gap-1.5 rounded-full bg-[#1A1A1A] px-3.5 text-xs font-semibold text-white transition-transform active:scale-95"
          >
            <Palette className="h-3.5 w-3.5 text-[#1DB954]" />
            <span>Customize</span>
          </button>
        </div>
      </header>

      {/* Top Chips: dark grey pills, green selected */}
      <div className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4">
        {AMOLED_CHIPS.map((chip) => {
          const active = chip.id === selectedChip;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => {
                setSelectedChip(chip.id);
                setHeroIndex(0);
              }}
              className="h-9 shrink-0 rounded-full px-4 text-xs font-semibold transition-all active:scale-95"
              style={{
                backgroundColor: active ? '#1DB954' : '#1A1A1A',
                color: active ? '#000000' : '#FFFFFF',
              }}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* Swipeable Big Hero Cover */}
      {activeHero && (
        <section
          aria-label="Featured song"
          onTouchStart={(e) => {
            touchStartX.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartX.current === null) return;
            const dx = (e.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
            touchStartX.current = null;
            if (Math.abs(dx) > 40) {
              shiftHero(dx < 0 ? 1 : -1);
            }
          }}
          className="relative overflow-hidden rounded-[20px] bg-[#1A1A1A]"
        >
          <button
            type="button"
            onClick={() => onPlaySong(activeHero, heroSongs)}
            className="relative block aspect-[16/11] w-full text-left"
          >
            <Artwork
              src={activeHero.thumbnail}
              fallbackSrc={activeHero.fallbackCover}
              alt={activeHero.title}
              className="h-full w-full rounded-[20px]"
            />
            <div className="absolute inset-0 rounded-[20px] bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
            <div className="absolute right-4 bottom-4 left-4 flex items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#1DB954]">
                  {activeChipMeta.label} pick
                </p>
                <h2 className="mt-0.5 truncate text-xl font-bold text-white">
                  {activeHero.title}
                </h2>
                <p className="truncate text-xs text-[#B3B3B3]">{activeHero.artist}</p>
              </div>
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-black transition-transform active:scale-90">
                {isHeroPlaying ? (
                  <Pause className="h-5 w-5 fill-current" />
                ) : (
                  <Play className="ml-0.5 h-5 w-5 fill-current" />
                )}
              </span>
            </div>
          </button>

          {heroSongs.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => shiftHero(-1)}
                aria-label="Previous featured song"
                className="absolute top-1/2 left-2.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => shiftHero(1)}
                aria-label="Next featured song"
                className="absolute top-1/2 right-2.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <div className="absolute top-3 right-3 flex items-center gap-1">
                {heroSongs.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={`Slide ${idx + 1}`}
                    onClick={() => setHeroIndex(idx)}
                    className="h-1.5 rounded-full transition-all"
                    style={{
                      width: idx === safeIndex ? '18px' : '6px',
                      backgroundColor: idx === safeIndex ? '#1DB954' : 'rgba(255,255,255,0.45)',
                    }}
                  />
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {/* Offline Downloads Row */}
      {downloadedSongs.length > 0 && (
        <section className="space-y-3" aria-label="Downloads">
          <div className="flex items-end justify-between gap-2">
            <div>
              <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#888888]">
                <Download className="h-3 w-3 text-[#1DB954]" />
                SAVED ON DEVICE
              </p>
              <h2 className="text-xl font-bold text-white">Downloads</h2>
            </div>
            <span className="text-[11px] tabular-nums text-[#888888]">{downloadsStorageText}</span>
          </div>
          <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4">
            {downloadedSongs.slice(0, 10).map((song) => (
              <button
                key={`dl-${song.id}`}
                type="button"
                onClick={() => onPlaySong(song, downloadedSongs)}
                className="w-[138px] shrink-0 text-left transition-transform active:scale-95"
              >
                <Artwork
                  src={song.thumbnail}
                  fallbackSrc={song.fallbackCover}
                  alt={song.title}
                  className="aspect-square w-full rounded-[20px] bg-[#1A1A1A]"
                />
                <p className="mt-2 truncate text-sm font-semibold text-white">{song.title}</p>
                <p className="truncate text-xs text-[#888888]">{song.artist}</p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Horizontal Playlist Rows */}
      {sections.map((section) => {
        if (!section.songs.length) return null;
        const copy = SECTION_COPY[section.key] ?? {
          kicker: 'CURATED FOR YOU',
          title: section.title,
        };
        return (
          <section key={section.key} className="space-y-3">
            <div className="flex items-end justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-[#888888]">
                  {copy.kicker}
                </p>
                <h2 className="truncate text-xl font-bold text-white">{copy.title}</h2>
              </div>
              <button
                type="button"
                onClick={() => onOpenSearchCategory(section.title)}
                className="shrink-0 text-xs font-semibold text-[#888888] hover:text-white"
              >
                See all
              </button>
            </div>

            <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4">
              {section.songs.map((song) => {
                const isActive = currentSong?.id === song.id;
                return (
                  <div key={`${section.key}-${song.id}`} className="w-[146px] shrink-0">
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => onPlaySong(song, section.songs)}
                        className="block w-full text-left transition-transform active:scale-95"
                      >
                        <Artwork
                          src={song.thumbnail}
                          fallbackSrc={song.fallbackCover}
                          alt={song.title}
                          className="aspect-square w-full rounded-[20px] bg-[#1A1A1A]"
                        />
                        {isActive && (
                          <span className="absolute right-2.5 bottom-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-[#1DB954] text-black">
                            {isPlaying ? (
                              <Pause className="h-4 w-4 fill-current" />
                            ) : (
                              <Play className="ml-0.5 h-4 w-4 fill-current" />
                            )}
                          </span>
                        )}
                      </button>
                    </div>
                    <div className="mt-2 flex items-start justify-between gap-1">
                      <button
                        type="button"
                        onClick={() => onPlaySong(song, section.songs)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p
                          className="truncate text-sm font-semibold"
                          style={{ color: isActive ? '#1DB954' : '#FFFFFF' }}
                        >
                          {song.title}
                        </p>
                        <p className="truncate text-xs text-[#888888]">{song.artist}</p>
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
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
