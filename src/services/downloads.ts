import { STORAGE_KEYS, getApiUrl } from '../config';
import type { DownloadQuality, Song } from '../types';
import {
  deleteNativeOfflineSong,
  downloadSongViaNative,
  getNativeOfflineAudioUrl,
  hasNativeOfflineDownloader,
  hasNativeOfflineSong,
} from './nativeMedia';

const DB_NAME = 'echoglass_downloads_db';
const DB_VERSION = 1;
const STORE_NAME = 'tracks';

export interface DownloadedSongMeta {
  id: string;
  title: string;
  artist: string;
  album?: string;
  duration: number;
  thumbnail: string;
  fallbackCover: string;
  sizeBytes: number;
  mimeType: string;
  quality: DownloadQuality;
  downloadedAt: number;
  storage?: 'native' | 'idb';
}

interface DownloadedSongRecord extends DownloadedSongMeta {
  audioBlob: Blob;
  coverDataUrl?: string;
}

function openDownloadsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Offline storage unavailable on this device'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Could not open downloads database'));
  });
}

export function loadDownloadsMeta(): DownloadedSongMeta[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.downloadsMeta);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is DownloadedSongMeta =>
          Boolean(item) && typeof item === 'object' && typeof (item as DownloadedSongMeta).id === 'string'
      )
      .sort((a, b) => (b.downloadedAt || 0) - (a.downloadedAt || 0));
  } catch {
    return [];
  }
}

export function saveDownloadsMeta(items: DownloadedSongMeta[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.downloadsMeta, JSON.stringify(items));
  } catch {
    // Ignore quota errors cleanly
  }
}

export function metaToOfflineSong(meta: DownloadedSongMeta): Song {
  return {
    id: meta.id,
    title: meta.title,
    artist: meta.artist,
    album: meta.album,
    section: 'local',
    duration: meta.duration,
    thumbnail: meta.thumbnail,
    fallbackCover: meta.fallbackCover,
    isLocal: true,
    isDownloaded: true,
    sizeBytes: meta.sizeBytes,
    mimeType: meta.mimeType,
    addedAt: meta.downloadedAt,
  };
}

export function formatStorageSummary(items: Array<{ sizeBytes?: number }>): string {
  const count = items.length;
  const totalBytes = items.reduce((sum, item) => sum + (item.sizeBytes || 0), 0);
  const mb = totalBytes / (1024 * 1024);
  const mbText = mb === 0 ? '0 MB' : mb < 1 ? `${mb.toFixed(1)} MB` : `${Math.round(mb)} MB`;
  return `${count} ${count === 1 ? 'song' : 'songs'}, ${mbText}`;
}

async function fetchCoverAsDataUrl(url: string): Promise<string | undefined> {
  if (!url || url.startsWith('data:') || url.startsWith('/')) return undefined;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, { signal: controller.signal, mode: 'cors' });
    if (!res.ok) return undefined;
    const blob = await res.blob();
    if (!blob.type.startsWith('image/') || blob.size > 350 * 1024) return undefined;
    return await new Promise<string | undefined>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : undefined);
      reader.onerror = () => resolve(undefined);
      reader.readAsDataURL(blob);
    });
  } catch {
    return undefined;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function downloadSongForOffline(
  song: Song,
  quality: DownloadQuality,
  onProgress: (percent: number) => void
): Promise<DownloadedSongMeta> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('No internet connection');
  }

  onProgress(2);

  // 1. Inside Capacitor Android APK, download directly on the phone IP
  // (bypasses Vercel 4.5 MB cap, datacenter bot blocks, and undeployed routes).
  if (hasNativeOfflineDownloader()) {
    try {
      const nativeResult = await downloadSongViaNative(song.id, quality, onProgress);
      onProgress(97);
      const coverDataUrl = await fetchCoverAsDataUrl(song.thumbnail);
      const meta: DownloadedSongMeta = {
        id: song.id,
        title: song.title,
        artist: song.artist,
        album: song.album,
        duration: song.duration || 0,
        thumbnail: coverDataUrl || song.thumbnail,
        fallbackCover: coverDataUrl || song.fallbackCover,
        sizeBytes: nativeResult.sizeBytes,
        mimeType: nativeResult.mimeType || 'audio/mp4',
        quality,
        downloadedAt: Date.now(),
        storage: 'native',
      };
      const existing = loadDownloadsMeta().filter((item) => item.id !== meta.id);
      saveDownloadsMeta([meta, ...existing]);
      onProgress(100);
      return meta;
    } catch {
      // Fall through to server /api/download as secondary attempt
      onProgress(5);
    }
  }

  // 2. Web preview or server fallback via /api/download
  const url = getApiUrl(
    `/api/download?videoId=${encodeURIComponent(song.id)}&quality=${encodeURIComponent(quality)}`
  );

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 50000);

  let audioBlob: Blob;
  let mimeType = 'audio/mp4';

  try {
    const res = await fetch(url, { signal: controller.signal });
    const rawContentType = (res.headers.get('content-type') || '').toLowerCase();

    if (!res.ok) {
      let msg = 'Download failed';
      if (rawContentType.includes('json')) {
        try {
          const errJson = (await res.json()) as { error?: string; code?: string };
          if (errJson.code === 'BOT_BLOCKED') {
            msg = 'Server blocked by YouTube';
          } else if (errJson.error) {
            msg = errJson.error;
          }
        } catch {
          // keep default
        }
      }
      throw new Error(msg);
    }

    // Detect undeployed Vercel API route that returned SPA index.html
    if (rawContentType.includes('text/html')) {
      throw new Error('Download API not deployed on Vercel');
    }

    if (rawContentType && !rawContentType.startsWith('audio/') && !rawContentType.includes('octet-stream')) {
      throw new Error('Invalid audio response');
    }

    mimeType = (rawContentType || 'audio/mp4').split(';')[0];
    const contentLength = Number(res.headers.get('content-length') || '0');

    if (res.body && typeof res.body.getReader === 'function') {
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          received += value.byteLength;
          if (contentLength > 0) {
            onProgress(Math.min(95, Math.max(5, Math.round((received / contentLength) * 92) + 3)));
          } else {
            onProgress(Math.min(92, Math.max(8, Math.round((received / (3.5 * 1024 * 1024)) * 85) + 5)));
          }
        }
      }
      audioBlob = new Blob(chunks as BlobPart[], { type: mimeType });
    } else {
      onProgress(45);
      audioBlob = await res.blob();
    }
  } finally {
    window.clearTimeout(timer);
  }

  if (audioBlob.size < 4096) {
    throw new Error('Audio stream incomplete');
  }

  onProgress(96);
  const coverDataUrl = await fetchCoverAsDataUrl(song.thumbnail);

  const meta: DownloadedSongMeta = {
    id: song.id,
    title: song.title,
    artist: song.artist,
    album: song.album,
    duration: song.duration || 0,
    thumbnail: coverDataUrl || song.thumbnail,
    fallbackCover: coverDataUrl || song.fallbackCover,
    sizeBytes: audioBlob.size,
    mimeType,
    quality,
    downloadedAt: Date.now(),
    storage: 'idb',
  };

  const record: DownloadedSongRecord = {
    ...meta,
    audioBlob,
    coverDataUrl,
  };

  const db = await openDownloadsDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(record);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('Failed to save offline audio'));
  });

  const existing = loadDownloadsMeta().filter((item) => item.id !== meta.id);
  saveDownloadsMeta([meta, ...existing]);
  onProgress(100);
  return meta;
}

export async function getDownloadedSongSource(
  id: string
): Promise<{ url?: string; blob?: Blob; mimeType: string; title: string } | null> {
  if (hasNativeOfflineSong(id)) {
    const meta = loadDownloadsMeta().find((m) => m.id === id);
    return {
      url: getNativeOfflineAudioUrl(id),
      mimeType: meta?.mimeType || 'audio/mp4',
      title: meta?.title || '',
    };
  }
  const blobPayload = await getDownloadedSongBlob(id);
  if (blobPayload) {
    return blobPayload;
  }
  return null;
}

export async function getDownloadedSongBlob(
  id: string
): Promise<{ blob: Blob; mimeType: string; title: string } | null> {
  try {
    const db = await openDownloadsDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => {
        const rec = req.result as DownloadedSongRecord | undefined;
        if (!rec || !rec.audioBlob) {
          resolve(null);
          return;
        }
        resolve({
          blob: rec.audioBlob,
          mimeType: rec.mimeType || 'audio/mp4',
          title: rec.title,
        });
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function removeDownloadedSong(id: string): Promise<void> {
  deleteNativeOfflineSong(id);
  try {
    const db = await openDownloadsDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Still remove metadata so UI stays consistent
  }
  const next = loadDownloadsMeta().filter((item) => item.id !== id);
  saveDownloadsMeta(next);
}

/** Sync metadata list against native app storage + IndexedDB so orphaned entries never claim to be offline-ready. */
export async function syncDownloadsMetaWithDb(): Promise<DownloadedSongMeta[]> {
  const existing = loadDownloadsMeta();
  const nativeValid = existing.filter(
    (item) => item.storage === 'native' && hasNativeOfflineSong(item.id)
  );

  try {
    const db = await openDownloadsDb();
    const records = await new Promise<DownloadedSongRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as DownloadedSongRecord[]) ?? []);
      req.onerror = () => reject(req.error);
    });

    const idbMetas: DownloadedSongMeta[] = records
      .filter((r) => r.audioBlob && r.audioBlob.size > 0)
      .map(({ audioBlob: _b, coverDataUrl, ...meta }) => ({
        ...meta,
        storage: 'idb',
        thumbnail: coverDataUrl || meta.thumbnail,
        fallbackCover: coverDataUrl || meta.fallbackCover,
      }));

    const mergedMap = new Map<string, DownloadedSongMeta>();
    for (const m of idbMetas) mergedMap.set(m.id, m);
    for (const m of nativeValid) mergedMap.set(m.id, m);

    const metas = Array.from(mergedMap.values()).sort(
      (a, b) => (b.downloadedAt || 0) - (a.downloadedAt || 0)
    );

    saveDownloadsMeta(metas);
    return metas;
  } catch {
    if (nativeValid.length > 0) return nativeValid;
    return existing;
  }
}
