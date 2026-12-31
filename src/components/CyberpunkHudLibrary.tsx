import {
  ArrowLeft,
  ArrowDownCircle,
  Disc3,
  Download,
  FolderPlus,
  HardDrive,
  Heart,
  ListMusic,
  Pause,
  Play,
  Plus,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  UserRound,
  X,
  Database,
  Upload,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { ALL_CATALOG_SONGS, formatTime } from '../data/catalog';
import { formatMegabytes } from '../services/localSongs';
import type { Playlist, Song } from '../types';
import { useBackLayer } from '../utils/backStack';
import { useBodyScrollLock } from '../utils/scrollLock';
import { Artwork } from './Artwork';
import { DownloadButton, type DownloadState } from './DownloadButton';

type LibraryChip = 'playlists' | 'songs' | 'albums' | 'artists';
type HudTileId =
  | 'liked'
  | 'downloaded'
  | 'exported'
  | 'cached'
  | 'top50'
  | 'bottom50'
  | 'local'
  | 'taste-mix';

interface CyberpunkHudLibraryProps {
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

const CHIPS: Array<{ id: LibraryChip; label: string }> = [
  { id: 'playlists', label: 'PLAYLISTS' },
  { id: 'songs', label: 'SONGS' },
  { id: 'albums', label: 'ALBUMS' },
  { id: 'artists', label: 'ARTISTS' },
];

export function CyberpunkHudLibrary({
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
}: CyberpunkHudLibraryProps) {
  const [chip, setChip] = useState<LibraryChip>('playlists');
  const [activeTile, setActiveTile] = useState<HudTileId | null>(null);
  const [openPlaylistId, setOpenPlaylistId] = useState<string | null>(null);
  const [selectedGroup, setSelectedGroup] = useState<{ title: string; songs: Song[] } | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [newPlaylistDesc, setNewPlaylistDesc] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useBackLayer(Boolean(activeTile), 'hud-lib-tile', () => setActiveTile(null));
  useBackLayer(Boolean(openPlaylistId), 'hud-lib-playlist', () => setOpenPlaylistId(null));
  useBackLayer(Boolean(selectedGroup), 'hud-lib-group', () => setSelectedGroup(null));
  useBackLayer(showCreateModal, 'hud-lib-create', () => setShowCreateModal(false));
  useBodyScrollLock(showCreateModal);

  const uniqueAllSongs = useMemo(() => {
    const map = new Map<string, Song>();
    for (const s of [...downloadedSongs, ...likedSongs, ...localSongs, ...allKnownSongs, ...ALL_CATALOG_SONGS]) {
      if (!map.has(s.id)) map.set(s.id, s);
    }
    return Array.from(map.values());
  }, [downloadedSongs, likedSongs, localSongs, allKnownSongs]);

  const likedIds = useMemo(() => new Set(likedSongs.map((s) => s.id)), [likedSongs]);

  const exportedSongs = useMemo(
    () => localSongs.filter((s) => !s.isDownloaded),
    [localSongs]
  );

  const cachedSongs = useMemo(() => {
    const combined = [...downloadedSongs, ...allKnownSongs.slice(0, 20)];
    const seen = new Set<string>();
    return combined.filter((s) => {
      if (seen.has(s.id)) return false;
      seen.add(s.id);
      return true;
    });
  }, [downloadedSongs, allKnownSongs]);

  const top50Songs = useMemo(() => uniqueAllSongs.slice(0, 50), [uniqueAllSongs]);
  const bottom50Songs = useMemo(() => [...uniqueAllSongs].reverse().slice(0, 50), [uniqueAllSongs]);
  const tasteMixSongs = useMemo(() => {
    const preferred = [...likedSongs, ...downloadedSongs];
    if (preferred.length >= 6) return preferred.slice(0, 24);
    const seen = new Set(preferred.map((s) => s.id));
    const fill = uniqueAllSongs.filter((s) => !seen.has(s.id));
    return [...preferred, ...fill].slice(0, 24);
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
    id: HudTileId;
    label: string;
    subtitle: string;
    accent: string;
    icon: React.ReactNode;
    songs: Song[];
  }> = [
    {
      id: 'liked',
      label: 'LIKED',
      subtitle: `${likedSongs.length} tracks`,
      accent: '#FF2E63',
      icon: <Heart className="h-5 w-5 fill-current" />,
      songs: likedSongs,
    },
    {
      id: 'downloaded',
      label: 'DOWNLOADED',
      subtitle: `${downloadedSongs.length} offline`,
      accent: '#00E5FF',
      icon: <ArrowDownCircle className="h-5 w-5" />,
      songs: downloadedSongs,
    },
    {
      id: 'exported',
      label: 'EXPORTED',
      subtitle: `${exportedSongs.length} files`,
      accent: '#34D399',
      icon: <Upload className="h-5 w-5" />,
      songs: exportedSongs,
    },
    {
      id: 'cached',
      label: 'CACHED',
      subtitle: `${cachedSongs.length} ready`,
      accent: '#60A5FA',
      icon: <Database className="h-5 w-5" />,
      songs: cachedSongs,
    },
    {
      id: 'top50',
      label: 'MY TOP 50',
      subtitle: `${top50Songs.length} ranked`,
      accent: '#FACC15',
      icon: <TrendingUp className="h-5 w-5" />,
      songs: top50Songs,
    },
    {
      id: 'bottom50',
      label: 'MY BOTTOM 50',
      subtitle: `${bottom50Songs.length} deep cuts`,
      accent: '#A78BFA',
      icon: <TrendingDown className="h-5 w-5" />,
      songs: bottom50Songs,
    },
    {
      id: 'local',
      label: 'LOCAL',
      subtitle: `${localSongs.length} device`,
      accent: '#FB923C',
      icon: <HardDrive className="h-5 w-5" />,
      songs: localSongs,
    },
    {
      id: 'taste-mix',
      label: 'TASTE MIX',
      subtitle: `${tasteMixSongs.length} tailored`,
      accent: '#F472B6',
      icon: <Sparkles className="h-5 w-5" />,
      songs: tasteMixSongs,
    },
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
      <div key={song.id} className="hud-frame">
        <div className="hud-frame-inner flex items-center gap-2.5 p-2">
          <button
            type="button"
            onClick={() => onPlaySong(song, queue)}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
          >
            <div className="hud-hero-cut relative h-11 w-11 shrink-0 overflow-hidden bg-black/50">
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
              <p className="font-mono truncate text-[10.5px] text-[#FF2E63]">
                {song.isLocal && !song.isDownloaded
                  ? formatMegabytes(song.sizeBytes ?? 0)
                  : song.artist}
                {song.duration > 0 && (
                  <span className="text-slate-400"> · {formatTime(song.duration)}</span>
                )}
              </p>
            </div>
          </button>

          <div className="flex shrink-0 items-center gap-0.5">
            {onDownloadSong && !song.isLocal && (
              <DownloadButton
                song={song}
                state={
                  getDownloadState ? getDownloadState(song.id) : { status: 'idle', progress: 0 }
                }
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
                  color: isLiked ? '#FF2E63' : '#94a3b8',
                  fill: isLiked ? '#FF2E63' : 'none',
                }}
              />
            </button>
            {options?.removableFromPlaylist ? (
              <button
                type="button"
                onClick={() => onRemoveSongFromPlaylist(options.removableFromPlaylist!, song.id)}
                aria-label="Remove from playlist"
                className="flex h-8 w-8 items-center justify-center text-slate-400 hover:text-[#FF2E63]"
              >
                <X className="h-4 w-4" />
              </button>
            ) : options?.deletableLocal ? (
              <button
                type="button"
                onClick={() => onDeleteLocalSong(song.id)}
                aria-label={`Remove ${song.title}`}
                className="flex h-8 w-8 items-center justify-center text-slate-400 hover:text-[#FF2E63]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenPlaylistPicker(song)}
                aria-label="Add to playlist"
                className="flex h-8 w-8 items-center justify-center text-[#00E5FF]"
              >
                <Plus className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  // Detail View: Playlist / Smart Tile / Album / Artist
  if (openedPlaylist || openedTile || selectedGroup) {
    const title = openedPlaylist?.name ?? openedTile?.label ?? selectedGroup?.title ?? '';
    const songs = openedPlaylist
      ? openedPlaylist.songIds.map((id) => findSong(id)).filter((s): s is Song => Boolean(s))
      : openedTile?.songs ?? selectedGroup?.songs ?? [];
    const subtitle = openedPlaylist
      ? openedPlaylist.description || `${songs.length} songs`
      : `${songs.length} ${songs.length === 1 ? 'song' : 'songs'}`;

    return (
      <div className="space-y-4 pb-6">
        <header className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={() => {
              setOpenPlaylistId(null);
              setActiveTile(null);
              setSelectedGroup(null);
            }}
            className="hud-chip-frame"
          >
            <span className="hud-chip-inner font-mono flex h-9 items-center gap-1.5 bg-[#07111e] px-3 text-[11px] font-bold uppercase tracking-[0.12em] text-[#00E5FF]">
              <ArrowLeft className="h-4 w-4" />
              <span>Library</span>
            </span>
          </button>

          {openedPlaylist && (
            <button
              type="button"
              onClick={() => {
                onDeletePlaylist(openedPlaylist.id);
                setOpenPlaylistId(null);
              }}
              aria-label="Delete playlist"
              className="hud-frame-pink"
            >
              <span className="hud-chip-inner flex h-9 w-9 items-center justify-center bg-[#190a14] text-[#FF2E63]">
                <Trash2 className="h-4 w-4" />
              </span>
            </button>
          )}
        </header>

        <div className="hud-frame">
          <div className="hud-frame-inner p-4">
            <p className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.22em] text-[#00E5FF]">
              COLLECTION FEED
            </p>
            <h1 className="font-display mt-0.5 text-2xl font-bold uppercase tracking-[0.06em] text-white">
              // {title}
            </h1>
            <p className="font-mono mt-1 text-xs text-slate-400">{subtitle}</p>
            <div className="mt-4 flex gap-2">
              {songs.length > 0 && (
                <button
                  type="button"
                  onClick={() => onPlaySong(songs[0], songs)}
                  className="hud-chip-frame flex-1"
                  style={{ background: '#00E5FF', boxShadow: '0 0 14px rgba(0,229,255,0.4)' }}
                >
                  <span className="hud-chip-inner font-mono flex h-10 w-full items-center justify-center gap-2 bg-[#00E5FF] text-xs font-bold uppercase tracking-[0.14em] text-[#050A12]">
                    <Play className="h-4 w-4 fill-current" />
                    <span>Play All</span>
                  </span>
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
                    className="hud-chip-frame"
                  >
                    <span className="hud-chip-inner font-mono flex h-10 items-center gap-1.5 bg-[#07111e] px-3.5 text-[11px] font-bold uppercase tracking-[0.1em] text-[#00E5FF]">
                      <FolderPlus className="h-4 w-4" />
                      <span>Import</span>
                    </span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {songs.length === 0 ? (
          <div className="hud-frame">
            <div className="hud-frame-inner px-6 py-10 text-center">
              <p className="font-display text-sm font-bold uppercase tracking-[0.08em] text-white">
                No tracks here yet
              </p>
              <p className="font-mono mt-1 text-[11px] text-slate-400">
                {openedTile?.id === 'downloaded'
                  ? 'Tap the download icon on any song to play offline.'
                  : openedTile?.id === 'local'
                    ? 'Import audio files from your device.'
                    : 'Like or add songs to populate this list.'}
              </p>
            </div>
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
      <header className="pt-2">
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.24em] text-[#00E5FF]">
          PERSONAL ARCHIVE
        </p>
        <h1 className="font-display mt-0.5 text-[26px] font-bold uppercase tracking-[0.08em] text-white">
          // LIBRARY
        </h1>
      </header>

      {/* Filter Chips: PLAYLISTS / SONGS / ALBUMS / ARTISTS */}
      <div className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4">
        {CHIPS.map((c) => {
          const active = chip === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setChip(c.id)}
              className="hud-chip-frame shrink-0 transition-transform active:scale-95"
              style={
                active ? { background: '#00E5FF', boxShadow: '0 0 14px rgba(0,229,255,0.45)' } : undefined
              }
            >
              <span
                className="hud-chip-inner font-mono flex h-8 items-center px-3.5 text-[10.5px] font-bold uppercase tracking-[0.14em]"
                style={
                  active
                    ? { backgroundColor: '#00E5FF', color: '#050A12' }
                    : { backgroundColor: '#07111e', color: '#00E5FF' }
                }
              >
                {c.label}
              </span>
            </button>
          );
        })}
      </div>

      {chip === 'playlists' && (
        <div className="space-y-5">
          {/* 2-column cut-corner smart tiles */}
          <div className="grid grid-cols-2 gap-3">
            {tiles.map((tile) => (
              <button
                key={tile.id}
                type="button"
                onClick={() => setActiveTile(tile.id)}
                className="hud-frame block text-left transition-transform active:scale-[0.97]"
              >
                <div className="hud-frame-inner flex h-24 flex-col justify-between p-3.5">
                  <div className="flex items-center justify-between">
                    <span
                      className="flex h-8 w-8 items-center justify-center border bg-black/40"
                      style={{
                        borderColor: `${tile.accent}66`,
                        color: tile.accent,
                        boxShadow: `0 0 12px ${tile.accent}33`,
                      }}
                    >
                      {tile.icon}
                    </span>
                    <span className="font-mono text-[10px] tabular-nums text-slate-400">
                      {tile.songs.length}
                    </span>
                  </div>
                  <div>
                    <p className="font-display text-xs font-bold uppercase tracking-[0.1em] text-white">
                      {tile.label}
                    </p>
                    <p className="font-mono text-[10px] text-slate-400">{tile.subtitle}</p>
                  </div>
                </div>
              </button>
            ))}
          </div>

          {/* User Playlists */}
          {playlists.length > 0 && (
            <section className="space-y-2.5">
              <div>
                <p className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.22em] text-[#00E5FF]">
                  CUSTOM MIXES
                </p>
                <h2 className="font-display text-lg font-bold uppercase tracking-[0.08em] text-white">
                  // YOUR PLAYLISTS
                </h2>
              </div>
              <div className="space-y-2.5">
                {playlists.map((pl) => {
                  const firstSong = pl.songIds.map((id) => findSong(id)).find(Boolean);
                  return (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => setOpenPlaylistId(pl.id)}
                      className="hud-frame block w-full text-left transition-transform active:scale-[0.98]"
                    >
                      <div className="hud-frame-inner flex items-center gap-3 p-2.5">
                        {firstSong ? (
                          <Artwork
                            src={firstSong.thumbnail}
                            fallbackSrc={firstSong.fallbackCover}
                            alt={pl.name}
                            className="hud-hero-cut h-12 w-12 shrink-0"
                          />
                        ) : (
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center border border-[#00E5FF]/40 bg-[#07111e] text-[#00E5FF]">
                            <ListMusic className="h-5 w-5" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="font-display truncate text-sm font-bold text-white">
                            {pl.name}
                          </p>
                          <p className="font-mono truncate text-[10.5px] text-[#FF2E63]">
                            {pl.songIds.length} {pl.songIds.length === 1 ? 'song' : 'songs'}
                          </p>
                        </div>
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
                className="hud-frame block text-left transition-transform active:scale-[0.97]"
              >
                <div className="hud-frame-inner p-2.5">
                  <div className="hud-hero-cut relative aspect-square w-full overflow-hidden bg-[#07111e]">
                    {first ? (
                      <Artwork
                        src={first.thumbnail}
                        fallbackSrc={first.fallbackCover}
                        alt={album.name}
                        className="h-full w-full"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[#00E5FF]">
                        <Disc3 className="h-8 w-8" />
                      </div>
                    )}
                  </div>
                  <p className="font-display mt-2 truncate text-xs font-bold text-white">
                    {album.name}
                  </p>
                  <p className="font-mono truncate text-[10px] text-[#FF2E63]">
                    {album.songs.length} tracks
                  </p>
                </div>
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
              className="hud-frame block w-full text-left transition-transform active:scale-[0.98]"
            >
              <div className="hud-frame-inner flex items-center gap-3 p-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center border border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF]">
                  <UserRound className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-display truncate text-sm font-bold text-white">
                    {artist.name}
                  </p>
                  <p className="font-mono text-[10.5px] text-[#FF2E63]">
                    {artist.songs.length} {artist.songs.length === 1 ? 'track' : 'tracks'}
                  </p>
                </div>
                <Download className="h-4 w-4 text-[#00E5FF]/50" />
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Big white floating + button bottom-right */}
      <button
        type="button"
        onClick={() => setShowCreateModal(true)}
        aria-label="Create playlist"
        className="fixed right-[max(20px,calc(50%-195px))] z-30 flex h-14 w-14 items-center justify-center rounded-full bg-white text-[#050A12] shadow-[0_0_24px_rgba(255,255,255,0.45)] transition-transform active:scale-90"
        style={{
          bottom: currentSong
            ? 'calc(168px + env(safe-area-inset-bottom))'
            : 'calc(96px + env(safe-area-inset-bottom))',
        }}
      >
        <Plus className="h-7 w-7 stroke-[2.6]" />
      </button>

      {/* Create Playlist Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Create playlist"
        >
          <form onSubmit={handleCreatePlaylist} className="hud-frame w-full max-w-[360px]">
            <div className="hud-frame-inner space-y-3 p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.22em] text-[#00E5FF]">
                    NEW ARCHIVE
                  </p>
                  <h2 className="font-display text-lg font-bold uppercase tracking-[0.08em] text-white">
                    // CREATE PLAYLIST
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  aria-label="Close"
                  className="text-slate-400 hover:text-white"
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
                className="font-mono w-full border border-[#00E5FF]/40 bg-[#050c17] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#00E5FF] focus:outline-none"
              />
              <input
                type="text"
                value={newPlaylistDesc}
                onChange={(e) => setNewPlaylistDesc(e.target.value)}
                placeholder="Short note (optional)"
                className="font-mono w-full border border-[#00E5FF]/25 bg-[#050c17] px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#00E5FF] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!newPlaylistName.trim()}
                className="hud-chip-frame w-full disabled:opacity-40"
                style={{ background: '#00E5FF' }}
              >
                <span className="hud-chip-inner font-mono flex h-10 w-full items-center justify-center bg-[#00E5FF] text-xs font-bold uppercase tracking-[0.14em] text-[#050A12]">
                  Save Playlist
                </span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
