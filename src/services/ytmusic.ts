import {
  CATEGORY_COVERS,
  GITHUB_SONGS_JSON_URL,
  STORAGE_KEYS,
  getApiUrl,
  getYouTubeApiKeys,
} from '../config';
import { ALL_CATALOG_SONGS, CATALOG_SECTIONS } from '../data/catalog';
import type { CatalogSection, SectionKey, Song } from '../types';
import {
  extractYouTubeVideoId,
  fetchHomeSectionsFromYouTube,
  searchYouTubeSongs,
} from './youtube';

const SEARCH_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
const HOME_CACHE_TTL_MS = 3 * 60 * 60 * 1000; // 3 hours
const MAX_SEARCH_CACHE_ENTRIES = 30;
const SONG_SEARCH_FILTER_PARAMS = 'EgWKAQIIAWoMEAMQBBAJEAoQBRAV';
const VIDEO_ID_PATTERN = /^[a-zA-Z0-9_-]{11}$/;

interface CacheEntry<T> {
  timestamp: number;
  data: T;
}

type SearchCacheMap = Record<string, CacheEntry<Song[]>>;

export interface YTMusicSearchResult {
  songs: Song[];
  source: 'ytmusic' | 'cache' | 'youtube' | 'github' | 'catalog';
  usedFallback: boolean;
  note?: string;
}

export interface YTMusicHomeResult {
  sections: CatalogSection[];
  source: 'ytmusic' | 'cache' | 'youtube' | 'github' | 'catalog';
  usedFallback: boolean;
  note?: string;
}

interface TextRun {
  text?: string;
  navigationEndpoint?: {
    browseEndpoint?: {
      browseId?: string;
      browseEndpointContextSupportedConfigs?: {
        browseEndpointContextMusicConfig?: {
          pageType?: string;
        };
      };
    };
    watchEndpoint?: {
      videoId?: string;
    };
  };
}

interface ThumbnailItem {
  url?: string;
  width?: number;
  height?: number;
}

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJsonStorage<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function safeImageUrl(url: string | undefined, fallback: string): string {
  if (!url || typeof url !== 'string') return fallback;
  const trimmed = url.trim();
  if (!trimmed.startsWith('https://')) return fallback;
  // Upgrade tiny Googleusercontent thumbnails to crisp square cover art
  if (trimmed.includes('googleusercontent.com') || trimmed.includes('ggpht.com')) {
    return trimmed.replace(/=w\d+-h\d+[^&]*/i, '=w544-h544-l90-rj');
  }
  return trimmed;
}

function pickBestThumbnail(
  list: ThumbnailItem[] | undefined,
  videoId: string,
  fallbackCover: string
): string {
  if (Array.isArray(list) && list.length > 0) {
    const sorted = [...list].sort((a, b) => (b.width ?? 0) - (a.width ?? 0));
    const candidate = sorted.find((t) => typeof t?.url === 'string' && t.url.startsWith('https://'));
    if (candidate?.url) {
      return safeImageUrl(candidate.url, fallbackCover);
    }
  }
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

function parseDurationText(text: string): number | null {
  const match = text.trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1] ?? 0);
  const mins = Number(match[2] ?? 0);
  const secs = Number(match[3] ?? 0);
  const total = hours * 3600 + mins * 60 + secs;
  return Number.isFinite(total) && total > 0 ? total : null;
}

function getRunsText(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const obj = node as { runs?: TextRun[]; simpleText?: string };
  if (typeof obj.simpleText === 'string') return obj.simpleText.trim();
  if (Array.isArray(obj.runs)) {
    return obj.runs
      .map((r) => (typeof r?.text === 'string' ? r.text : ''))
      .join('')
      .trim();
  }
  return '';
}

function isNoiseMetaText(text: string): boolean {
  const lower = text.trim().toLowerCase();
  return (
    !lower ||
    lower === '•' ||
    lower === '·' ||
    lower === '-' ||
    lower === 'song' ||
    lower === 'video' ||
    lower === 'single' ||
    lower === 'ep' ||
    lower === 'album' ||
    lower === 'playlist' ||
    lower === 'explicit'
  );
}

function parseResponsiveListItem(
  renderer: Record<string, unknown>,
  section: SectionKey | 'search',
  fallbackCover: string
): Song | null {
  const playlistItemData = renderer.playlistItemData as { videoId?: string } | undefined;
  const overlay = renderer.overlay as
    | {
        musicItemThumbnailOverlayRenderer?: {
          content?: {
            musicPlayButtonRenderer?: {
              playNavigationEndpoint?: { watchEndpoint?: { videoId?: string } };
            };
          };
        };
      }
    | undefined;
  const navEndpoint = renderer.navigationEndpoint as { watchEndpoint?: { videoId?: string } } | undefined;

  const flexColumns = Array.isArray(renderer.flexColumns)
    ? (renderer.flexColumns as Array<{
        musicResponsiveListItemFlexColumnRenderer?: { text?: { runs?: TextRun[]; simpleText?: string } };
      }>)
    : [];

  let videoId =
    playlistItemData?.videoId ||
    overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer
      ?.playNavigationEndpoint?.watchEndpoint?.videoId ||
    navEndpoint?.watchEndpoint?.videoId ||
    '';

  const firstColRuns = flexColumns[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs ?? [];
  if (!videoId) {
    for (const run of firstColRuns) {
      const candidate = run?.navigationEndpoint?.watchEndpoint?.videoId;
      if (candidate) {
        videoId = candidate;
        break;
      }
    }
  }

  if (!VIDEO_ID_PATTERN.test(videoId)) return null;

  const title =
    getRunsText(flexColumns[0]?.musicResponsiveListItemFlexColumnRenderer?.text) ||
    'Untitled Track';

  const artistParts: string[] = [];
  let album: string | undefined;
  let duration = 0;
  let plays: string | undefined;

  for (let i = 1; i < flexColumns.length; i++) {
    const colText = flexColumns[i]?.musicResponsiveListItemFlexColumnRenderer?.text;
    const runs = colText?.runs ?? [];
    if (runs.length === 0) {
      const simple = getRunsText(colText);
      if (simple && !isNoiseMetaText(simple)) {
        const parsedDur = parseDurationText(simple);
        if (parsedDur) duration = parsedDur;
        else if (artistParts.length === 0) artistParts.push(simple);
      }
      continue;
    }

    for (const run of runs) {
      const txt = (run?.text ?? '').trim();
      if (isNoiseMetaText(txt)) continue;

      const parsedDur = parseDurationText(txt);
      if (parsedDur) {
        duration = parsedDur;
        continue;
      }

      if (/\b(plays|views)\b/i.test(txt)) {
        plays = txt.replace(/\s*(plays|views)\s*$/i, '').trim();
        continue;
      }

      const pageType =
        run?.navigationEndpoint?.browseEndpoint?.browseEndpointContextSupportedConfigs
          ?.browseEndpointContextMusicConfig?.pageType;

      if (pageType === 'MUSIC_PAGE_TYPE_ALBUM') {
        if (!album) album = txt;
        continue;
      }

      if (pageType === 'MUSIC_PAGE_TYPE_ARTIST' || pageType === 'MUSIC_PAGE_TYPE_USER_CHANNEL') {
        if (!artistParts.includes(txt)) artistParts.push(txt);
        continue;
      }

      if (i === 1 && artistParts.length === 0 && !album) {
        artistParts.push(txt);
      } else if (i === 1 && artistParts.length > 0 && !album && !/^\d{4}$/.test(txt)) {
        // Fallback when album has no pageType annotation
        album = txt;
      }
    }
  }

  // Fixed columns sometimes carry song duration
  const fixedCols = Array.isArray(renderer.fixedColumns)
    ? (renderer.fixedColumns as Array<{
        musicResponsiveListItemFixedColumnRenderer?: { text?: { runs?: TextRun[]; simpleText?: string } };
      }>)
    : [];
  if (duration === 0 && fixedCols.length > 0) {
    const durText = getRunsText(fixedCols[0]?.musicResponsiveListItemFixedColumnRenderer?.text);
    const parsedDur = parseDurationText(durText);
    if (parsedDur) duration = parsedDur;
  }

  const thumbObj = renderer.thumbnail as
    | { musicThumbnailRenderer?: { thumbnail?: { thumbnails?: ThumbnailItem[] } } }
    | undefined;
  const thumbnail = pickBestThumbnail(
    thumbObj?.musicThumbnailRenderer?.thumbnail?.thumbnails,
    videoId,
    fallbackCover
  );

  return {
    id: videoId,
    title,
    artist: artistParts.join(', ') || 'YouTube Music Artist',
    album,
    section,
    duration: duration > 0 ? duration : 200,
    thumbnail,
    fallbackCover,
    plays,
  };
}

function parseTwoRowItem(
  renderer: Record<string, unknown>,
  section: SectionKey | 'search',
  fallbackCover: string
): Song | null {
  const navEndpoint = renderer.navigationEndpoint as { watchEndpoint?: { videoId?: string } } | undefined;
  const overlay = renderer.thumbnailOverlay as
    | {
        musicItemThumbnailOverlayRenderer?: {
          content?: {
            musicPlayButtonRenderer?: {
              playNavigationEndpoint?: { watchEndpoint?: { videoId?: string } };
            };
          };
        };
      }
    | undefined;

  const videoId =
    navEndpoint?.watchEndpoint?.videoId ||
    overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer
      ?.playNavigationEndpoint?.watchEndpoint?.videoId ||
    '';

  if (!VIDEO_ID_PATTERN.test(videoId)) return null;

  const title = getRunsText(renderer.title) || 'Untitled Track';
  const subtitleObj = renderer.subtitle as { runs?: TextRun[]; simpleText?: string } | undefined;
  const runs = subtitleObj?.runs ?? [];

  const artistParts: string[] = [];
  let album: string | undefined;
  let plays: string | undefined;

  for (const run of runs) {
    const txt = (run?.text ?? '').trim();
    if (isNoiseMetaText(txt)) continue;
    if (/\b(plays|views)\b/i.test(txt)) {
      plays = txt.replace(/\s*(plays|views)\s*$/i, '').trim();
      continue;
    }
    const pageType =
      run?.navigationEndpoint?.browseEndpoint?.browseEndpointContextSupportedConfigs
        ?.browseEndpointContextMusicConfig?.pageType;
    if (pageType === 'MUSIC_PAGE_TYPE_ALBUM') {
      if (!album) album = txt;
      continue;
    }
    if (artistParts.length < 2) {
      artistParts.push(txt);
    }
  }

  const thumbObj = renderer.thumbnailRenderer as
    | { musicThumbnailRenderer?: { thumbnail?: { thumbnails?: ThumbnailItem[] } } }
    | undefined;
  const thumbnail = pickBestThumbnail(
    thumbObj?.musicThumbnailRenderer?.thumbnail?.thumbnails,
    videoId,
    fallbackCover
  );

  return {
    id: videoId,
    title,
    artist: artistParts.join(', ') || 'YouTube Music Artist',
    album,
    section,
    duration: 200,
    thumbnail,
    fallbackCover,
    plays,
  };
}

/** Recursively walks an InnerTube JSON payload to collect playable songs with valid videoIds. */
function collectSongsFromInnerTube(
  data: unknown,
  section: SectionKey | 'search',
  fallbackCover: string,
  limit: number
): Song[] {
  const results: Song[] = [];
  const seen = new Set<string>();

  const walk = (node: unknown, depth: number) => {
    if (!node || typeof node !== 'object' || depth > 24 || results.length >= limit) return;

    if (Array.isArray(node)) {
      for (const item of node) {
        if (results.length >= limit) break;
        walk(item, depth + 1);
      }
      return;
    }

    const obj = node as Record<string, unknown>;

    if (obj.musicResponsiveListItemRenderer && typeof obj.musicResponsiveListItemRenderer === 'object') {
      const parsed = parseResponsiveListItem(
        obj.musicResponsiveListItemRenderer as Record<string, unknown>,
        section,
        fallbackCover
      );
      if (parsed && !seen.has(parsed.id)) {
        seen.add(parsed.id);
        results.push(parsed);
      }
    }

    if (obj.musicTwoRowItemRenderer && typeof obj.musicTwoRowItemRenderer === 'object') {
      const parsed = parseTwoRowItem(
        obj.musicTwoRowItemRenderer as Record<string, unknown>,
        section,
        fallbackCover
      );
      if (parsed && !seen.has(parsed.id)) {
        seen.add(parsed.id);
        results.push(parsed);
      }
    }

    for (const value of Object.values(obj)) {
      if (results.length >= limit) break;
      if (value && typeof value === 'object') {
        walk(value, depth + 1);
      }
    }
  };

  walk(data, 0);
  return results;
}

/** Calls ONLY the /api/ytmusic proxy (absolute Vercel URL in Capacitor APK, relative path on web). */
async function callYtMusicProxy(payload: {
  action: 'search' | 'browse';
  query?: string;
  browseId?: string;
  params?: string;
}): Promise<unknown> {
  const targetUrl = getApiUrl('/api/ytmusic');
  const res = await fetch(targetUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} (${targetUrl})`);
  }

  return res.json();
}

function formatFallbackError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const compact = raw.replace(/\s+/g, ' ').trim();
  if (!compact) return 'No songs returned';
  return compact.length > 90 ? `${compact.slice(0, 87)}...` : compact;
}

function getSearchCacheEntry(normalizedQuery: string): CacheEntry<Song[]> | null {
  const map = readJsonStorage<SearchCacheMap>(STORAGE_KEYS.ytMusicSearchCache, {});
  const entry = map[normalizedQuery];
  if (!entry || !Array.isArray(entry.data) || entry.data.length === 0) return null;
  return entry;
}

function setSearchCacheEntry(normalizedQuery: string, songs: Song[]): void {
  if (songs.length === 0) return;
  const map = readJsonStorage<SearchCacheMap>(STORAGE_KEYS.ytMusicSearchCache, {});
  map[normalizedQuery] = { timestamp: Date.now(), data: songs };

  const entries = Object.entries(map).sort((a, b) => (b[1]?.timestamp ?? 0) - (a[1]?.timestamp ?? 0));
  const trimmed: SearchCacheMap = {};
  for (const [k, v] of entries.slice(0, MAX_SEARCH_CACHE_ENTRIES)) {
    trimmed[k] = v;
  }
  writeJsonStorage(STORAGE_KEYS.ytMusicSearchCache, trimmed);
}

function getHomeCacheEntry(): CacheEntry<CatalogSection[]> | null {
  const entry = readJsonStorage<CacheEntry<CatalogSection[]> | null>(
    STORAGE_KEYS.ytMusicHomeCache,
    null
  );
  if (!entry || !Array.isArray(entry.data) || entry.data.length === 0) return null;
  return entry;
}

function setHomeCacheEntry(sections: CatalogSection[]): void {
  if (sections.length === 0) return;
  writeJsonStorage<CacheEntry<CatalogSection[]>>(STORAGE_KEYS.ytMusicHomeCache, {
    timestamp: Date.now(),
    data: sections,
  });
}

/** Fetches optional Latest Songs from GitHub songs.json when configured. */
async function fetchGitHubFallbackSongs(): Promise<Song[]> {
  const url = GITHUB_SONGS_JSON_URL.trim();
  if (!url || !url.startsWith('https://')) return [];

  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return [];
    const payload: unknown = await res.json();
    const list = Array.isArray(payload)
      ? payload
      : payload && typeof payload === 'object' && Array.isArray((payload as { songs?: unknown[] }).songs)
        ? (payload as { songs: unknown[] }).songs
        : [];

    const valid: Song[] = [];
    const seen = new Set<string>();
    for (const raw of list) {
      if (!raw || typeof raw !== 'object') continue;
      const item = raw as Record<string, unknown>;
      const rawId = String(item.id ?? item.videoId ?? '').trim();
      if (!VIDEO_ID_PATTERN.test(rawId) || seen.has(rawId)) continue;
      seen.add(rawId);

      const title = typeof item.title === 'string' && item.title.trim() ? item.title.trim() : 'Untitled Track';
      const artist =
        typeof item.artist === 'string' && item.artist.trim() ? item.artist.trim() : 'EchoGlass Artist';
      const album = typeof item.album === 'string' && item.album.trim() ? item.album.trim() : undefined;
      const duration =
        typeof item.duration === 'number' && Number.isFinite(item.duration) && item.duration > 0
          ? Math.round(item.duration)
          : 200;
      const thumb = safeImageUrl(
        typeof item.thumbnail === 'string' ? item.thumbnail : undefined,
        `https://i.ytimg.com/vi/${rawId}/hqdefault.jpg`
      );

      valid.push({
        id: rawId,
        title,
        artist,
        album,
        section: 'new_releases',
        duration,
        thumbnail: thumb,
        fallbackCover: CATEGORY_COVERS.new_releases,
      });
    }
    return valid;
  } catch {
    return [];
  }
}

function searchSongsInList(songs: Song[], query: string): Song[] {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return songs;
  return songs.filter((song) => {
    const haystack = `${song.title} ${song.artist} ${song.album ?? ''} ${song.section}`.toLowerCase();
    return tokens.every((t) => haystack.includes(t));
  });
}

async function fetchInnerTubeSectionSearch(
  key: SectionKey,
  query: string,
  limit = 10,
  onError?: (reason: string) => void
): Promise<Song[]> {
  try {
    const data = await callYtMusicProxy({
      action: 'search',
      query,
      params: SONG_SEARCH_FILTER_PARAMS,
    });
    const songs = collectSongsFromInnerTube(data, key, CATEGORY_COVERS[key], limit);
    if (songs.length === 0) onError?.('Empty response');
    return songs;
  } catch (err) {
    onError?.(formatFallbackError(err));
    return [];
  }
}

async function fetchInnerTubeBrowseSection(
  key: SectionKey,
  browseId: string,
  fallbackSearchQuery: string,
  limit = 10,
  onError?: (reason: string) => void
): Promise<Song[]> {
  try {
    const data = await callYtMusicProxy({ action: 'browse', browseId });
    const parsed = collectSongsFromInnerTube(data, key, CATEGORY_COVERS[key], limit);
    if (parsed.length >= 3) return parsed;
  } catch (err) {
    onError?.(formatFallbackError(err));
  }
  return fetchInnerTubeSectionSearch(key, fallbackSearchQuery, limit, onError);
}

/**
 * Searches songs via YouTube Music InnerTube proxy with 1-hour localStorage caching.
 * Automatically falls back to: GitHub songs.json -> cached songs -> YouTube Data API (key rotation) -> built-in catalog.
 */
export async function searchWithYouTubeMusic(query: string): Promise<YTMusicSearchResult> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { songs: [], source: 'ytmusic', usedFallback: false };
  }

  // Always let direct YouTube links or 11-char IDs play instantly
  const directId = extractYouTubeVideoId(trimmed);
  if (directId) {
    const existing = ALL_CATALOG_SONGS.find((song) => song.id === directId);
    if (existing) {
      return { songs: [existing], source: 'catalog', usedFallback: false };
    }
    return {
      songs: [
        {
          id: directId,
          title: `YouTube Track (${directId})`,
          artist: 'YouTube Stream',
          section: 'search',
          duration: 210,
          thumbnail: `https://i.ytimg.com/vi/${directId}/hqdefault.jpg`,
          fallbackCover: CATEGORY_COVERS.trending,
        },
      ],
      source: 'ytmusic',
      usedFallback: false,
      note: 'Direct YouTube link ready to play',
    };
  }

  const normalized = trimmed.toLowerCase();
  const cached = getSearchCacheEntry(normalized);
  if (cached && Date.now() - cached.timestamp < SEARCH_CACHE_TTL_MS) {
    return {
      songs: cached.data,
      source: 'cache',
      usedFallback: false,
    };
  }

  // Primary: InnerTube search filtered for songs via /api/ytmusic
  try {
    const data = await callYtMusicProxy({
      action: 'search',
      query: trimmed,
      params: SONG_SEARCH_FILTER_PARAMS,
    });
    const songs = collectSongsFromInnerTube(data, 'search', CATEGORY_COVERS.trending, 20);
    if (songs.length > 0) {
      setSearchCacheEntry(normalized, songs);
      return {
        songs,
        source: 'ytmusic',
        usedFallback: false,
      };
    }
  } catch {
    // Proceed to fallback chain
  }

  // Fallback (a): GitHub songs.json
  const githubSongs = await fetchGitHubFallbackSongs();
  const githubMatches = searchSongsInList(githubSongs, trimmed);
  if (githubMatches.length > 0) {
    return {
      songs: githubMatches,
      source: 'github',
      usedFallback: true,
      note: 'Showing saved songs',
    };
  }

  // Fallback (b): localStorage cached songs (exact query stale cache or matching across cached home/search)
  if (cached && cached.data.length > 0) {
    return {
      songs: cached.data,
      source: 'cache',
      usedFallback: true,
      note: 'Showing saved songs',
    };
  }

  const homeCached = getHomeCacheEntry();
  if (homeCached) {
    const pooled = homeCached.data.flatMap((sec) => sec.songs);
    const homeMatches = searchSongsInList(pooled, trimmed);
    if (homeMatches.length > 0) {
      return {
        songs: homeMatches,
        source: 'cache',
        usedFallback: true,
        note: 'Showing saved songs',
      };
    }
  }

  // Fallback (c): YouTube Data API search with API keys rotation
  if (getYouTubeApiKeys().length > 0) {
    const ytRes = await searchYouTubeSongs(trimmed);
    if (ytRes.source === 'youtube' && ytRes.songs.length > 0) {
      setSearchCacheEntry(normalized, ytRes.songs);
      return {
        songs: ytRes.songs,
        source: 'youtube',
        usedFallback: true,
        note: 'Showing saved songs',
      };
    }
  }

  // Fallback (d): Built-in catalog (never blank screen)
  const localMatches = searchSongsInList(ALL_CATALOG_SONGS, trimmed);
  return {
    songs: localMatches.length > 0 ? localMatches : ALL_CATALOG_SONGS.slice(0, 12),
    source: 'catalog',
    usedFallback: true,
    note: 'Showing saved songs',
  };
}

/**
 * Loads Home sections from YouTube Music InnerTube (browse + category searches) with 3-hour caching.
 * Automatically falls back to: GitHub songs.json -> cached Home -> YouTube Data API (key rotation) -> built-in catalog.
 */
export async function fetchHomeSectionsFromYTMusic(
  forceRefresh = false
): Promise<YTMusicHomeResult> {
  if (!forceRefresh) {
    const cached = getHomeCacheEntry();
    if (cached && Date.now() - cached.timestamp < HOME_CACHE_TTL_MS) {
      return {
        sections: cached.data,
        source: 'cache',
        usedFallback: false,
      };
    }
  }

  let lastError = '';
  const recordError = (reason: string) => {
    if (!lastError && reason) lastError = reason;
  };

  const [newReleases, trending, haryanvi, punjabi, hindi, phonk] = await Promise.all([
    fetchInnerTubeBrowseSection('new_releases', 'FEmusic_new_releases', 'new Hindi Punjabi English songs', 10, recordError),
    fetchInnerTubeBrowseSection('trending', 'FEmusic_charts', 'trending songs India', 10, recordError),
    fetchInnerTubeSectionSearch('haryanvi', 'latest Haryanvi song', 10, recordError),
    fetchInnerTubeSectionSearch('punjabi', 'new Punjabi song', 10, recordError),
    fetchInnerTubeSectionSearch('bollywood', 'latest Hindi song', 10, recordError),
    fetchInnerTubeSectionSearch('phonk', 'phonk', 10, recordError),
  ]);

  const englishFallback = CATALOG_SECTIONS.find((s) => s.key === 'english');
  const liveSections: CatalogSection[] = [];

  if (newReleases.length > 0) {
    liveSections.push({
      key: 'new_releases',
      title: 'New Releases',
      subtitle: 'Fresh songs just dropped on YouTube Music',
      songs: newReleases,
    });
  }
  if (trending.length > 0) {
    liveSections.push({
      key: 'trending',
      title: 'Trending in India',
      subtitle: 'Most replayed tracks across India right now',
      songs: trending,
    });
  }
  if (haryanvi.length > 0) {
    liveSections.push({
      key: 'haryanvi',
      title: 'Haryanvi Hits',
      subtitle: 'Latest Desi basslines and viral anthems',
      songs: haryanvi,
    });
  }
  if (punjabi.length > 0) {
    liveSections.push({
      key: 'punjabi',
      title: 'Punjabi Hits',
      subtitle: 'New Punjabi songs topping the charts',
      songs: punjabi,
    });
  }
  if (hindi.length > 0) {
    liveSections.push({
      key: 'bollywood',
      title: 'Latest Hindi',
      subtitle: 'Fresh Bollywood and Hindi chart favorites',
      songs: hindi,
    });
  }
  if (phonk.length > 0) {
    liveSections.push({
      key: 'phonk',
      title: 'Phonk',
      subtitle: 'Heavy drift beats and high-octane bass',
      songs: phonk,
    });
  }

  if (liveSections.length > 0) {
    if (englishFallback) {
      liveSections.push(englishFallback);
    }
    setHomeCacheEntry(liveSections);
    return {
      sections: liveSections,
      source: 'ytmusic',
      usedFallback: false,
    };
  }

  const fallbackNote = lastError
    ? `Showing saved songs · ${lastError}`
    : 'Showing saved songs';

  // Fallback (a): GitHub songs.json for Latest Songs
  const githubSongs = await fetchGitHubFallbackSongs();
  const staleCache = getHomeCacheEntry();

  if (githubSongs.length > 0) {
    const baseSections = staleCache?.data ?? CATALOG_SECTIONS;
    const withoutNew = baseSections.filter((s) => s.key !== 'new_releases');
    const combined: CatalogSection[] = [
      {
        key: 'new_releases',
        title: 'New Releases',
        subtitle: 'Latest saved songs',
        songs: githubSongs,
      },
      ...withoutNew,
    ];
    return {
      sections: combined,
      source: 'github',
      usedFallback: true,
      note: fallbackNote,
    };
  }

  // Fallback (b): Cached Home from localStorage (even if expired)
  if (staleCache && staleCache.data.length > 0) {
    return {
      sections: staleCache.data,
      source: 'cache',
      usedFallback: true,
      note: fallbackNote,
    };
  }

  // Fallback (c): YouTube Data API with API keys rotation
  if (getYouTubeApiKeys().length > 0) {
    const ytHome = await fetchHomeSectionsFromYouTube();
    if (ytHome && ytHome.sections.length > 0) {
      setHomeCacheEntry(ytHome.sections);
      return {
        sections: ytHome.sections,
        source: 'youtube',
        usedFallback: true,
        note: fallbackNote,
      };
    }
  }

  // Fallback (d): Built-in catalog (never blank screen)
  return {
    sections: CATALOG_SECTIONS,
    source: 'catalog',
    usedFallback: true,
    note: fallbackNote,
  };
}
