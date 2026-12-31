import { Check, Plus, X } from 'lucide-react';
import { useState } from 'react';
import type { Playlist, Song } from '../types';
import { useBackLayer } from '../utils/backStack';
import { useBodyScrollLock } from '../utils/scrollLock';
import { Artwork } from './Artwork';

interface PlaylistPickerSheetProps {
  song: Song | null;
  playlists: Playlist[];
  onClose: () => void;
  onToggleSongInPlaylist: (playlistId: string, song: Song) => void;
  onCreatePlaylistWithSong: (name: string, song: Song) => void;
}

export function PlaylistPickerSheet({
  song,
  playlists,
  onClose,
  onToggleSongInPlaylist,
  onCreatePlaylistWithSong,
}: PlaylistPickerSheetProps) {
  const [newName, setNewName] = useState('');

  useBodyScrollLock(Boolean(song));
  useBackLayer(Boolean(song), 'playlist-picker', onClose);

  if (!song) return null;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    onCreatePlaylistWithSong(trimmed, song);
    setNewName('');
  };

  return (
    <div
      className="fixed inset-0 z-[110] flex items-end justify-center overscroll-none bg-black/55 backdrop-blur-sm"
      style={{ touchAction: 'none' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Add to playlist"
    >
      <div
        className="animate-sheet-up liquid-glass-strong w-full max-w-[430px] rounded-t-[34px] px-5 pt-3 pb-[max(24px,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/30" />

        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Artwork
              src={song.thumbnail}
              fallbackSrc={song.fallbackCover}
              alt={song.title}
              className="h-11 w-11 shrink-0 rounded-2xl"
            />
            <div className="min-w-0">
              <p className="glass-text-primary truncate text-sm font-semibold">{song.title}</p>
              <p className="glass-text-secondary truncate text-xs">{song.artist}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="liquid-glass-button flex h-9 w-9 shrink-0 items-center justify-center rounded-full glass-text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleCreate} className="mb-4 flex gap-2">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New playlist name"
            className="liquid-glass-subtle glass-text-primary placeholder:glass-text-muted min-w-0 flex-1 rounded-2xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-white/35"
          />
          <button
            type="submit"
            disabled={!newName.trim()}
            className="accent-button flex shrink-0 items-center gap-1.5 rounded-2xl px-4 py-3 text-sm font-semibold disabled:opacity-40"
          >
            <Plus className="h-4 w-4" />
            <span>Create</span>
          </button>
        </form>

        <div className="eg-scrollable no-scrollbar max-h-[42vh] space-y-2">
          {playlists.length === 0 ? (
            <p className="glass-text-muted py-6 text-center text-sm">
              No playlists yet. Create one above.
            </p>
          ) : (
            playlists.map((pl) => {
              const includes = pl.songIds.includes(song.id);
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => onToggleSongInPlaylist(pl.id, song)}
                  className="liquid-glass-subtle flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left transition-transform active:scale-[0.98]"
                >
                  <div className="min-w-0">
                    <p className="glass-text-primary truncate text-sm font-medium">{pl.name}</p>
                    <p className="glass-text-muted text-xs tabular-nums">
                      {pl.songIds.length} {pl.songIds.length === 1 ? 'song' : 'songs'}
                    </p>
                  </div>
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-colors"
                    style={
                      includes
                        ? {
                            backgroundColor: 'var(--accent-color)',
                            borderColor: 'var(--accent-color)',
                            color: '#061016',
                          }
                        : {
                            borderColor: 'rgba(255,255,255,0.28)',
                            color: 'var(--text-secondary)',
                          }
                    }
                  >
                    {includes ? <Check className="h-4 w-4" strokeWidth={2.5} /> : <Plus className="h-4 w-4" />}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
