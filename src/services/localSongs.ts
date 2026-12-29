import { APP_ICON_URL } from '../config';
import type { Song } from '../types';

const DB_NAME = 'echoglass_local_songs_db';
const DB_VERSION = 1;
const STORE_NAME = 'songs';

interface LocalSongRecord {
  id: string;
  title: string;
  artist: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  duration: number;
  addedAt: number;
  blob: Blob;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not supported on this device'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open local songs DB'));
  });
}

function cleanTitleFromFileName(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^/.]+$/, '');
  const cleaned = withoutExt.replace(/[_]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  return cleaned || 'Offline Song';
}

function makeSafeMp3FileName(title: string, originalName?: string): string {
  const base = (title || originalName || 'EchoGlass Song')
    .replace(/\.[^/.]+$/, '')
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return `${base || 'EchoGlass Song'}.mp3`;
}

function readAudioDuration(file: Blob): Promise<number> {
  return new Promise((resolve) => {
    let settled = false;
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    audio.preload = 'metadata';

    const finish = (secs: number) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(secs) && secs > 0 ? Math.round(secs) : 0);
    };

    const timer = window.setTimeout(() => finish(0), 2500);
    audio.onloadedmetadata = () => finish(audio.duration);
    audio.onerror = () => finish(0);
    audio.src = url;
  });
}

function recordToSong(rec: LocalSongRecord): Song {
  return {
    id: rec.id,
    title: rec.title,
    artist: rec.artist || 'Offline MP3',
    section: 'local',
    duration: rec.duration || 0,
    thumbnail: APP_ICON_URL,
    fallbackCover: APP_ICON_URL,
    isLocal: true,
    fileName: rec.fileName,
    sizeBytes: rec.sizeBytes,
    mimeType: rec.mimeType || 'audio/mpeg',
    addedAt: rec.addedAt,
  };
}

export async function getAllLocalSongs(): Promise<Song[]> {
  try {
    const db = await openDatabase();
    return await new Promise<Song[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();

      req.onsuccess = () => {
        const records = (req.result as LocalSongRecord[]) ?? [];
        records.sort((a, b) => (b.addedAt ?? 0) - (a.addedAt ?? 0));
        resolve(records.map(recordToSong));
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function getLocalSongBlob(
  id: string
): Promise<{ blob: Blob; fileName: string; mimeType: string; title: string } | null> {
  try {
    const db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);

      req.onsuccess = () => {
        const rec = req.result as LocalSongRecord | undefined;
        if (!rec || !rec.blob) {
          resolve(null);
          return;
        }
        resolve({
          blob: rec.blob,
          fileName: makeSafeMp3FileName(rec.title, rec.fileName),
          mimeType: rec.mimeType || 'audio/mpeg',
          title: rec.title,
        });
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function importLocalAudioFiles(fileList: FileList | File[]): Promise<Song[]> {
  const files = Array.from(fileList).filter((f) => {
    const lower = f.name.toLowerCase();
    return f.type.startsWith('audio/') || lower.endsWith('.mp3') || lower.endsWith('.m4a') || lower.endsWith('.wav') || lower.endsWith('.ogg');
  });

  if (files.length === 0) return [];

  const db = await openDatabase();
  const imported: Song[] = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const duration = await readAudioDuration(file);
    const title = cleanTitleFromFileName(file.name);
    const id = `local-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 8)}`;

    const record: LocalSongRecord = {
      id,
      title,
      artist: 'Mere Gaane (Offline)',
      fileName: file.name,
      mimeType: file.type || 'audio/mpeg',
      sizeBytes: file.size,
      duration,
      addedAt: Date.now() + i,
      blob: file,
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(record);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });

    imported.push(recordToSong(record));
  }

  return imported;
}

export async function deleteLocalSong(id: string): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function shareLocalSongFile(song: Song): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.share) return false;
  const payload = await getLocalSongBlob(song.id);
  if (!payload) return false;

  try {
    const file = new File([payload.blob], payload.fileName, {
      type: payload.mimeType || 'audio/mpeg',
    });
    if (navigator.canShare && !navigator.canShare({ files: [file] })) {
      return false;
    }
    await navigator.share({
      title: payload.title,
      files: [file],
    });
    return true;
  } catch {
    return false;
  }
}

export async function downloadLocalSongToPhone(
  song: Song
): Promise<'downloaded' | 'shared' | 'blocked' | 'missing'> {
  const payload = await getLocalSongBlob(song.id);
  if (!payload) return 'missing';

  const downloadName = makeSafeMp3FileName(payload.title, payload.fileName);

  // Use real browser Blob URL + anchor download so MP3 lands in phone Downloads folder
  try {
    const blobUrl = URL.createObjectURL(payload.blob);
    const anchor = document.createElement('a');
    anchor.href = blobUrl;
    anchor.download = downloadName;
    anchor.rel = 'noopener';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);

    const supportsDownloadAttr = 'download' in HTMLAnchorElement.prototype;
    if (!supportsDownloadAttr) {
      document.body.removeChild(anchor);
      URL.revokeObjectURL(blobUrl);
      const shared = await shareLocalSongFile(song);
      return shared ? 'shared' : 'blocked';
    }

    anchor.click();
    document.body.removeChild(anchor);
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 3000);
    return 'downloaded';
  } catch {
    const shared = await shareLocalSongFile(song);
    return shared ? 'shared' : 'blocked';
  }
}

export function formatMegabytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0.0 MB';
  const mb = bytes / (1024 * 1024);
  return `${mb < 0.1 ? mb.toFixed(2) : mb.toFixed(1)} MB`;
}
