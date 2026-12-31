import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FolderPlus,
  HardDrive,
  Heart,
  ListMusic,
  Loader2,
  Pause,
  Play,
  Plus,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { ALL_CATALOG_SONGS, formatTime } from '../data/catalog';
import {
  downloadLocalSongToPhone,
  formatMegabytes,
  shareLocalSongFile,
} from '../services/localSongs';
import type { Playlist, Song } from '../types';
import { useBackLayer } from '../utils/backStack';
import { Artwork } from './Artwork';
import { DownloadButton, type DownloadState } from './DownloadButton';
import { CyberpunkHudLibrary } from './CyberpunkHudLibrary';
import { AmoledPureLibrary } from './AmoledPureLibrary';

interface LibraryScreenProps {
  likedSongs: Song[];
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
  downloadedSongs?: Song[];
  isHudTheme?: boolean;
  isAmoledTheme?: boolean;
}

export function LibraryScreen({
  likedSongs,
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
  downloadedSongs = [],
  isHudTheme = false,
  isAmoledTheme = false,
}: LibraryScreenProps) {
  const [segment, setSegment] = useState<'liked' | 'playlists'>('liked');
  const [openPlaylistId, setOpenPlaylistId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [newPlaylistDesc, setNewPlaylistDesc] = useState('');
  const [importing, setImporting] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    text: string;
    tone: 'success' | 'info' | 'error';
    shareSong?: Song;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useBackLayer(Boolean(openPlaylistId), 'lib-playlist', () => setOpenPlaylistId(null));
  useBackLayer(showCreateForm, 'lib-create', () => setShowCreateForm(false));

  const totalLocalBytes = localSongs.reduce((acc, s) => acc + (s.sizeBytes ?? 0), 0);

  const showToast = (
    text: string,
    tone: 'success' | 'info' | 'error' = 'success',
    shareSong?: Song
  ) => {
    setToast({ text, tone, shareSong });
    if (!shareSong) {
      window.setTimeout(() => {
        setToast((prev) => (prev?.text === text ? null : prev));
      }, 3200);
    }
  };

  const handleImportFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setImporting(true);
    try {
      const count = await onImportLocalSongs(files);
      if (count > 0) {
        showToast(
          count === 1
            ? '1 gaana Mere Gaane me add ho gaya'
            : `${count} gaane Mere Gaane me add ho gaye`,
          'success'
        );
      } else {
        showToast('Koi MP3/audio file nahi mili', 'error');
      }
    } catch {
      showToast('Gaana add karne me dikkat aayi', 'error');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const handleDownloadSong = async (song: Song) => {
    if (!song.isLocal) return;
    setDownloadingId(song.id);
    const result = await downloadLocalSongToPhone(song);
    setDownloadingId(null);

    if (result === 'downloaded') {
      showToast('Gaana phone me save ho gaya', 'success');
    } else if (result === 'shared') {
      showToast('Gaana share option se bhej diya gaya', 'info');
    } else if (result === 'blocked') {
      showToast('Browser ne download roka — Share se save karein', 'info', song);
    } else {
      showToast('Ye file device storage me nahi mili', 'error');
    }
  };

  const handleShareSong = async (song: Song) => {
    const shared = await shareLocalSongFile(song);
    if (shared) {
      setToast(null);
      showToast('File Share khul gaya', 'success');
    } else {
      showToast('Is device par direct Share available nahi hai', 'error');
    }
  };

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

  if (isAmoledTheme) {
    return (
      <AmoledPureLibrary
        likedSongs={likedSongs}
        downloadedSongs={downloadedSongs}
        playlists={playlists}
        localSongs={localSongs}
        allKnownSongs={allKnownSongs}
        currentSong={currentSong}
        isPlaying={isPlaying}
        onPlaySong={onPlaySong}
        onToggleLike={onToggleLike}
        onCreatePlaylist={onCreatePlaylist}
        onDeletePlaylist={onDeletePlaylist}
        onRemoveSongFromPlaylist={onRemoveSongFromPlaylist}
        onOpenPlaylistPicker={onOpenPlaylistPicker}
        onImportLocalSongs={onImportLocalSongs}
        onDeleteLocalSong={onDeleteLocalSong}
        getDownloadState={getDownloadState}
        onDownloadSong={onDownloadSong}
      />
    );
  }

  if (isHudTheme) {
    return (
      <CyberpunkHudLibrary
        likedSongs={likedSongs}
        downloadedSongs={downloadedSongs}
        playlists={playlists}
        localSongs={localSongs}
        allKnownSongs={allKnownSongs}
        currentSong={currentSong}
        isPlaying={isPlaying}
        onPlaySong={onPlaySong}
        onToggleLike={onToggleLike}
        onCreatePlaylist={onCreatePlaylist}
        onDeletePlaylist={onDeletePlaylist}
        onRemoveSongFromPlaylist={onRemoveSongFromPlaylist}
        onOpenPlaylistPicker={onOpenPlaylistPicker}
        onImportLocalSongs={onImportLocalSongs}
        onDeleteLocalSong={onDeleteLocalSong}
        getDownloadState={getDownloadState}
        onDownloadSong={onDownloadSong}
      />
    );
  }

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
                        {song.isLocal ? 'Offline MP3' : song.artist}{' '}
                        <span aria-hidden="true">·</span>{' '}
                        <span className="tabular-nums">{formatTime(song.duration)}</span>
                      </p>
                    </div>
                  </button>
                  {song.isLocal && !song.isDownloaded ? (
                    <button
                      type="button"
                      onClick={() => handleDownloadSong(song)}
                      aria-label={`Download ${song.title}`}
                      className="glass-text-secondary flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:text-white"
                    >
                      {downloadingId === song.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Download className="h-4 w-4" />
                      )}
                    </button>
                  ) : onDownloadSong ? (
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
                  ) : null}
                  <button
                    type="button"
                    onClick={() => onRemoveSongFromPlaylist(openedPlaylist.id, song.id)}
                    aria-label="Remove from playlist"
                    className="glass-text-muted flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:text-rose-400"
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
            {localSongs.length} offline <span aria-hidden="true">·</span> {likedSongs.length} liked{' '}
            <span aria-hidden="true">·</span> {playlists.length} playlists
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

      {/* Download / import feedback toast */}
      {toast && (
        <div
          role="status"
          className="liquid-glass-strong flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-xs font-medium"
          style={{
            borderColor:
              toast.tone === 'success'
                ? 'rgba(52, 211, 153, 0.5)'
                : toast.tone === 'error'
                  ? 'rgba(244, 63, 94, 0.5)'
                  : 'rgba(var(--accent-rgb), 0.5)',
            color:
              toast.tone === 'success'
                ? '#6ee7b7'
                : toast.tone === 'error'
                  ? '#fda4af'
                  : 'var(--text-primary)',
          }}
        >
          <div className="flex min-w-0 items-center gap-2">
            {toast.tone === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0" />}
            <span className="truncate">{toast.text}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {toast.shareSong && (
              <button
                type="button"
                onClick={() => handleShareSong(toast.shareSong!)}
                className="accent-button flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold"
              >
                <Share2 className="h-3 w-3" />
                <span>Share</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss message"
              className="glass-text-muted p-1"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* DEDICATED OFFLINE SECTION: Mere Gaane (Offline) */}
      <section aria-label="Mere Gaane (Offline)" className="liquid-glass space-y-3.5 rounded-[30px] p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
              style={{
                background: 'rgba(var(--accent-rgb), 0.18)',
                color: 'var(--accent-color)',
              }}
            >
              <HardDrive className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display glass-text-primary text-[16px] font-bold leading-tight">
                Mere Gaane (Offline)
              </h2>
              <p className="glass-text-muted mt-0.5 text-xs tabular-nums">
                {localSongs.length} {localSongs.length === 1 ? 'song' : 'songs'}{' '}
                <span aria-hidden="true">·</span> {formatMegabytes(totalLocalBytes)}
              </p>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="audio/mpeg,audio/mp3,audio/*,.mp3"
            multiple
            onChange={handleImportFiles}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
            className="accent-button flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold disabled:opacity-50"
          >
            {importing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FolderPlus className="h-3.5 w-3.5" />
            )}
            <span>Phone Se Gaana Laao</span>
          </button>
        </div>

        {localSongs.length === 0 ? (
          <div className="liquid-glass-subtle rounded-[22px] px-4 py-6 text-center">
            <p className="glass-text-secondary text-xs leading-relaxed">
              Apne phone se MP3 gaane laao aur bina internet ke suno. Gaane app me save rahenge.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {localSongs.map((song) => {
              const isActive = currentSong?.id === song.id;
              return (
                <div
                  key={song.id}
                  className="liquid-glass-subtle flex items-center gap-2.5 rounded-[22px] p-2 pr-2"
                >
                  <button
                    type="button"
                    onClick={() => onPlaySong(song, localSongs)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-[14px]">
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
                        className="truncate text-[13.5px] font-semibold leading-snug"
                        style={{ color: isActive ? 'var(--accent-color)' : 'var(--text-primary)' }}
                      >
                        {song.title}
                      </p>
                      <p className="glass-text-muted mt-0.5 truncate text-[11px] tabular-nums">
                        {formatMegabytes(song.sizeBytes ?? 0)}
                        {song.duration > 0 ? ` · ${formatTime(song.duration)}` : ''}
                      </p>
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => handleDownloadSong(song)}
                      disabled={downloadingId === song.id}
                      aria-label={`Download ${song.title} to phone`}
                      title="Download MP3"
                      className="flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-white/10"
                      style={{ color: 'var(--accent-color)' }}
                    >
                      {downloadingId === song.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Download className="h-4 w-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenPlaylistPicker(song)}
                      aria-label={`Add ${song.title} to playlist`}
                      title="Add to playlist"
                      className="glass-text-secondary flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteLocalSong(song.id)}
                      aria-label={`Remove ${song.title}`}
                      title="Remove song"
                      className="glass-text-muted flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Glass segmented control for Liked Songs / Playlists */}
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
                      {song.isLocal && !song.isDownloaded ? (
                        <button
                          type="button"
                          onClick={() => handleDownloadSong(song)}
                          aria-label={`Download ${song.title}`}
                          className="flex h-9 w-9 items-center justify-center rounded-full"
                          style={{ color: 'var(--accent-color)' }}
                        >
                          <Download className="h-[17px] w-[17px]" />
                        </button>
                      ) : onDownloadSong ? (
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
                      ) : null}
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
