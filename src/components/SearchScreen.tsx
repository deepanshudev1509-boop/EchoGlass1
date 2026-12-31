import { ChevronRight, Flame, Heart, Pause, Play, Plus, Search, TrendingUp, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CATEGORY_COVERS } from '../config';
import { formatTime } from '../data/catalog';
import { extractYouTubeVideoId, searchYouTubeSongs } from '../services/youtube';
import { searchWithYouTubeMusic } from '../services/ytmusic';
import type { MusicSource, Song } from '../types';
import { Artwork } from './Artwork';
import { DownloadButton, type DownloadState } from './DownloadButton';
import { SearchLoadingPulse, SearchShimmerSkeleton } from './ShimmerSkeleton';
import { AmoledPureSearch } from './AmoledPureSearch';

interface SearchScreenProps {
  musicSource: MusicSource;
  initialQuery: string;
  onClearInitialQuery: () => void;
  currentSong: Song | null;
  isPlaying: boolean;
  likedSongIds: string[];
  onPlaySong: (song: Song, queue: Song[]) => void;
  onToggleLike: (song: Song) => void;
  onOpenPlaylistPicker: (song: Song) => void;
  getDownloadState?: (songId: string) => DownloadState;
  onDownloadSong?: (song: Song) => void;
  isHudTheme?: boolean;
  isAmoledTheme?: boolean;
}

const BROWSE_MOODS = [
  { label: 'Trending', query: 'Trending', cover: CATEGORY_COVERS.trending },
  { label: 'Bollywood', query: 'Bollywood', cover: CATEGORY_COVERS.bollywood },
  { label: 'Haryanvi', query: 'Haryanvi', cover: CATEGORY_COVERS.haryanvi },
  { label: 'Punjabi', query: 'Punjabi', cover: CATEGORY_COVERS.punjabi },
  { label: 'English', query: 'English', cover: CATEGORY_COVERS.english },
  { label: 'Arijit Singh', query: 'Arijit Singh', cover: CATEGORY_COVERS.bollywood },
];

const HUD_MOODS_AND_MOMENTS = [
  { label: 'Chill', query: 'Chill Lofi', bg: 'linear-gradient(135deg, #0b5d69 0%, #0f2c42 100%)', stripe: '#00E5FF' },
  { label: 'Commute', query: 'Road Trip Songs', bg: 'linear-gradient(135deg, #2d3e8f 0%, #10193d 100%)', stripe: '#60A5FA' },
  { label: 'Energize', query: 'Workout Energy Hits', bg: 'linear-gradient(135deg, #b45309 0%, #3f1809 100%)', stripe: '#FACC15' },
  { label: 'Feel good', query: 'Feel Good Hits', bg: 'linear-gradient(135deg, #0f766e 0%, #072d2c 100%)', stripe: '#34D399' },
  { label: 'Focus', query: 'Focus Instrumental', bg: 'linear-gradient(135deg, #4338ca 0%, #141236 100%)', stripe: '#A78BFA' },
  { label: 'Gaming', query: 'Phonk Gaming Mix', bg: 'linear-gradient(135deg, #9d174d 0%, #2a0a1e 100%)', stripe: '#F472B6' },
  { label: 'Party', query: 'Party Dance Hits', bg: 'linear-gradient(135deg, #be123c 0%, #3b0a1a 100%)', stripe: '#FF2E63' },
  { label: 'Romance', query: 'Romantic Hindi Songs', bg: 'linear-gradient(135deg, #7e22ce 0%, #250b42 100%)', stripe: '#E879F9' },
] as const;

export function SearchScreen({
  musicSource,
  initialQuery,
  onClearInitialQuery,
  currentSong,
  isPlaying,
  likedSongIds,
  onPlaySong,
  onToggleLike,
  onOpenPlaylistPicker,
  getDownloadState,
  onDownloadSong,
  isHudTheme = false,
  isAmoledTheme = false,
}: SearchScreenProps) {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<Song[]>([]);
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (initialQuery) {
      setQuery(initialQuery);
      onClearInitialQuery();
    }
  }, [initialQuery, onClearInitialQuery]);

  useEffect(() => {
    let active = true;
    const trimmed = query.trim();

    if (!trimmed) {
      setResults([]);
      setNote(undefined);
      setLoading(false);
      return;
    }

    const isDirectLink = Boolean(extractYouTubeVideoId(trimmed));
    if (!isDirectLink && trimmed.length < 3) {
      setResults([]);
      setNote('Type at least 3 letters to search');
      setLoading(false);
      return;
    }

    const handle = window.setTimeout(async () => {
      setLoading(true);
      if (musicSource === 'ytmusic') {
        const response = await searchWithYouTubeMusic(trimmed);
        if (!active) return;
        setResults(response.songs);
        setNote(response.note);
        setLoading(false);
      } else {
        const response = await searchYouTubeSongs(trimmed);
        if (!active) return;
        setResults(response.songs);
        setNote(response.note);
        setLoading(false);
      }
    }, isDirectLink ? 100 : 600);

    return () => {
      active = false;
      window.clearTimeout(handle);
    };
  }, [query, musicSource]);

  if (isAmoledTheme) {
    return (
      <AmoledPureSearch
        query={query}
        onChangeQuery={setQuery}
        results={results}
        loading={loading}
        note={note}
        currentSong={currentSong}
        isPlaying={isPlaying}
        likedSongIds={likedSongIds}
        onPlaySong={onPlaySong}
        onToggleLike={onToggleLike}
        onOpenPlaylistPicker={onOpenPlaylistPicker}
        getDownloadState={getDownloadState}
        onDownloadSong={onDownloadSong}
      />
    );
  }

  if (isHudTheme) {
    return (
      <div className="space-y-5 pb-6">
        <header className="pt-2">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.24em] text-[#00E5FF]">
            SIGNAL SCANNER
          </p>
          <h1 className="font-display mt-0.5 text-[26px] font-bold uppercase tracking-[0.08em] text-white">
            // SEARCH
          </h1>
        </header>

        {/* Big cut-corner search bar */}
        <div className="sticky top-2 z-20">
          <div className="hud-frame">
            <div className="hud-frame-inner flex items-center gap-3 px-4 py-3.5">
              <Search className="h-5 w-5 shrink-0 text-[#00E5FF]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search songs, artists, or URL..."
                aria-label="Search songs or paste YouTube URL"
                className="font-mono min-w-0 flex-1 bg-transparent text-sm text-white placeholder:text-slate-400 focus:outline-none"
              />
              {loading ? (
                <SearchLoadingPulse color="#00E5FF" />
              ) : query ? (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="flex h-7 w-7 shrink-0 items-center justify-center bg-[#00E5FF]/15 text-[#00E5FF]"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {!query.trim() ? (
          <div className="space-y-5">
            {/* Red Charts Banner */}
            <button
              type="button"
              onClick={() => setQuery('Top 50 India')}
              className="hud-frame-pink block w-full text-left transition-transform active:scale-[0.98]"
            >
              <div
                className="hud-frame-inner relative flex items-center justify-between gap-3 overflow-hidden px-4 py-5"
                style={{
                  background: 'linear-gradient(115deg, #4b0719 0%, #991b3a 55%, #dc1e4d 100%)',
                }}
              >
                <div className="flex items-center gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center border border-white/30 bg-black/25 text-white">
                    <TrendingUp className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="font-mono flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-[0.22em] text-rose-200">
                      <Flame className="h-3 w-3" />
                      LIVE RANKINGS
                    </p>
                    <p className="font-display text-2xl font-bold uppercase tracking-[0.08em] text-white">
                      Charts
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-6 w-6 shrink-0 text-white" />
              </div>
            </button>

            {/* Moods & moments 2-col colorful cut-corner grid */}
            <section className="space-y-3" aria-label="Moods and moments">
              <div>
                <p className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.22em] text-[#00E5FF]">
                  CURATED FREQUENCIES
                </p>
                <h2 className="font-display text-xl font-bold tracking-[0.04em] text-white">
                  Moods &amp; moments
                </h2>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {HUD_MOODS_AND_MOMENTS.map((tile) => (
                  <button
                    key={tile.label}
                    type="button"
                    onClick={() => setQuery(tile.query)}
                    className="hud-frame group block text-left transition-transform active:scale-[0.97]"
                  >
                    <div
                      className="hud-hero-cut relative flex h-24 items-end overflow-hidden p-3.5"
                      style={{ background: tile.bg }}
                    >
                      <span
                        className="absolute inset-y-0 left-0 w-1.5"
                        style={{
                          backgroundColor: tile.stripe,
                          boxShadow: `0 0 14px ${tile.stripe}`,
                        }}
                      />
                      <span className="font-display text-base font-bold tracking-[0.04em] text-white">
                        {tile.label}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          </div>
        ) : (
          <section className="space-y-3" aria-label="Search results">
            {note && (
              <p className="font-mono px-1 text-[11px] text-[#00E5FF]">{note}</p>
            )}
            {loading ? (
              <SearchShimmerSkeleton theme="hud" count={6} />
            ) : !loading &&
            results.length === 0 &&
            (query.trim().length >= 3 || extractYouTubeVideoId(query.trim())) ? (
              <div className="hud-frame">
                <div className="hud-frame-inner px-6 py-10 text-center">
                  <p className="font-display text-sm font-bold uppercase tracking-[0.08em] text-white">
                    No matching songs
                  </p>
                  <p className="font-mono mt-1 text-[11px] text-slate-400">
                    Try another title, artist, or YouTube URL.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {results.map((song) => {
                  const isActive = currentSong?.id === song.id;
                  const isLiked = likedSongIds.includes(song.id);
                  return (
                    <div key={song.id} className="hud-frame">
                      <div className="hud-frame-inner flex items-center gap-3 p-2.5">
                        <button
                          type="button"
                          onClick={() => onPlaySong(song, results)}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-none"
                        >
                          <div className="hud-hero-cut relative h-12 w-12 shrink-0 overflow-hidden bg-black/50">
                            <Artwork
                              src={song.thumbnail}
                              fallbackSrc={song.fallbackCover}
                              alt={song.title}
                              className="h-full w-full"
                            />
                            {isActive && (
                              <div className="absolute inset-0 flex items-center justify-center bg-black/55">
                                {isPlaying ? (
                                  <Pause className="h-4 w-4 fill-current text-[#00E5FF]" />
                                ) : (
                                  <Play className="ml-0.5 h-4 w-4 fill-current text-[#00E5FF]" />
                                )}
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p
                              className="font-display truncate text-sm font-semibold"
                              style={{ color: isActive ? '#00E5FF' : '#FFFFFF' }}
                            >
                              {song.title}
                            </p>
                            <p className="font-mono mt-0.5 truncate text-[10.5px] text-[#FF2E63]">
                              {song.artist}
                              <span className="text-slate-400"> · {formatTime(song.duration)}</span>
                            </p>
                          </div>
                        </button>

                        <div className="flex shrink-0 items-center gap-0.5">
                          {onDownloadSong && !song.isLocal && (
                            <DownloadButton
                              song={song}
                              state={
                                getDownloadState
                                  ? getDownloadState(song.id)
                                  : { status: 'idle', progress: 0 }
                              }
                              onDownload={onDownloadSong}
                              size="sm"
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => onToggleLike(song)}
                            aria-label={isLiked ? 'Unlike' : 'Like'}
                            className="flex h-9 w-9 items-center justify-center transition-transform active:scale-90"
                          >
                            <Heart
                              className="h-[17px] w-[17px]"
                              style={{
                                color: isLiked ? '#FF2E63' : '#94a3b8',
                                fill: isLiked ? '#FF2E63' : 'none',
                              }}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenPlaylistPicker(song)}
                            aria-label="Add to playlist"
                            className="flex h-9 w-9 items-center justify-center text-[#00E5FF] transition-transform active:scale-90"
                          >
                            <Plus className="h-[17px] w-[17px]" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="animate-fade-in space-y-5 pb-4">
      <header className="pt-2">
        <h1 className="font-display glass-text-primary text-[26px] font-bold tracking-tight">
          Search
        </h1>
        <p className="glass-text-muted mt-0.5 text-xs">
          Find any song or paste a YouTube link to play immediately
        </p>
      </header>

      {/* Floating glass search input */}
      <div className="sticky top-2 z-20">
        <div className="liquid-glass-strong flex items-center gap-3 rounded-full px-4 py-2.5">
          <Search className="glass-text-secondary h-[18px] w-[18px] shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Songs, artists, or YouTube URL"
            aria-label="Search songs or paste YouTube URL"
            className="glass-text-primary placeholder:glass-text-muted min-w-0 flex-1 bg-transparent text-sm focus:outline-none"
          />
          {loading ? (
            <SearchLoadingPulse color="var(--accent-color)" />
          ) : query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/15 glass-text-primary transition-transform active:scale-90"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Empty query browse grid */}
      {!query.trim() ? (
        <section className="space-y-3" aria-label="Browse categories">
          <h2 className="font-display glass-text-primary text-base font-semibold">
            Explore vibes
          </h2>
          <div className="grid grid-cols-2 gap-3">
            {BROWSE_MOODS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => setQuery(item.query)}
                className="liquid-glass group relative h-28 overflow-hidden rounded-[26px] text-left transition-transform active:scale-[0.97]"
              >
                <Artwork
                  src={item.cover}
                  alt={item.label}
                  className="absolute inset-0 h-full w-full"
                  imgClassName="opacity-70 transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
                <div className="relative flex h-full flex-col justify-end p-4">
                  <span className="font-display text-base font-bold text-white">
                    {item.label}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <section className="space-y-3" aria-label="Search results">
          {note && (
            <p className="glass-text-muted px-1 text-xs leading-relaxed">
              {note}
            </p>
          )}

          {loading ? (
            <SearchShimmerSkeleton theme="glass" count={6} />
          ) : !loading && results.length === 0 && (query.trim().length >= 3 || extractYouTubeVideoId(query.trim())) ? (
            <div className="liquid-glass rounded-[28px] px-6 py-10 text-center">
              <p className="glass-text-primary text-sm font-semibold">No matching songs</p>
              <p className="glass-text-muted mt-1 text-xs">
                Try another title, artist name, or paste a direct YouTube link.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {results.map((song) => {
                const isActive = currentSong?.id === song.id;
                const isLiked = likedSongIds.includes(song.id);
                return (
                  <div
                    key={song.id}
                    className="liquid-glass flex items-center gap-3 rounded-[24px] p-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => onPlaySong(song, results)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-none"
                    >
                      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[18px]">
                        <Artwork
                          src={song.thumbnail}
                          fallbackSrc={song.fallbackCover}
                          alt={song.title}
                          className="h-full w-full"
                        />
                        {isActive && (
                          <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                            {isPlaying ? (
                              <Pause className="h-5 w-5 fill-current text-white" />
                            ) : (
                              <Play className="ml-0.5 h-5 w-5 fill-current text-white" />
                            )}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p
                          className="truncate text-sm font-semibold leading-snug"
                          style={{
                            color: isActive ? 'var(--accent-color)' : 'var(--text-primary)',
                          }}
                        >
                          {song.title}
                        </p>
                        <p className="glass-text-secondary mt-0.5 truncate text-xs">
                          {song.artist}
                          {song.album ? (
                            <>
                              {' '}
                              <span aria-hidden="true">·</span> {song.album}
                            </>
                          ) : null}{' '}
                          <span aria-hidden="true">·</span>{' '}
                          <span className="tabular-nums">{formatTime(song.duration)}</span>
                        </p>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-0.5">
                      {onDownloadSong && !song.isLocal && (
                        <DownloadButton
                          song={song}
                          state={
                            getDownloadState
                              ? getDownloadState(song.id)
                              : { status: 'idle', progress: 0 }
                          }
                          onDownload={onDownloadSong}
                          size="sm"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => onToggleLike(song)}
                        aria-label={isLiked ? 'Unlike' : 'Like'}
                        className="flex h-9 w-9 items-center justify-center rounded-full transition-transform active:scale-90"
                      >
                        <Heart
                          className="h-[17px] w-[17px]"
                          style={{
                            color: isLiked ? 'var(--accent-color)' : 'var(--text-secondary)',
                            fill: isLiked ? 'var(--accent-color)' : 'none',
                          }}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenPlaylistPicker(song)}
                        aria-label="Add to playlist"
                        className="glass-text-secondary flex h-9 w-9 items-center justify-center rounded-full transition-transform active:scale-90"
                      >
                        <Plus className="h-[17px] w-[17px]" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
