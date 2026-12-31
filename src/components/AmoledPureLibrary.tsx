import {
  ArrowDownCircle,
  ArrowLeft,
  Database,
  Disc3,
  FolderPlus,
  HardDrive,
  Heart,
  ListMusic,
  Pause,
  Play,
  Podcast,
  Plus,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Upload,
  UserRound,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { ALL_CATALOG_SONGS, formatTime } from '../data/catalog';
import { formatMegabytes } from '../services/localSongs';
import type { Playlist, Song } from '../types';
import { useBackLayer } from '../utils/backStack';
import { useBodyScrollLock } from '../utils/scrollLock';
import { Artwork } from './Artwork';
import { DownloadButton, type DownloadState } from './DownloadButton';

type LibChip = 'playlists' | 'songs' | 'albums' | 'artists' | 'podcasts';
type LibTileId =
  | 'liked'
  | 'downloaded'
  | 'exported'
  | 'cached'
  | 'top50'
  | 'bottom50'
  | 'local'
  | 'taste-mix';

const CHIPS: Array<{ id: LibChip; label: string }> = [
  { id: 'playlists', label: 'Playlists' },
  { id: 'songs', label: 'Songs' },
  { id: 'albums', label: 'Albums' },
  { id: 'artists', label: 'Artists' },
  { id: 'podcasts', label: 'Podcasts' },
];

interface AmoledPureLibraryProps {
  likedSongs: Song[];
  downloadedSongs: Song[];
  playlists: Playlist[];
  localSongs: Song[];
  allKnownSongs: Song[];
  currentSong: Song | null;
  isPlaying: boolean;
  onPlaySong: (song: Song, queue: Song[]) => void;
  onToggleLike: (song: Song) => void;
  onCreatePlaylist: (name: string, description?: string) => void;
  onDeletePlaylist: (playlistId: string) => void;
  onRemoveSongFromPlaylist: (playlistId: string, songId: string) => void;
  onOpenPlaylistPicker: (song: Song) => void;
  onImportLocalSongs: (files: FileList) => Promise<number>;
  onDeleteLocalSong: (songId: string) => Promise<void>;
  getDownloadState?: (songId: string) => DownloadState;
  onDownloadSong?: (song: Song) => void;
}

export function AmoledPureLibrary({
  likedSongs,
  downloadedSongs,
  playlists,
  localSongs,
  allKnownSongs,
  currentSong,
  isPlaying,
  onPlaySong,
  onToggleLike,
  onCreatePlaylist,
  onDeletePlaylist,
  onRemoveSongFromPlaylist,
  onOpenPlaylistPicker,
  onImportLocalSongs,
  onDeleteLocalSong,
  getDownloadState,
  onDownloadSong,
}: AmoledPureLibraryProps) {
  const [chip, setChip] = useState<LibChip>('playlists');
  const [activeTile, setActiveTile] = useState<LibTileId | null>(null);
  const [openPlaylistId, setOpenPlaylistId] = useState<string | null>(null);
  const [selectedGroup, setSelectedGroup] = useState<{ title: string; songs: Song[] } | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [newPlaylistDesc, setNewPlaylistDesc] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useBackLayer(Boolean(activeTile), 'amoled-lib-tile', () => setActiveTile(null));
  useBackLayer(Boolean(openPlaylistId), 'amoled-lib-playlist', () => setOpenPlaylistId(null));
  useBackLayer(Boolean(selectedGroup), 'amoled-lib-group', () => setSelectedGroup(null));
  useBackLayer(showCreateModal, 'amoled-lib-create', () => setShowCreateModal(false));
  useBodyScrollLock(showCreateModal);

  const uniqueAllSongs = useMemo(() => {
    const map = new Map<string, Song>();
    for (const s of [...downloadedSongs, ...likedSongs, ...localSongs, ...allKnownSongs, ...ALL_CATALOG_SONGS]) {
      if (!map.has(s.id)) map.set(s.id, s);
    }
    return Array.from(map.values());
  }, [downloadedSongs, likedSongs, localSongs, allKnownSongs]);

  const likedIds = useMemo(() => new Set(likedSongs.map((s) => s.id)), [likedSongs]);
  const exportedSongs = useMemo(() => localSongs.filter((s) => !s.isDownloaded), [localSongs]);
  const cachedSongs = useMemo(() => {
    const seen = new Set<string>();
    return [...downloadedSongs, ...allKnownSongs.slice(0, 20)].filter((s) => {
      if (seen.has(s.id)) return false;
      seen.add(s.id);
      return true;
    });
  }, [downloadedSongs, allKnownSongs]);
  const top50Songs = useMemo(() => uniqueAllSongs.slice(0, 50), [uniqueAllSongs]);
  const bottom50Songs = useMemo(() => [...uniqueAllSongs].reverse().slice(0, 50), [uniqueAllSongs]);
  const tasteMixSongs = useMemo(() => {
    const base = [...likedSongs, ...downloadedSongs];
    if (base.length >= 6) return base.slice(0, 24);
    const seen = new Set(base.map((s) => s.id));
    return [...base, ...uniqueAllSongs.filter((s) => !seen.has(s.id))].slice(0, 24);
  }, [likedSongs, downloadedSongs, uniqueAllSongs]);

  const albums = useMemo(() => {
    const map = new Map<string, Song[]>();
    for (const s of uniqueAllSongs) {
      const key = s.album?.trim() || 'Singles';
      const arr = map.get(key) ?? [];
      arr.push(s);
      map.set(key, arr);
    }
    return Array.from(map.entries()).map(([name, songs]) => ({ name, songs }));
  }, [uniqueAllSongs]);

  const artists = useMemo(() => {
    const map = new Map<string, Song[]>();
    for (const s of uniqueAllSongs) {
      const key = s.artist?.trim() || 'Unknown Artist';
      const arr = map.get(key) ?? [];
      arr.push(s);
      map.set(key, arr);
    }
    return Array.from(map.entries()).map(([name, songs]) => ({ name, songs }));
  }, [uniqueAllSongs]);

  const tiles: Array<{
    id: LibTileId;
    label: string;
    subtitle: string;
    icon: React.ReactNode;
    songs: Song[];
  }> = [
    { id: 'liked', label: 'Liked', subtitle: `${likedSongs.length} songs`, icon: <Heart className="h-5 w-5 fill-current text-[#1DB954]" />, songs: likedSongs },
    { id: 'downloaded', label: 'Downloaded', subtitle: `${downloadedSongs.length} offline`, icon: <ArrowDownCircle className="h-5 w-5 text-[#1DB954]" />, songs: downloadedSongs },
    { id: 'exported', label: 'Exported', subtitle: `${exportedSongs.length} files`, icon: <Upload className="h-5 w-5 text-white" />, songs: exportedSongs },
    { id: 'cached', label: 'Cached', subtitle: `${cachedSongs.length} ready`, icon: <Database className="h-5 w-5 text-white" />, songs: cachedSongs },
    { id: 'top50', label: 'My top 50', subtitle: `${top50Songs.length} tracks`, icon: <TrendingUp className="h-5 w-5 text-white" />, songs: top50Songs },
    { id: 'bottom50', label: 'My bottom 50', subtitle: `${bottom50Songs.length} cuts`, icon: <TrendingDown className="h-5 w-5 text-white" />, songs: bottom50Songs },
    { id: 'local', label: 'Local', subtitle: `${localSongs.length} device`, icon: <HardDrive className="h-5 w-5 text-white" />, songs: localSongs },
    { id: 'taste-mix', label: 'Taste Mix', subtitle: `${tasteMixSongs.length} tailored`, icon: <Sparkles className="h-5 w-5 text-[#1DB954]" />, songs: tasteMixSongs },
  ];

  const openedPlaylist = playlists.find((p) => p.id === openPlaylistId) ?? null;
  const openedTile = tiles.find((t) => t.id === activeTile) ?? null;
  const findSong = (id: string) => uniqueAllSongs.find((s) => s.id === id);

  const handleCreatePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPlaylistName.trim();
    if (!trimmed) return;
    onCreatePlaylist(trimmed, newPlaylistDesc.trim());
    setNewPlaylistName('');
    setNewPlaylistDesc('');
    setShowCreateModal(false);
    setChip('playlists');
  };

  const renderSongRow = (
    song: Song,
    queue: Song[],
    options?: { removableFromPlaylist?: string; deletableLocal?: boolean }
  ) => {
    const isActive = currentSong?.id === song.id;
    const isLiked = likedIds.has(song.id);
    return (
      <div key={song.id} className="flex items-center gap-3 rounded-[20px] bg-[#1A1A1A] p-2.5">
        <button
          type="button"
          onClick={() => onPlaySong(song, queue)}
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
            <p className="truncate text-sm font-semibold" style={{ color: isActive ? '#1DB954' : '#FFFFFF' }}>
              {song.title}
            </p>
            <p className="truncate text-xs text-[#888888]">
              {song.isLocal && !song.isDownloaded ? formatMegabytes(song.sizeBytes ?? 0) : song.artist}
              {song.duration > 0 ? ` · ${formatTime(song.duration)}` : ''}
            </p>
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-0.5">
          {onDownloadSong && !song.isLocal && (
            <DownloadButton
              song={song}
              state={getDownloadState ? getDownloadState(song.id) : { status: 'idle', progress: 0 }}
              onDownload={onDownloadSong}
              size="sm"
            />
          )}
          <button
            type="button"
            onClick={() => onToggleLike(song)}
            aria-label={isLiked ? 'Unlike' : 'Like'}
            className="flex h-8 w-8 items-center justify-center"
          >
            <Heart
              className="h-4 w-4"
              style={{
                color: isLiked ? '#1DB954' : '#A3A3A3',
                fill: isLiked ? '#1DB954' : 'none',
              }}
            />
          </button>
          {options?.removableFromPlaylist ? (
            <button
              type="button"
              onClick={() => onRemoveSongFromPlaylist(options.removableFromPlaylist!, song.id)}
              aria-label="Remove from playlist"
              className="flex h-8 w-8 items-center justify-center text-[#A3A3A3]"
            >
              <X className="h-4 w-4" />
            </button>
          ) : options?.deletableLocal ? (
            <button
              type="button"
              onClick={() => onDeleteLocalSong(song.id)}
              aria-label={`Remove ${song.title}`}
              className="flex h-8 w-8 items-center justify-center text-[#A3A3A3]"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenPlaylistPicker(song)}
              aria-label="Add to playlist"
              className="flex h-8 w-8 items-center justify-center text-[#A3A3A3]"
            >
              <Plus className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    );
  };

  if (openedPlaylist || openedTile || selectedGroup) {
    const title = openedPlaylist?.name ?? openedTile?.label ?? selectedGroup?.title ?? '';
    const songs = openedPlaylist
      ? openedPlaylist.songIds.map((id) => findSong(id)).filter((s): s is Song => Boolean(s))
      : openedTile?.songs ?? selectedGroup?.songs ?? [];

    return (
      <div className="space-y-4 pb-8">
        <header className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={() => {
              setOpenPlaylistId(null);
              setActiveTile(null);
              setSelectedGroup(null);
            }}
            className="flex h-10 items-center gap-1.5 rounded-full bg-[#1A1A1A] px-3.5 text-xs font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Library</span>
          </button>
          {openedPlaylist && (
            <button
              type="button"
              onClick={() => {
                onDeletePlaylist(openedPlaylist.id);
                setOpenPlaylistId(null);
              }}
              aria-label="Delete playlist"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1A1A1A] text-rose-400"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </header>

        <div className="rounded-[20px] bg-[#1A1A1A] p-4">
          <h1 className="text-2xl font-bold text-white">{title}</h1>
          <p className="mt-1 text-xs text-[#888888]">
            {songs.length} {songs.length === 1 ? 'song' : 'songs'}
          </p>
          <div className="mt-4 flex gap-2">
            {songs.length > 0 && (
              <button
                type="button"
                onClick={() => onPlaySong(songs[0], songs)}
                className="flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-white text-sm font-semibold text-black"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Play All</span>
              </button>
            )}
            {openedTile?.id === 'local' && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/mpeg,audio/mp3,audio/*,.mp3"
                  multiple
                  onChange={async (e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      await onImportLocalSongs(e.target.files);
                    }
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex h-10 items-center gap-1.5 rounded-full bg-[#1DB954] px-4 text-xs font-semibold text-black"
                >
                  <FolderPlus className="h-4 w-4" />
                  <span>Import</span>
                </button>
              </>
            )}
          </div>
        </div>

        {songs.length === 0 ? (
          <div className="rounded-[20px] bg-[#1A1A1A] px-6 py-10 text-center">
            <p className="text-sm font-semibold text-white">No tracks here yet</p>
            <p className="mt-1 text-xs text-[#888888]">
              Save or download songs to fill this collection.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {songs.map((song) =>
              renderSongRow(song, songs, {
                removableFromPlaylist: openedPlaylist?.id,
                deletableLocal: openedTile?.id === 'local' && song.isLocal && !song.isDownloaded,
              })
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative space-y-5 pb-20">
      <header className="flex items-center justify-between pt-2">
        <h1 className="text-[26px] font-bold tracking-tight text-white">Library</h1>
        <span className="rounded-full bg-[#1DB954] px-3.5 py-1.5 text-[11px] font-bold text-black">
          In App Library
        </span>
      </header>

      {/* Chips: Playlists, Songs, Albums, Artists, Podcasts */}
      <div className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4">
        {CHIPS.map((c) => {
          const active = chip === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setChip(c.id)}
              className="h-9 shrink-0 rounded-full px-4 text-xs font-semibold transition-all active:scale-95"
              style={{
                backgroundColor: active ? '#1DB954' : '#1A1A1A',
                color: active ? '#000000' : '#FFFFFF',
              }}
            >
              {c.label}
            </button>
          );
        })}
      </div>

      {chip === 'playlists' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3">
            {tiles.map((tile) => (
              <button
                key={tile.id}
                type="button"
                onClick={() => setActiveTile(tile.id)}
                className="flex h-[102px] flex-col justify-between rounded-[20px] bg-[#1A1A1A] p-4 text-left transition-transform active:scale-[0.97]"
              >
                <div className="flex items-center justify-between">
                  {tile.icon}
                  <span className="text-xs tabular-nums text-[#888888]">{tile.songs.length}</span>
                </div>
                <div>
                  <p className="text-sm font-bold text-white">{tile.label}</p>
                  <p className="text-[11px] text-[#888888]">{tile.subtitle}</p>
                </div>
              </button>
            ))}
          </div>

          {playlists.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="text-lg font-bold text-white">Your Playlists</h2>
              <div className="space-y-2.5">
                {playlists.map((pl) => {
                  const first = pl.songIds.map((id) => findSong(id)).find(Boolean);
                  return (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => setOpenPlaylistId(pl.id)}
                      className="flex w-full items-center gap-3 rounded-[20px] bg-[#1A1A1A] p-3 text-left transition-transform active:scale-[0.98]"
                    >
                      {first ? (
                        <Artwork
                          src={first.thumbnail}
                          fallbackSrc={first.fallbackCover}
                          alt={pl.name}
                          className="h-12 w-12 shrink-0 rounded-[14px]"
                        />
                      ) : (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-black/40 text-[#888888]">
                          <ListMusic className="h-5 w-5" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-white">{pl.name}</p>
                        <p className="truncate text-xs text-[#888888]">
                          {pl.songIds.length} {pl.songIds.length === 1 ? 'song' : 'songs'}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {chip === 'songs' && (
        <div className="space-y-2.5">
          {uniqueAllSongs.slice(0, 60).map((song) => renderSongRow(song, uniqueAllSongs))}
        </div>
      )}

      {chip === 'albums' && (
        <div className="grid grid-cols-2 gap-3">
          {albums.map((album) => {
            const first = album.songs[0];
            return (
              <button
                key={album.name}
                type="button"
                onClick={() => setSelectedGroup({ title: album.name, songs: album.songs })}
                className="rounded-[20px] bg-[#1A1A1A] p-3 text-left transition-transform active:scale-[0.97]"
              >
                <div className="aspect-square w-full overflow-hidden rounded-[14px] bg-black/40">
                  {first ? (
                    <Artwork
                      src={first.thumbnail}
                      fallbackSrc={first.fallbackCover}
                      alt={album.name}
                      className="h-full w-full"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[#888888]">
                      <Disc3 className="h-8 w-8" />
                    </div>
                  )}
                </div>
                <p className="mt-2 truncate text-xs font-bold text-white">{album.name}</p>
                <p className="truncate text-[11px] text-[#888888]">{album.songs.length} tracks</p>
              </button>
            );
          })}
        </div>
      )}

      {chip === 'artists' && (
        <div className="space-y-2.5">
          {artists.map((artist) => (
            <button
              key={artist.name}
              type="button"
              onClick={() => setSelectedGroup({ title: artist.name, songs: artist.songs })}
              className="flex w-full items-center gap-3 rounded-[20px] bg-[#1A1A1A] p-3 text-left transition-transform active:scale-[0.98]"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/40 text-white">
                <UserRound className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-white">{artist.name}</p>
                <p className="text-xs text-[#888888]">
                  {artist.songs.length} {artist.songs.length === 1 ? 'track' : 'tracks'}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}

      {chip === 'podcasts' && (
        <div className="rounded-[20px] bg-[#1A1A1A] px-6 py-10 text-center">
          <Podcast className="mx-auto mb-3 h-8 w-8 text-[#1DB954]" />
          <p className="text-sm font-semibold text-white">No saved podcasts yet</p>
          <p className="mt-1 text-xs text-[#888888]">
            Use Search to discover and play podcast episodes.
          </p>
        </div>
      )}

      {/* White + button bottom-right */}
      <button
        type="button"
        onClick={() => setShowCreateModal(true)}
        aria-label="Create playlist"
        className="fixed right-[max(20px,calc(50%-195px))] z-30 flex h-14 w-14 items-center justify-center rounded-full bg-white text-black transition-transform active:scale-90"
        style={{
          bottom: currentSong
            ? 'calc(168px + env(safe-area-inset-bottom))'
            : 'calc(96px + env(safe-area-inset-bottom))',
        }}
      >
        <Plus className="h-7 w-7 stroke-[2.5]" />
      </button>

      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Create playlist"
        >
          <form
            onSubmit={handleCreatePlaylist}
            className="w-full max-w-[360px] space-y-3 rounded-[20px] bg-[#1A1A1A] p-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">New Playlist</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                aria-label="Close"
                className="text-[#888888] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <input
              type="text"
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              placeholder="Playlist title"
              autoFocus
              className="w-full rounded-[14px] bg-black px-3.5 py-3 text-sm text-white placeholder:text-[#666666] focus:outline-none"
            />
            <input
              type="text"
              value={newPlaylistDesc}
              onChange={(e) => setNewPlaylistDesc(e.target.value)}
              placeholder="Short note (optional)"
              className="w-full rounded-[14px] bg-black px-3.5 py-2.5 text-xs text-white placeholder:text-[#666666] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!newPlaylistName.trim()}
              className="h-11 w-full rounded-full bg-white text-sm font-bold text-black disabled:opacity-40"
            >
              Save Playlist
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
