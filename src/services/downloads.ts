import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { STORAGE_KEYS, getApiUrl } from '../config';
import type { DownloadQuality, Song } from '../types';
import {
  deleteNativeOfflineSong,
  downloadSongViaNative,
  getNativeOfflineAudioUrl,
  hasNativeOfflineDownloader,
  hasNativeOfflineSong,
  needsNativeNotifPermission,
  requestNativeNotifPermission,
} from './nativeMedia';

const DB_NAME = 'echoglass_downloads_db';
const DB_VERSION = 2;
const STORE_NAME = 'tracks';
const DOWNLOADS_DIR = 'EchoGlass/downloads';
const SAAVN_API_BASES = [
  'https://saavn-api-tau.vercel.app',
  'https://jiosavan-api-with-playlist.vercel.app',
  'https://saavn.sumit.co',
];

export type DownloadStorageType = 'filesystem' | 'native' | 'idb';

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
  storage?: DownloadStorageType;
  filePath?: string;
  fileUri?: string;
}

interface DownloadedSongRecord extends DownloadedSongMeta {
  audioBlob?: Blob;
  coverDataUrl?: string;
}

export class DownloadError extends Error {
  code: string;
  detail?: string;

  constructor(code: string, message: string, detail?: string) {
    super(message);
    this.name = 'DownloadError';
    this.code = code;
    this.detail = detail;
  }
}

export interface FormattedDownloadError {
  code: string;
  message: string;
  copyText: string;
}

export function formatDownloadError(err: unknown, song?: Pick<Song, 'id' | 'title'>): FormattedDownloadError {
  const isNative = isCapacitorNative();
  let code = 'UNKNOWN_ERR';
  let message = 'Unexpected download error';
  let detail = '';

  if (err instanceof DownloadError) {
    code = err.code;
    message = err.message;
    detail = err.detail || '';
  } else if (err instanceof Error) {
    message = err.message || message;
    if (/network|failed to fetch|cors|load failed/i.test(message)) code = 'CORS_OR_NETWORK';
    else if (/timeout|timed out|abort/i.test(message)) code = 'TIMEOUT';
    else if (/permission|denied|eacces/i.test(message)) code = 'PERMISSION_DENIED';
    else if (/quota|space|enospc/i.test(message)) code = 'FS_WRITE_ERR';
  } else if (typeof err === 'string' && err.trim()) {
    message = err.trim();
  }

  const lines = [
    `EchoGlass Download Error`,
    `Code: ${code}`,
    `Message: ${message}`,
    detail ? `Detail: ${detail}` : null,
    song ? `Song: ${song.title} (${song.id})` : null,
    `Platform: ${isNative ? `Capacitor ${Capacitor.getPlatform()}` : 'Web Preview'}`,
    `Online: ${typeof navigator !== 'undefined' ? String(navigator.onLine) : 'unknown'}`,
    `Time: ${new Date().toISOString()}`,
  ].filter(Boolean);

  return {
    code,
    message,
    copyText: lines.join('\n'),
  };
}

function isCapacitorNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

function safeFileId(rawId: string): string {
  const cleaned = rawId.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64);
  return cleaned || `track_${Date.now()}`;
}

function mimeToExt(mimeType: string): string {
  const lower = (mimeType || '').toLowerCase();
  if (lower.includes('webm')) return 'webm';
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'mp3';
  if (lower.includes('ogg')) return 'ogg';
  return 'm4a';
}

function estimateBase64Bytes(base64: string): number {
  const len = base64.length;
  if (len === 0) return 0;
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((len * 3) / 4) - padding);
}

function stripDataUrlPrefix(input: string): string {
  const commaIdx = input.indexOf(',');
  if (input.startsWith('data:') && commaIdx !== -1) {
    return input.slice(commaIdx + 1).replace(/\s+/g, '');
  }
  return input.replace(/\s+/g, '');
}

function getHeaderCaseInsensitive(
  headers: Record<string, string> | undefined,
  name: string
): string {
  if (!headers) return '';
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) return String(v ?? '');
  }
  return '';
}

function openDownloadsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new DownloadError('IDB_UNAVAILABLE', 'IndexedDB is unavailable on this device'));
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
    req.onerror = () =>
      reject(
        new DownloadError(
          'IDB_OPEN_ERR',
          req.error?.message || 'Could not open downloads database'
        )
      );
  });
}

async function putRecordInDb(record: DownloadedSongRecord): Promise<void> {
  const db = await openDownloadsDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(record);
    req.onsuccess = () => resolve();
    req.onerror = () =>
      reject(
        new DownloadError(
          'IDB_WRITE_ERR',
          req.error?.message || 'Failed to save song metadata in IndexedDB'
        )
      );
  });
}

async function getRecordFromDb(id: string): Promise<DownloadedSongRecord | null> {
  try {
    const db = await openDownloadsDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => resolve((req.result as DownloadedSongRecord | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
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

async function ensureNativeDownloadsDir(): Promise<void> {
  try {
    await Filesystem.mkdir({
      path: DOWNLOADS_DIR,
      directory: Directory.Data,
      recursive: true,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // Android throws "Directory exists" on repeated calls — safe to ignore
    if (!/exist/i.test(msg)) {
      throw new DownloadError(
        /permission|denied/i.test(msg) ? 'PERMISSION_DENIED' : 'FS_MKDIR_ERR',
        `Cannot create private download folder: ${msg}`
      );
    }
  }
}

async function fetchCoverAsDataUrl(url: string): Promise<string | undefined> {
  if (!url || url.startsWith('data:') || url.startsWith('/')) return undefined;
  try {
    if (isCapacitorNative()) {
      const res = await CapacitorHttp.get({
        url,
        responseType: 'blob',
        connectTimeout: 6000,
        readTimeout: 6000,
      });
      if (res.status < 200 || res.status >= 300 || typeof res.data !== 'string') return undefined;
      const ct = getHeaderCaseInsensitive(res.headers, 'content-type').split(';')[0].trim() || 'image/jpeg';
      if (!ct.startsWith('image/')) return undefined;
      const b64 = stripDataUrlPrefix(res.data);
      if (estimateBase64Bytes(b64) > 350 * 1024) return undefined;
      return `data:${ct};base64,${b64}`;
    }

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
    } finally {
      window.clearTimeout(timer);
    }
  } catch {
    return undefined;
  }
}

function scoreAndPickSaavnUrl(
  results: Array<{
    name?: string;
    artists?: { primary?: Array<{ name?: string }> };
    downloadUrl?: Array<{ quality?: string; url?: string }>;
  }>,
  cleanTitle: string,
  titleWords: string[],
  artistWords: string[],
  quality: DownloadQuality
): string | null {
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

    const combined = `${candTitle} ${candArtists}`;
    let titleHits = 0;
    for (const w of titleWords) {
      if (candTitle.includes(w) || combined.includes(w)) titleHits++;
    }
    if (titleWords.length > 0 && titleHits === 0) continue;
    let pureTitleHits = 0;
    for (const w of titleWords) {
      if (candTitle.includes(w)) pureTitleHits++;
    }
    if (titleWords.length > 0 && pureTitleHits === 0) continue;
    let artistHits = 0;
    for (const w of artistWords) {
      if (combined.includes(w)) artistHits++;
    }
    const score =
      (pureTitleHits / Math.max(titleWords.length, 1)) * 8 +
      (titleHits / Math.max(titleWords.length, 1)) * 4 +
      (artistWords.length > 0 ? (artistHits / artistWords.length) * 6 : 0) +
      (candTitle === cleanTitle.toLowerCase() ? 3 : 0);

    if (score > bestScore && score >= 5) {
      const preferred =
        quality === 'high'
          ? ['320kbps', '160kbps', '96kbps']
          : ['160kbps', '96kbps', '320kbps'];
      let picked = '';
      for (const p of preferred) {
        const found = urls.find(
          (u) => u.quality === p && (u.url?.startsWith('https://') || u.url?.startsWith('http://'))
        );
        if (found?.url) {
          picked = found.url;
          break;
        }
      }
      if (!picked) {
        const last = urls[urls.length - 1];
        if (last?.url && (last.url.startsWith('https://') || last.url.startsWith('http://'))) {
          picked = last.url;
        }
      }
      if (picked) {
        bestScore = score;
        bestUrl = picked;
      }
    }
  }
  return bestUrl || null;
}

async function resolveSaavnUrl(
  song: Song,
  quality: DownloadQuality,
  useNativeHttp: boolean
): Promise<string | null> {
  const clean = (raw: string) =>
    raw
      .replace(/\(.*?(official|video|audio|lyrics|lyric|mv|hd|4k|full song|feat\.?|ft\.?).*?\)/gi, ' ')
      .replace(/\[.*?\]/g, ' ')
      .replace(/\|.*/g, ' ')
      .replace(/\b(official|video|audio|lyrics|lyric|full song|music video|hd|4k|mp3)\b/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/[–—]/g, ' - ')
      .replace(/\s+/g, ' ')
      .trim();

  const words = (raw: string) =>
    clean(raw)
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2);

  const rawCleanedTitle = clean(song.title || '');
  const cleanArtist = clean(song.artist || '').split(/[,&]/)[0]?.trim() || '';
  if (!rawCleanedTitle) return null;

  // Handle YouTube-style "Artist - Song Title" titles cleanly
  const dashParts = rawCleanedTitle.split(' - ').map((p) => p.trim()).filter(Boolean);
  const queryTitlePart = dashParts.length >= 2 ? dashParts[dashParts.length - 1] : rawCleanedTitle;
  const queryArtistPart =
    dashParts.length >= 2 ? `${dashParts[0]} ${cleanArtist}`.trim() : cleanArtist;

  const flatTitle = rawCleanedTitle.replace(/\s+-\s+/g, ' ').trim();
  const queries = [
    `${queryTitlePart} ${dashParts.length >= 2 ? dashParts[0] : cleanArtist}`.trim(),
    `${flatTitle} ${cleanArtist}`.trim(),
    queryTitlePart,
    flatTitle,
  ].filter((q, i, arr) => q.length >= 2 && arr.indexOf(q) === i);

  const titleWords = words(queryTitlePart);
  const artistWords = words(queryArtistPart);

  type SaavnResp = {
    data?: {
      results?: Array<{
        name?: string;
        artists?: { primary?: Array<{ name?: string }> };
        downloadUrl?: Array<{ quality?: string; url?: string }>;
      }>;
    };
  };

  for (const base of SAAVN_API_BASES) {
    for (const q of queries) {
      const searchUrl = `${base}/api/search/songs?query=${encodeURIComponent(q)}&limit=6`;
      try {
        let parsed: SaavnResp | null = null;
        if (useNativeHttp) {
          const res = await CapacitorHttp.get({
            url: searchUrl,
            responseType: 'json',
            connectTimeout: 8000,
            readTimeout: 10000,
            headers: { Accept: 'application/json' },
          });
          if (res.status < 200 || res.status >= 300) break; // mirror quota/down — jump to next mirror
          parsed = (typeof res.data === 'string' ? JSON.parse(res.data) : res.data) as SaavnResp;
        } else {
          const controller = new AbortController();
          const timer = window.setTimeout(() => controller.abort(), 7000);
          try {
            const res = await fetch(searchUrl, { signal: controller.signal });
            if (!res.ok) break; // mirror quota/down — jump to next mirror
            parsed = (await res.json()) as SaavnResp;
          } finally {
            window.clearTimeout(timer);
          }
        }
        const picked = scoreAndPickSaavnUrl(
          parsed?.data?.results || [],
          queryTitlePart,
          titleWords,
          artistWords,
          quality
        );
        if (picked) return picked;
      } catch {
        break; // jump to next mirror on network error
      }
    }
  }
  return null;
}

/** Downloads an audio URL natively via CapacitorHttp (no WebView CORS) and returns raw base64 + metadata. */
async function fetchAudioBase64ViaCapacitorHttp(
  url: string,
  timeoutMs: number
): Promise<{ base64: string; mimeType: string; sizeBytes: number }> {
  let res;
  try {
    res = await CapacitorHttp.get({
      url,
      responseType: 'blob',
      connectTimeout: 12000,
      readTimeout: timeoutMs,
      headers: {
        Accept: 'audio/*,*/*;q=0.8',
      },
    });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    throw new DownloadError(
      /timeout|timed out/i.test(rawMsg) ? 'TIMEOUT' : 'CORS_OR_NETWORK',
      `Native HTTP request failed: ${rawMsg}`,
      url
    );
  }

  const rawContentType = getHeaderCaseInsensitive(res.headers, 'content-type').toLowerCase();

  if (res.status < 200 || res.status >= 300) {
    let serverMsg = `HTTP ${res.status} while fetching audio`;
    if (typeof res.data === 'string' && res.data.trim()) {
      try {
        const asText = res.data.trim().startsWith('{') ? res.data : '';
        if (asText) {
          const jsonErr = JSON.parse(asText) as { error?: string; code?: string };
          if (jsonErr.error) serverMsg = `${jsonErr.error} (HTTP ${res.status})`;
        }
      } catch {
        // Keep HTTP code message
      }
    }
    throw new DownloadError('API_HTTP_ERR', serverMsg, `Status ${res.status}`);
  }

  if (rawContentType.includes('text/html') || rawContentType.includes('application/json')) {
    throw new DownloadError(
      'INVALID_CONTENT',
      `Server returned non-audio content (${rawContentType.split(';')[0] || 'unknown'})`,
      url
    );
  }

  if (typeof res.data !== 'string' || res.data.length === 0) {
    throw new DownloadError('EMPTY_STREAM', 'Native HTTP returned empty audio data', url);
  }

  const base64 = stripDataUrlPrefix(res.data);
  const sizeBytes = estimateBase64Bytes(base64);
  if (sizeBytes < 4096) {
    throw new DownloadError(
      'EMPTY_STREAM',
      `Downloaded audio was incomplete (${sizeBytes} bytes)`,
      url
    );
  }

  const mimeType =
    rawContentType && (rawContentType.startsWith('audio/') || rawContentType.includes('octet-stream'))
      ? rawContentType.split(';')[0].trim()
      : 'audio/mp4';

  return { base64, mimeType, sizeBytes };
}

/** Browser fetch fallback with streaming progress (used in AI Studio preview / desktop browser). */
async function fetchAudioBlobWithProgress(
  targetUrl: string,
  timeoutMs: number,
  onProgress: (percent: number) => void
): Promise<{ blob: Blob; mimeType: string }> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    let res: Response;
    try {
      res = await fetch(targetUrl, { signal: controller.signal });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new DownloadError(
        err instanceof Error && err.name === 'AbortError' ? 'TIMEOUT' : 'CORS_OR_NETWORK',
        `Network error fetching audio: ${msg}`,
        targetUrl
      );
    }

    const rawContentType = (res.headers.get('content-type') || '').toLowerCase();

    if (!res.ok) {
      let msg = `Server returned HTTP ${res.status}`;
      let code = 'API_HTTP_ERR';
      if (rawContentType.includes('json')) {
        try {
          const errJson = (await res.json()) as { error?: string; code?: string };
          if (errJson.code) code = errJson.code;
          if (errJson.error) msg = `${errJson.error} (HTTP ${res.status})`;
        } catch {
          // keep default
        }
      }
      throw new DownloadError(code, msg, `Status ${res.status}`);
    }

    if (rawContentType.includes('text/html')) {
      throw new DownloadError('INVALID_CONTENT', 'Download endpoint returned HTML instead of audio');
    }
    if (
      rawContentType &&
      !rawContentType.startsWith('audio/') &&
      !rawContentType.includes('video/mp4') &&
      !rawContentType.includes('octet-stream')
    ) {
      throw new DownloadError('INVALID_CONTENT', `Invalid audio content-type: ${rawContentType}`);
    }

    const ct =
      rawContentType.includes('video/mp4')
        ? 'audio/mp4'
        : (rawContentType || 'audio/mp4').split(';')[0];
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
      throw new DownloadError('EMPTY_STREAM', `Audio stream incomplete (${blob.size} bytes)`);
    }
    return { blob, mimeType: ct };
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
    throw new DownloadError('OFFLINE_NO_NETWORK', 'No internet connection. Turn on mobile data or Wi-Fi.');
  }

  onProgress(2);

  // Ask Android 13+ notification permission before first download (non-blocking)
  if (isCapacitorNative() && needsNativeNotifPermission()) {
    try {
      requestNativeNotifPermission();
    } catch {
      // Proceed even if permission request cannot open right now
    }
  }

  const serverUrl = getApiUrl(
    `/api/download?videoId=${encodeURIComponent(song.id)}&quality=${encodeURIComponent(quality)}&title=${encodeURIComponent(song.title)}&artist=${encodeURIComponent(song.artist)}`
  );

  // =========================================================================
  // PATH A: Installed Capacitor Android APK
  // Uses CapacitorHttp (bypasses CORS) + Filesystem (Directory.Data/EchoGlass/downloads)
  // =========================================================================
  if (isCapacitorNative()) {
    await ensureNativeDownloadsDir();

    let downloaded: { base64: string; mimeType: string; sizeBytes: number } | null = null;
    let lastErr: DownloadError | null = null;

    // A1. Try direct AAC URL via CapacitorHttp first (fastest on phone IP, no Vercel 4.5MB limit)
    onProgress(12);
    try {
      const saavnUrl = await resolveSaavnUrl(song, quality, true);
      if (saavnUrl) {
        onProgress(32);
        downloaded = await fetchAudioBase64ViaCapacitorHttp(saavnUrl, 45000);
        onProgress(80);
      } else {
        lastErr = new DownloadError(
          'STREAM_NOT_FOUND',
          'Could not find a downloadable audio stream for this track'
        );
      }
    } catch (err) {
      lastErr =
        err instanceof DownloadError
          ? err
          : new DownloadError('CORS_OR_NETWORK', err instanceof Error ? err.message : String(err));
    }

    // A2. Fallback to backend /api/download via CapacitorHttp
    if (!downloaded) {
      onProgress(40);
      try {
        downloaded = await fetchAudioBase64ViaCapacitorHttp(serverUrl, 35000);
        onProgress(80);
      } catch (err) {
        lastErr =
          err instanceof DownloadError
            ? err
            : new DownloadError('API_HTTP_ERR', err instanceof Error ? err.message : String(err));
      }
    }

    // A3. Save natively to Directory.Data/EchoGlass/downloads/<id>.<ext>
    if (downloaded) {
      const ext = mimeToExt(downloaded.mimeType);
      const filePath = `${DOWNLOADS_DIR}/${safeFileId(song.id)}.${ext}`;

      try {
        await Filesystem.writeFile({
          path: filePath,
          data: downloaded.base64,
          directory: Directory.Data,
          recursive: true,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        throw new DownloadError(
          /permission|denied/i.test(msg) ? 'PERMISSION_DENIED' : 'FS_WRITE_ERR',
          `Failed saving file to private storage: ${msg}`,
          filePath
        );
      }

      onProgress(92);
      let fileUri = '';
      try {
        const uriRes = await Filesystem.getUri({
          path: filePath,
          directory: Directory.Data,
        });
        fileUri = uriRes.uri;
      } catch {
        // filePath is still valid for stat/readFile/getUri later
      }

      const coverDataUrl = await fetchCoverAsDataUrl(song.thumbnail);

      const meta: DownloadedSongMeta = {
        id: song.id,
        title: song.title,
        artist: song.artist,
        album: song.album,
        duration: song.duration || 0,
        thumbnail: coverDataUrl || song.thumbnail,
        fallbackCover: coverDataUrl || song.fallbackCover,
        sizeBytes: downloaded.sizeBytes,
        mimeType: downloaded.mimeType,
        quality,
        downloadedAt: Date.now(),
        storage: 'filesystem',
        filePath,
        fileUri,
      };

      await putRecordInDb({ ...meta, coverDataUrl });
      const existing = loadDownloadsMeta().filter((item) => item.id !== meta.id);
      saveDownloadsMeta([meta, ...existing]);
      onProgress(100);
      return meta;
    }

    // A4. Last-resort fallback: EchoGlassBridge Java offline downloader if available
    if (hasNativeOfflineDownloader()) {
      try {
        onProgress(55);
        const nativeResult = await downloadSongViaNative(song.id, quality, onProgress, {
          title: song.title,
          artist: song.artist,
        });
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
          sizeBytes: nativeResult.sizeBytes,
          mimeType: nativeResult.mimeType || 'audio/mp4',
          quality,
          downloadedAt: Date.now(),
          storage: 'native',
          filePath: `/__offline/${song.id}`,
        };
        await putRecordInDb({ ...meta, coverDataUrl });
        const existing = loadDownloadsMeta().filter((item) => item.id !== meta.id);
        saveDownloadsMeta([meta, ...existing]);
        onProgress(100);
        return meta;
      } catch (nativeErr) {
        const msg = nativeErr instanceof Error ? nativeErr.message : String(nativeErr);
        throw lastErr
          ? new DownloadError(lastErr.code, `${lastErr.message} | Native: ${msg}`, lastErr.detail)
          : new DownloadError('NATIVE_DL_ERR', msg);
      }
    }

    throw lastErr ?? new DownloadError('STREAM_NOT_FOUND', 'Unable to download audio in APK');
  }

  // =========================================================================
  // PATH B: Web Preview / Desktop Browser fallback (fetch + IndexedDB Blob)
  // =========================================================================
  let audioBlob: Blob | null = null;
  let mimeType = 'audio/mp4';
  let lastError: DownloadError | null = null;

  try {
    const serverResult = await fetchAudioBlobWithProgress(serverUrl, 25000, onProgress);
    audioBlob = serverResult.blob;
    mimeType = serverResult.mimeType;
  } catch (err) {
    lastError =
      err instanceof DownloadError
        ? err
        : new DownloadError('API_HTTP_ERR', err instanceof Error ? err.message : String(err));
  }

  if (!audioBlob) {
    onProgress(10);
    const directUrl = await resolveSaavnUrl(song, quality, false);
    if (directUrl) {
      const fallbackResult = await fetchAudioBlobWithProgress(directUrl, 45000, onProgress);
      audioBlob = fallbackResult.blob;
      mimeType = fallbackResult.mimeType;
    } else if (lastError) {
      throw lastError;
    } else {
      throw new DownloadError('STREAM_NOT_FOUND', 'Could not find a downloadable audio stream');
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

  await putRecordInDb({
    ...meta,
    audioBlob,
    coverDataUrl,
  });

  const existing = loadDownloadsMeta().filter((item) => item.id !== meta.id);
  saveDownloadsMeta([meta, ...existing]);
  onProgress(100);
  return meta;
}

/** Reads a saved Filesystem audio file and returns a Blob fallback if convertFileSrc fails in WebView. */
export async function readFilesystemAudioBlob(
  filePath: string,
  mimeType: string
): Promise<Blob | null> {
  if (!isCapacitorNative() || !filePath) return null;
  try {
    const file = await Filesystem.readFile({
      path: filePath,
      directory: Directory.Data,
    });
    if (typeof file.data !== 'string') {
      return file.data;
    }
    const cleanB64 = stripDataUrlPrefix(file.data);
    const binary = window.atob(cleanB64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeType || 'audio/mp4' });
  } catch {
    return null;
  }
}

export async function getDownloadedSongSource(
  id: string
): Promise<{
  url?: string;
  blob?: Blob;
  mimeType: string;
  title: string;
  filePath?: string;
} | null> {
  const dbRecord = await getRecordFromDb(id);
  const meta = dbRecord || loadDownloadsMeta().find((m) => m.id === id);

  // 1. Capacitor Filesystem private storage (Directory.Data/EchoGlass/downloads)
  if (isCapacitorNative() && meta?.storage === 'filesystem' && meta.filePath) {
    try {
      await Filesystem.stat({
        path: meta.filePath,
        directory: Directory.Data,
      });
      const uriRes = await Filesystem.getUri({
        path: meta.filePath,
        directory: Directory.Data,
      });
      return {
        url: Capacitor.convertFileSrc(uriRes.uri),
        mimeType: meta.mimeType || 'audio/mp4',
        title: meta.title || '',
        filePath: meta.filePath,
      };
    } catch {
      // Fall through to legacy native or IDB blob
    }
  }

  // 2. Legacy EchoGlassBridge native offline storage
  if (hasNativeOfflineSong(id)) {
    return {
      url: getNativeOfflineAudioUrl(id),
      mimeType: meta?.mimeType || 'audio/mp4',
      title: meta?.title || '',
    };
  }

  // 3. IndexedDB Blob (AI Studio web preview / browser)
  if (dbRecord?.audioBlob) {
    return {
      blob: dbRecord.audioBlob,
      mimeType: dbRecord.mimeType || 'audio/mp4',
      title: dbRecord.title,
    };
  }

  return null;
}

export async function getDownloadedSongBlob(
  id: string
): Promise<{ blob: Blob; mimeType: string; title: string } | null> {
  const rec = await getRecordFromDb(id);
  if (rec?.audioBlob) {
    return {
      blob: rec.audioBlob,
      mimeType: rec.mimeType || 'audio/mp4',
      title: rec.title,
    };
  }
  if (rec?.storage === 'filesystem' && rec.filePath) {
    const fsBlob = await readFilesystemAudioBlob(rec.filePath, rec.mimeType || 'audio/mp4');
    if (fsBlob) {
      return {
        blob: fsBlob,
        mimeType: rec.mimeType || 'audio/mp4',
        title: rec.title,
      };
    }
  }
  return null;
}

export async function removeDownloadedSong(id: string): Promise<void> {
  const dbRecord = await getRecordFromDb(id);
  const meta = dbRecord || loadDownloadsMeta().find((m) => m.id === id);

  if (isCapacitorNative() && meta?.storage === 'filesystem' && meta.filePath) {
    try {
      await Filesystem.deleteFile({
        path: meta.filePath,
        directory: Directory.Data,
      });
    } catch {
      // File may already be deleted
    }
  }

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

/** Sync metadata list against Capacitor Filesystem + native storage + IndexedDB so orphaned entries are cleaned safely. */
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

    const validList: DownloadedSongMeta[] = [];

    for (const rec of records) {
      const { audioBlob, coverDataUrl, ...meta } = rec;
      const hydrated: DownloadedSongMeta = {
        ...meta,
        thumbnail: coverDataUrl || meta.thumbnail,
        fallbackCover: coverDataUrl || meta.fallbackCover,
      };

      if (meta.storage === 'filesystem' && meta.filePath) {
        if (isCapacitorNative()) {
          try {
            await Filesystem.stat({
              path: meta.filePath,
              directory: Directory.Data,
            });
            validList.push(hydrated);
          } catch {
            // File missing on disk — omit orphaned entry
          }
        }
        continue;
      }

      if (meta.storage === 'native') {
        if (hasNativeOfflineSong(meta.id)) {
          validList.push(hydrated);
        }
        continue;
      }

      if (audioBlob && audioBlob.size > 0) {
        validList.push({ ...hydrated, storage: 'idb' });
      }
    }

    const mergedMap = new Map<string, DownloadedSongMeta>();
    for (const m of validList) mergedMap.set(m.id, m);
    for (const m of nativeValid) {
      if (!mergedMap.has(m.id)) mergedMap.set(m.id, m);
    }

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
