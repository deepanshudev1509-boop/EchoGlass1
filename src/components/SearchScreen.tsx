import { Heart, Loader2, Pause, Play, Plus, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CATEGORY_COVERS } from '../config';
import { formatTime } from '../data/catalog';
import { extractYouTubeVideoId, searchYouTubeSongs } from '../services/youtube';
import { searchWithYouTubeMusic } from '../services/ytmusic';
import type { MusicSource, Song } from '../types';
import { Artwork } from './Artwork';
import { DownloadButton, type DownloadState } from './DownloadButton';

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
}

const BROWSE_MOODS = [
  { label: 'Trending', query: 'Trending', cover: CATEGORY_COVERS.trending },
  { label: 'Bollywood', query: 'Bollywood', cover: CATEGORY_COVERS.bollywood },
  { label: 'Haryanvi', query: 'Haryanvi', cover: CATEGORY_COVERS.haryanvi },
  { label: 'Punjabi', query: 'Punjabi', cover: CATEGORY_COVERS.punjabi },
  { label: 'English', query: 'English', cover: CATEGORY_COVERS.english },
  { label: 'Arijit Singh', query: 'Arijit Singh', cover: CATEGORY_COVERS.bollywood },
];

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
            <Loader2 className="glass-text-secondary h-4 w-4 shrink-0 animate-spin" />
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

          {!loading && results.length === 0 && (query.trim().length >= 3 || extractYouTubeVideoId(query.trim())) ? (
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
