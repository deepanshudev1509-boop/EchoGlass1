import { ArrowLeft, Heart, Pause, Play, Plus, Shuffle } from 'lucide-react';
import { ALL_CATALOG_SONGS, formatTime } from '../data/catalog';
import type { MoodPlaylist, Song } from '../types';
import { Artwork } from './Artwork';
import { DownloadButton, type DownloadState } from './DownloadButton';

interface MoodPlaylistScreenProps {
  mood: MoodPlaylist;
  currentSong: Song | null;
  isPlaying: boolean;
  likedSongIds: string[];
  onBack: () => void;
  onPlaySong: (song: Song, queue: Song[]) => void;
  onShufflePlay: (songs: Song[]) => void;
  onToggleLike: (song: Song) => void;
  onOpenPlaylistPicker: (song: Song) => void;
  getDownloadState?: (songId: string) => DownloadState;
  onDownloadSong?: (song: Song) => void;
}

export function MoodPlaylistScreen({
  mood,
  currentSong,
  isPlaying,
  likedSongIds,
  onBack,
  onPlaySong,
  onShufflePlay,
  onToggleLike,
  onOpenPlaylistPicker,
  getDownloadState,
  onDownloadSong,
}: MoodPlaylistScreenProps) {
  const songs = mood.songIds
    .map((id) => ALL_CATALOG_SONGS.find((s) => s.id === id))
    .filter((s): s is Song => Boolean(s));

  return (
    <div className="animate-fade-in space-y-5 pb-4">
      <header className="flex items-center justify-between pt-2">
        <button
          type="button"
          onClick={onBack}
          className="liquid-glass-button glass-text-primary flex h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Home</span>
        </button>
      </header>

      {/* Mood hero card */}
      <section
        className="relative overflow-hidden rounded-[32px] border border-white/20 p-5 shadow-2xl"
        style={{ background: mood.gradient }}
      >
        <img
          src={mood.cover}
          alt=""
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-30 mix-blend-overlay"
        />
        <div className="relative z-10">
          <p className="text-xs font-medium text-white/75">Mood Mix</p>
          <h1 className="font-display mt-1 text-[32px] font-bold leading-tight text-white">
            {mood.title}
          </h1>
          <p className="mt-1 text-sm text-white/80">{mood.subtitle}</p>
          <p className="mt-2 text-xs text-white/65 tabular-nums">
            {songs.length} curated tracks
          </p>

          <div className="mt-5 flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => songs[0] && onPlaySong(songs[0], songs)}
              className="accent-button flex h-12 flex-1 items-center justify-center gap-2 rounded-full text-sm font-semibold"
              style={{ backgroundColor: mood.accent, color: '#061016' }}
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Play All</span>
            </button>
            <button
              type="button"
              onClick={() => onShufflePlay(songs)}
              className="liquid-glass-button flex h-12 flex-1 items-center justify-center gap-2 rounded-full text-sm font-semibold text-white"
            >
              <Shuffle className="h-4 w-4" />
              <span>Shuffle</span>
            </button>
          </div>
        </div>
      </section>

      {/* Tracklist */}
      <section className="space-y-2.5" aria-label={`${mood.title} songs`}>
        {songs.map((song) => {
          const isActive = currentSong?.id === song.id;
          const isLiked = likedSongIds.includes(song.id);
          return (
            <div
              key={song.id}
              className="liquid-glass flex items-center gap-3 rounded-[24px] p-2.5"
            >
              <button
                type="button"
                onClick={() => onPlaySong(song, songs)}
                className="flex min-w-0 flex-1 items-center gap-3 text-left"
              >
                <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-[16px]">
                  <Artwork
                    src={song.thumbnail}
                    fallbackSrc={song.fallbackCover}
                    alt={song.title}
                    className="h-full w-full"
                  />
                  {isActive && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                      {isPlaying ? (
                        <Pause className="h-4 w-4 fill-current text-white" />
                      ) : (
                        <Play className="ml-0.5 h-4 w-4 fill-current text-white" />
                      )}
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p
                    className="truncate text-sm font-semibold"
                    style={{ color: isActive ? 'var(--accent-color)' : 'var(--text-primary)' }}
                  >
                    {song.title}
                  </p>
                  <p className="glass-text-secondary truncate text-xs">
                    {song.artist} <span aria-hidden="true">·</span>{' '}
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
                  className="flex h-9 w-9 items-center justify-center rounded-full"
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
                  className="glass-text-secondary flex h-9 w-9 items-center justify-center rounded-full"
                >
                  <Plus className="h-[17px] w-[17px]" />
                </button>
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}
