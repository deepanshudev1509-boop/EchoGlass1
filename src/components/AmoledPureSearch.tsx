import { ChevronRight, Flame, Heart, Pause, Play, Plus, Search, TrendingUp, X } from 'lucide-react';
import { formatTime } from '../data/catalog';
import { extractYouTubeVideoId } from '../services/youtube';
import type { Song } from '../types';
import { Artwork } from './Artwork';
import { DownloadButton, type DownloadState } from './DownloadButton';
import { SearchLoadingPulse, SearchShimmerSkeleton } from './ShimmerSkeleton';

const MOODS_AND_MOMENTS = [
  { label: 'Chill', query: 'Chill Lofi', bg: '#1e3a5f' },
  { label: 'Commute', query: 'Road Trip Songs', bg: '#2f3d7e' },
  { label: 'Energize', query: 'Energy Hits', bg: '#b45309' },
  { label: 'Feel good', query: 'Feel Good Songs', bg: '#0f766e' },
  { label: 'Focus', query: 'Focus Music', bg: '#4338ca' },
  { label: 'Gaming', query: 'Gaming Phonk', bg: '#9d174d' },
  { label: 'Party', query: 'Party Hits', bg: '#be123c' },
  { label: 'Romance', query: 'Romantic Hindi Songs', bg: '#7e22ce' },
  { label: 'Sad', query: 'Sad Songs', bg: '#334155' },
  { label: 'Sleep', query: 'Sleep Relaxing Music', bg: '#1e1b4b' },
  { label: 'Workout', query: 'Workout Gym Songs', bg: '#9a3412' },
] as const;

const GENRES = [
  { label: 'Bollywood', query: 'Bollywood Hits', bg: '#881337' },
  { label: 'Punjabi', query: 'Punjabi Songs', bg: '#065f46' },
  { label: 'Haryanvi', query: 'Haryanvi Hits', bg: '#713f12' },
  { label: 'Pop', query: 'Pop Hits', bg: '#1d4ed8' },
  { label: 'Hip-Hop', query: 'Hip Hop Rap', bg: '#581c87' },
  { label: 'Lo-Fi', query: 'Lofi Beats', bg: '#155e75' },
  { label: 'Phonk', query: 'Phonk Drift', bg: '#3f3f46' },
  { label: 'Indie', query: 'Indian Indie Music', bg: '#0f766e' },
] as const;

interface AmoledPureSearchProps {
  query: string;
  onChangeQuery: (value: string) => void;
  results: Song[];
  loading: boolean;
  note?: string;
  currentSong: Song | null;
  isPlaying: boolean;
  likedSongIds: string[];
  onPlaySong: (song: Song, queue: Song[]) => void;
  onToggleLike: (song: Song) => void;
  onOpenPlaylistPicker: (song: Song) => void;
  getDownloadState?: (songId: string) => DownloadState;
  onDownloadSong?: (song: Song) => void;
}

export function AmoledPureSearch({
  query,
  onChangeQuery,
  results,
  loading,
  note,
  currentSong,
  isPlaying,
  likedSongIds,
  onPlaySong,
  onToggleLike,
  onOpenPlaylistPicker,
  getDownloadState,
  onDownloadSong,
}: AmoledPureSearchProps) {
  return (
    <div className="space-y-5 pb-8">
      <header className="pt-2">
        <h1 className="text-[26px] font-bold tracking-tight text-white">Search</h1>
      </header>

      {/* Rounded search bar */}
      <div className="sticky top-2 z-20">
        <div className="flex items-center gap-3 rounded-[20px] bg-[#1A1A1A] px-4 py-3.5">
          <Search className="h-5 w-5 shrink-0 text-[#A3A3A3]" />
          <input
            type="text"
            value={query}
            onChange={(e) => onChangeQuery(e.target.value)}
            placeholder="Songs, artists, or YouTube URL"
            aria-label="Search songs or paste YouTube URL"
            className="min-w-0 flex-1 bg-transparent text-sm text-white placeholder:text-[#888888] focus:outline-none"
          />
          {loading ? (
            <SearchLoadingPulse color="#1DB954" />
          ) : query ? (
            <button
              type="button"
              onClick={() => onChangeQuery('')}
              aria-label="Clear search"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-white"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      </div>

      {!query.trim() ? (
        <div className="space-y-6">
          {/* Big red Charts banner */}
          <button
            type="button"
            onClick={() => onChangeQuery('Top 50 India')}
            className="flex w-full items-center justify-between gap-3 rounded-[20px] p-5 text-left transition-transform active:scale-[0.98]"
            style={{
              background: 'linear-gradient(120deg, #991b1b 0%, #dc2626 65%, #ef4444 100%)',
            }}
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-black/25 text-white">
                <TrendingUp className="h-6 w-6" />
              </div>
              <div>
                <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-red-100">
                  <Flame className="h-3 w-3" />
                  Top Rankings
                </p>
                <p className="text-2xl font-bold text-white">Charts</p>
              </div>
            </div>
            <ChevronRight className="h-6 w-6 shrink-0 text-white" />
          </button>

          {/* Moods & moments */}
          <section className="space-y-3" aria-label="Moods and moments">
            <h2 className="text-lg font-bold text-white">Moods &amp; moments</h2>
            <div className="grid grid-cols-2 gap-3">
              {MOODS_AND_MOMENTS.map((tile) => (
                <button
                  key={tile.label}
                  type="button"
                  onClick={() => onChangeQuery(tile.query)}
                  className="flex h-[84px] items-end rounded-[20px] p-4 text-left transition-transform active:scale-[0.97]"
                  style={{ backgroundColor: tile.bg }}
                >
                  <span className="text-base font-bold text-white">{tile.label}</span>
                </button>
              ))}
            </div>
          </section>

          {/* Genres */}
          <section className="space-y-3" aria-label="Genres">
            <h2 className="text-lg font-bold text-white">Genres</h2>
            <div className="grid grid-cols-2 gap-3">
              {GENRES.map((tile) => (
                <button
                  key={tile.label}
                  type="button"
                  onClick={() => onChangeQuery(tile.query)}
                  className="flex h-[84px] items-end rounded-[20px] p-4 text-left transition-transform active:scale-[0.97]"
                  style={{ backgroundColor: tile.bg }}
                >
                  <span className="text-base font-bold text-white">{tile.label}</span>
                </button>
              ))}
            </div>
          </section>
        </div>
      ) : (
        <section className="space-y-3" aria-label="Search results">
          {note && <p className="px-1 text-xs text-[#A3A3A3]">{note}</p>}
          {loading ? (
            <SearchShimmerSkeleton theme="amoled" count={6} />
          ) : !loading &&
          results.length === 0 &&
          (query.trim().length >= 3 || extractYouTubeVideoId(query.trim())) ? (
            <div className="rounded-[20px] bg-[#1A1A1A] px-6 py-10 text-center">
              <p className="text-sm font-semibold text-white">No matching songs</p>
              <p className="mt-1 text-xs text-[#888888]">
                Try another title, artist name, or paste a YouTube link.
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
                    className="flex items-center gap-3 rounded-[20px] bg-[#1A1A1A] p-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => onPlaySong(song, results)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-[14px]">
                        <Artwork
                          src={song.thumbnail}
                          fallbackSrc={song.fallbackCover}
                          alt={song.title}
                          className="h-full w-full"
                        />
                        {isActive && (
                          <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                            {isPlaying ? (
                              <Pause className="h-4 w-4 fill-current text-[#1DB954]" />
                            ) : (
                              <Play className="ml-0.5 h-4 w-4 fill-current text-[#1DB954]" />
                            )}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p
                          className="truncate text-sm font-semibold"
                          style={{ color: isActive ? '#1DB954' : '#FFFFFF' }}
                        >
                          {song.title}
                        </p>
                        <p className="truncate text-xs text-[#888888]">
                          {song.artist} · {formatTime(song.duration)}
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
                        className="flex h-9 w-9 items-center justify-center"
                      >
                        <Heart
                          className="h-[17px] w-[17px]"
                          style={{
                            color: isLiked ? '#1DB954' : '#A3A3A3',
                            fill: isLiked ? '#1DB954' : 'none',
                          }}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenPlaylistPicker(song)}
                        aria-label="Add to playlist"
                        className="flex h-9 w-9 items-center justify-center text-[#A3A3A3]"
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
