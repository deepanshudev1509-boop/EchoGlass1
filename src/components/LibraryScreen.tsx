import { ArrowLeft, Heart, ListMusic, Pause, Play, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { ALL_CATALOG_SONGS, formatTime } from '../data/catalog';
import type { Playlist, Song } from '../types';
import { Artwork } from './Artwork';

interface LibraryScreenProps {
  likedSongs: Song[];
  playlists: Playlist[];
  allKnownSongs: Song[];
  currentSong: Song | null;
  isPlaying: boolean;
  onPlaySong: (song: Song, queue: Song[]) => void;
  onToggleLike: (song: Song) => void;
  onCreatePlaylist: (name: string, description?: string) => void;
  onDeletePlaylist: (playlistId: string) => void;
  onRemoveSongFromPlaylist: (playlistId: string, songId: string) => void;
  onOpenPlaylistPicker: (song: Song) => void;
}

export function LibraryScreen({
  likedSongs,
  playlists,
  allKnownSongs,
  currentSong,
  isPlaying,
  onPlaySong,
  onToggleLike,
  onCreatePlaylist,
  onDeletePlaylist,
  onRemoveSongFromPlaylist,
  onOpenPlaylistPicker,
}: LibraryScreenProps) {
  const [segment, setSegment] = useState<'liked' | 'playlists'>('liked');
  const [openPlaylistId, setOpenPlaylistId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [newPlaylistDesc, setNewPlaylistDesc] = useState('');

  const findSong = (id: string) =>
    allKnownSongs.find((s) => s.id === id) || ALL_CATALOG_SONGS.find((s) => s.id === id);

  const openedPlaylist = playlists.find((p) => p.id === openPlaylistId) ?? null;

  const handleCreatePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPlaylistName.trim();
    if (!trimmed) return;
    onCreatePlaylist(trimmed, newPlaylistDesc.trim());
    setNewPlaylistName('');
    setNewPlaylistDesc('');
    setShowCreateForm(false);
  };

  // Playlist detail view
  if (openedPlaylist) {
    const playlistSongs = openedPlaylist.songIds
      .map((id) => findSong(id))
      .filter((s): s is Song => Boolean(s));

    return (
      <div className="animate-fade-in space-y-5 pb-4">
        <header className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={() => setOpenPlaylistId(null)}
            className="liquid-glass-button glass-text-primary flex h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Library</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onDeletePlaylist(openedPlaylist.id);
              setOpenPlaylistId(null);
            }}
            aria-label="Delete playlist"
            className="liquid-glass-button flex h-10 w-10 items-center justify-center rounded-full text-rose-400"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </header>

        <div className="liquid-glass rounded-[30px] p-5">
          <div className="flex items-center gap-4">
            {playlistSongs[0] ? (
              <Artwork
                src={playlistSongs[0].thumbnail}
                fallbackSrc={playlistSongs[0].fallbackCover}
                alt={openedPlaylist.name}
                className="h-20 w-20 shrink-0 rounded-[22px]"
              />
            ) : (
              <div className="liquid-glass-subtle flex h-20 w-20 shrink-0 items-center justify-center rounded-[22px]">
                <ListMusic className="glass-text-secondary h-8 w-8" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <h1 className="font-display glass-text-primary truncate text-xl font-bold">
                {openedPlaylist.name}
              </h1>
              {openedPlaylist.description && (
                <p className="glass-text-secondary mt-0.5 line-clamp-2 text-xs">
                  {openedPlaylist.description}
                </p>
              )}
              <p className="glass-text-muted mt-1 text-xs tabular-nums">
                {playlistSongs.length} {playlistSongs.length === 1 ? 'song' : 'songs'}
              </p>
            </div>
          </div>

          {playlistSongs.length > 0 && (
            <button
              type="button"
              onClick={() => onPlaySong(playlistSongs[0], playlistSongs)}
              className="accent-button mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Play playlist</span>
            </button>
          )}
        </div>

        {playlistSongs.length === 0 ? (
          <div className="liquid-glass rounded-[28px] px-6 py-10 text-center">
            <p className="glass-text-primary text-sm font-semibold">This playlist is empty</p>
            <p className="glass-text-muted mt-1 text-xs">
              Tap the + button on any song to add it here.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {playlistSongs.map((song) => {
              const isActive = currentSong?.id === song.id;
              return (
                <div
                  key={song.id}
                  className="liquid-glass flex items-center gap-3 rounded-[24px] p-2.5"
                >
                  <button
                    type="button"
                    onClick={() => onPlaySong(song, playlistSongs)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <Artwork
                      src={song.thumbnail}
                      fallbackSrc={song.fallbackCover}
                      alt={song.title}
                      className="h-12 w-12 shrink-0 rounded-[16px]"
                    />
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
                  <button
                    type="button"
                    onClick={() => onRemoveSongFromPlaylist(openedPlaylist.id, song.id)}
                    aria-label="Remove from playlist"
                    className="glass-text-muted flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:text-rose-400"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="animate-fade-in space-y-5 pb-4">
      <header className="flex items-center justify-between pt-2">
        <div>
          <h1 className="font-display glass-text-primary text-[26px] font-bold tracking-tight">
            Library
          </h1>
          <p className="glass-text-muted mt-0.5 text-xs tabular-nums">
            {likedSongs.length} liked <span aria-hidden="true">·</span> {playlists.length} playlists
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setSegment('playlists');
            setShowCreateForm(true);
          }}
          aria-label="Create playlist"
          className="liquid-glass-button glass-text-primary flex h-10 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold"
        >
          <Plus className="h-4 w-4" />
          <span>New</span>
        </button>
      </header>

      {/* Glass segmented control */}
      <div className="liquid-glass grid grid-cols-2 rounded-full p-1">
        <button
          type="button"
          onClick={() => setSegment('liked')}
          className="h-10 rounded-full text-sm font-semibold transition-all duration-200"
          style={
            segment === 'liked'
              ? {
                  backgroundColor: 'var(--accent-color)',
                  color: '#061016',
                }
              : {
                  color: 'var(--text-secondary)',
                }
          }
        >
          Liked Songs
        </button>
        <button
          type="button"
          onClick={() => setSegment('playlists')}
          className="h-10 rounded-full text-sm font-semibold transition-all duration-200"
          style={
            segment === 'playlists'
              ? {
                  backgroundColor: 'var(--accent-color)',
                  color: '#061016',
                }
              : {
                  color: 'var(--text-secondary)',
                }
          }
        >
          Playlists
        </button>
      </div>

      {/* Create playlist inline sheet */}
      {showCreateForm && segment === 'playlists' && (
        <form onSubmit={handleCreatePlaylist} className="liquid-glass space-y-3 rounded-[28px] p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display glass-text-primary text-sm font-semibold">
              New playlist
            </h2>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="glass-text-muted flex h-7 w-7 items-center justify-center rounded-full"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <input
            type="text"
            value={newPlaylistName}
            onChange={(e) => setNewPlaylistName(e.target.value)}
            placeholder="Playlist title"
            className="liquid-glass-subtle glass-text-primary placeholder:glass-text-muted w-full rounded-2xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-white/30"
          />
          <input
            type="text"
            value={newPlaylistDesc}
            onChange={(e) => setNewPlaylistDesc(e.target.value)}
            placeholder="Short note (optional)"
            className="liquid-glass-subtle glass-text-primary placeholder:glass-text-muted w-full rounded-2xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-white/30"
          />
          <button
            type="submit"
            disabled={!newPlaylistName.trim()}
            className="accent-button h-11 w-full rounded-full text-sm font-semibold disabled:opacity-40"
          >
            Save playlist
          </button>
        </form>
      )}

      {segment === 'liked' ? (
        likedSongs.length === 0 ? (
          <div className="liquid-glass rounded-[28px] px-6 py-12 text-center">
            <Heart className="glass-text-muted mx-auto mb-3 h-8 w-8 opacity-60" />
            <p className="glass-text-primary text-sm font-semibold">No liked songs yet</p>
            <p className="glass-text-muted mt-1 text-xs">
              Tap the heart icon on any track to save it here.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => onPlaySong(likedSongs[0], likedSongs)}
              className="accent-button flex h-11 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Play all liked songs</span>
            </button>

            <div className="space-y-2.5">
              {likedSongs.map((song) => {
                const isActive = currentSong?.id === song.id;
                return (
                  <div
                    key={song.id}
                    className="liquid-glass flex items-center gap-3 rounded-[24px] p-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => onPlaySong(song, likedSongs)}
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

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onToggleLike(song)}
                        aria-label="Unlike song"
                        className="flex h-10 w-10 items-center justify-center rounded-full"
                      >
                        <Heart
                          className="h-[18px] w-[18px]"
                          style={{ color: 'var(--accent-color)', fill: 'var(--accent-color)' }}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenPlaylistPicker(song)}
                        aria-label="Add to playlist"
                        className="glass-text-secondary flex h-10 w-10 items-center justify-center rounded-full"
                      >
                        <Plus className="h-[18px] w-[18px]" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )
      ) : (
        <div className="space-y-2.5">
          {playlists.length === 0 ? (
            <div className="liquid-glass rounded-[28px] px-6 py-12 text-center">
              <ListMusic className="glass-text-muted mx-auto mb-3 h-8 w-8 opacity-60" />
              <p className="glass-text-primary text-sm font-semibold">No playlists created</p>
              <p className="glass-text-muted mt-1 text-xs">
                Tap New above to organize your favorite tracks.
              </p>
            </div>
          ) : (
            playlists.map((pl) => {
              const firstSong = pl.songIds.map((id) => findSong(id)).find(Boolean);
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => setOpenPlaylistId(pl.id)}
                  className="liquid-glass flex w-full items-center gap-3.5 rounded-[26px] p-3 text-left transition-transform active:scale-[0.98]"
                >
                  {firstSong ? (
                    <Artwork
                      src={firstSong.thumbnail}
                      fallbackSrc={firstSong.fallbackCover}
                      alt={pl.name}
                      className="h-14 w-14 shrink-0 rounded-[18px]"
                    />
                  ) : (
                    <div className="liquid-glass-subtle flex h-14 w-14 shrink-0 items-center justify-center rounded-[18px]">
                      <ListMusic className="glass-text-secondary h-6 w-6" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-display glass-text-primary truncate text-[15px] font-semibold">
                      {pl.name}
                    </p>
                    <p className="glass-text-secondary mt-0.5 truncate text-xs">
                      {pl.songIds.length} {pl.songIds.length === 1 ? 'song' : 'songs'}
                      {pl.description ? ` · ${pl.description}` : ''}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
