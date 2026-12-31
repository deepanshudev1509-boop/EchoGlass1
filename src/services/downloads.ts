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
      const nativeResult = await downloadSongViaNative(song.id, quality, onProgress, {
        title: song.title,
        artist: song.artist,
      });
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
      // Fall through to server /api/download or direct AAC fallback
      onProgress(5);
    }
  }

  // Helper: fetch audio stream with progress tracking
  const fetchAudioBlobWithProgress = async (
    targetUrl: string,
    timeoutMs: number
  ): Promise<{ blob: Blob; mimeType: string }> => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(targetUrl, { signal: controller.signal });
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

      if (rawContentType.includes('text/html')) {
        throw new Error('Download API unavailable');
      }
      if (
        rawContentType &&
        !rawContentType.startsWith('audio/') &&
        !rawContentType.includes('octet-stream')
      ) {
        throw new Error('Invalid audio response');
      }

      const ct = (rawContentType || 'audio/mp4').split(';')[0];
      const contentLength = Number(res.headers.get('content-length') || '0');

      let blob: Blob;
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
              onProgress(
                Math.min(92, Math.max(8, Math.round((received / (3.5 * 1024 * 1024)) * 85) + 5))
              );
            }
          }
        }
        blob = new Blob(chunks as BlobPart[], { type: ct });
      } else {
        onProgress(45);
        blob = await res.blob();
      }
      if (blob.size < 4096) {
        throw new Error('Audio stream incomplete');
      }
      return { blob, mimeType: ct };
    } finally {
      window.clearTimeout(timer);
    }
  };

  // Helper: clean title/artist & resolve a CORS-friendly public AAC stream
  const resolveDirectSaavnUrl = async (): Promise<string | null> => {
    const clean = (raw: string) =>
      raw
        .replace(/\(.*?(official|video|audio|lyrics|lyric|mv|hd|4k|full song|feat\.?|ft\.?).*?\)/gi, ' ')
        .replace(/\[.*?\]/g, ' ')
        .replace(/\|.*/g, ' ')
        .replace(/\b(official|video|audio|lyrics|lyric|full song|music video|hd|4k|mp3)\b/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/\s+/g, ' ')
        .trim();

    const words = (raw: string) =>
      clean(raw)
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 2);

    const cleanTitle = clean(song.title || '');
    const cleanArtist = clean(song.artist || '').split(/[,&]/)[0]?.trim() || '';
    if (!cleanTitle) return null;

    const queries = [`${cleanTitle} ${cleanArtist}`.trim(), cleanTitle].filter(
      (q, i, arr) => q.length >= 2 && arr.indexOf(q) === i
    );
    const titleWords = words(cleanTitle);
    const artistWords = words(cleanArtist);

    for (const q of queries) {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 7000);
      try {
        const res = await fetch(
          `https://saavn.sumit.co/api/search/songs?query=${encodeURIComponent(q)}&limit=6`,
          { signal: controller.signal }
        );
        if (!res.ok) continue;
        const data = (await res.json()) as {
          data?: {
            results?: Array<{
              name?: string;
              artists?: { primary?: Array<{ name?: string }> };
              downloadUrl?: Array<{ quality?: string; url?: string }>;
            }>;
          };
        };
        const results = data?.data?.results || [];
        let bestScore = -1;
        let bestUrl = '';

        for (const item of results) {
          const candTitle = String(item.name || '').replace(/&amp;/gi, '&').toLowerCase();
          const candArtists = (item.artists?.primary || [])
            .map((a) => String(a.name || ''))
            .join(' ')
            .toLowerCase();
          const urls = item.downloadUrl || [];
          if (urls.length === 0) continue;

          let titleHits = 0;
          for (const w of titleWords) {
            if (candTitle.includes(w)) titleHits++;
          }
          if (titleWords.length > 0 && titleHits === 0) continue;
          let artistHits = 0;
          for (const w of artistWords) {
            if (candArtists.includes(w)) artistHits++;
          }
          const score =
            (titleHits / Math.max(titleWords.length, 1)) * 10 +
            (artistWords.length > 0 ? (artistHits / artistWords.length) * 6 : 0) +
            (candTitle === cleanTitle.toLowerCase() ? 3 : 0);

          if (score > bestScore && score >= 5) {
            const preferred =
              quality === 'high'
                ? ['320kbps', '160kbps', '96kbps']
                : ['160kbps', '96kbps', '320kbps'];
            let picked = '';
            for (const p of preferred) {
              const found = urls.find((u) => u.quality === p && u.url?.startsWith('https://'));
              if (found?.url) {
                picked = found.url;
                break;
              }
            }
            if (!picked) {
              const last = urls[urls.length - 1];
              if (last?.url?.startsWith('https://')) picked = last.url;
            }
            if (picked) {
              bestScore = score;
              bestUrl = picked;
            }
          }
        }
        if (bestUrl) return bestUrl;
      } catch {
        // try next query
      } finally {
        window.clearTimeout(timer);
      }
    }
    return null;
  };

  let audioBlob: Blob | null = null;
  let mimeType = 'audio/mp4';
  let lastError: Error | null = null;

  // 2. Try server /api/download first (includes title & artist for server-side fallback)
  try {
    const serverUrl = getApiUrl(
      `/api/download?videoId=${encodeURIComponent(song.id)}&quality=${encodeURIComponent(quality)}&title=${encodeURIComponent(song.title)}&artist=${encodeURIComponent(song.artist)}`
    );
    const serverResult = await fetchAudioBlobWithProgress(serverUrl, 25000);
    audioBlob = serverResult.blob;
    mimeType = serverResult.mimeType;
  } catch (err) {
    lastError = err instanceof Error ? err : new Error('Download failed');
  }

  // 3. Direct CORS-enabled AAC fallback (works instantly in browser & Android even when Vercel is bot-blocked)
  if (!audioBlob) {
    onProgress(10);
    const directUrl = await resolveDirectSaavnUrl();
    if (directUrl) {
      const fallbackResult = await fetchAudioBlobWithProgress(directUrl, 45000);
      audioBlob = fallbackResult.blob;
      mimeType = fallbackResult.mimeType;
    } else if (lastError) {
      throw lastError;
    } else {
      throw new Error('Download failed');
    }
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
