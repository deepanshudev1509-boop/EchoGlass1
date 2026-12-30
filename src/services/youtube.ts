import {
  CATEGORY_COVERS,
  getYouTubeApiKeys,
  parseYouTubeApiKeys,
} from '../config';
import { ALL_CATALOG_SONGS } from '../data/catalog';
import type { CatalogSection, SectionKey, Song } from '../types';

export interface SearchResponse {
  songs: Song[];
  source: 'youtube' | 'catalog';
  note?: string;
}

export interface KeyTestResult {
  ok: boolean;
  message: string;
  count?: number;
}

interface YouTubeSearchItem {
  id?: { videoId?: string };
  snippet?: {
    title?: string;
    channelTitle?: string;
    thumbnails?: {
      high?: { url?: string };
      medium?: { url?: string };
      default?: { url?: string };
    };
  };
}

/** Extracts an 11-character YouTube video ID from common URL formats or raw ID. */
export function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;

  try {
    const url = new URL(trimmed);
    if (url.hostname.includes('youtu.be')) {
      const id = url.pathname.replace('/', '').slice(0, 11);
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    const v = url.searchParams.get('v');
    if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
    const match = url.pathname.match(/\/(?:embed|shorts|live)\/([a-zA-Z0-9_-]{11})/);
    if (match) return match[1];
  } catch {
    return null;
  }
  return null;
}

function parseIsoDuration(iso: string): number {
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 180;
  const hours = Number(match[1] ?? 0);
  const mins = Number(match[2] ?? 0);
  const secs = Number(match[3] ?? 0);
  return hours * 3600 + mins * 60 + secs;
}

function decodeHtml(text: string): string {
  const txt = document.createElement('textarea');
  txt.innerHTML = text;
  return txt.value;
}

function searchLocalCatalog(query: string): Song[] {
  const q = query.trim().toLowerCase();
  if (!q) return ALL_CATALOG_SONGS;

  const tokens = q.split(/\s+/).filter(Boolean);
  return ALL_CATALOG_SONGS.filter((song) => {
    const haystack = `${song.title} ${song.artist} ${song.section}`.toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });
}

async function extractYouTubeErrorMessage(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as {
      error?: { message?: string; status?: string };
    };
    const msg = body?.error?.message?.trim();
    if (msg) return msg;
  } catch {
    // Ignore non-JSON bodies
  }
  return `YouTube API error (HTTP ${res.status})`;
}

let keyRotationOffset = 0;

function isRotatableApiError(status: number, message: string): boolean {
  if (status === 403 || status === 429 || status === 400) return true;
  const lower = message.toLowerCase();
  return (
    lower.includes('quota') ||
    lower.includes('limit') ||
    lower.includes('api key') ||
    lower.includes('rate') ||
    lower.includes('expired')
  );
}

async function fetchYouTubeVideos(
  query: string,
  apiKey: string,
  maxResults: number,
  section: SectionKey | 'search',
  fallbackCover: string
): Promise<{ songs: Song[]; error?: string; status?: number }> {
  const searchUrl = new URL('https://www.googleapis.com/youtube/v3/search');
  searchUrl.searchParams.set('part', 'snippet');
  searchUrl.searchParams.set('type', 'video');
  searchUrl.searchParams.set('videoCategoryId', '10'); // Music
  searchUrl.searchParams.set('maxResults', String(maxResults));
  searchUrl.searchParams.set('q', query);
  searchUrl.searchParams.set('key', apiKey);

  const res = await fetch(searchUrl.toString());
  if (!res.ok) {
    const errorMsg = await extractYouTubeErrorMessage(res);
    return { songs: [], error: errorMsg, status: res.status };
  }

  const data = (await res.json()) as { items?: YouTubeSearchItem[] };
  const items = data.items ?? [];

  const videoIds = items.map((item) => item.id?.videoId).filter(Boolean) as string[];
  const durations: Record<string, number> = {};

  if (videoIds.length > 0) {
    try {
      const detailsUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
      detailsUrl.searchParams.set('part', 'contentDetails');
      detailsUrl.searchParams.set('id', videoIds.join(','));
      detailsUrl.searchParams.set('key', apiKey);
      const detailsRes = await fetch(detailsUrl.toString());
      if (detailsRes.ok) {
        const detailsData = (await detailsRes.json()) as {
          items?: Array<{ id?: string; contentDetails?: { duration?: string } }>;
        };
        for (const item of detailsData.items ?? []) {
          if (item.id && item.contentDetails?.duration) {
            durations[item.id] = parseIsoDuration(item.contentDetails.duration);
          }
        }
      }
    } catch {
      // Duration fetch is optional; keep default durations if it fails
    }
  }

  const songs: Song[] = items
    .filter((item) => Boolean(item.id?.videoId))
    .map((item) => {
      const id = item.id!.videoId!;
      const thumb =
        item.snippet?.thumbnails?.high?.url ||
        item.snippet?.thumbnails?.medium?.url ||
        item.snippet?.thumbnails?.default?.url ||
        `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

      return {
        id,
        title: decodeHtml(item.snippet?.title ?? 'Untitled Track'),
        artist: decodeHtml(
          (item.snippet?.channelTitle ?? 'YouTube Artist').replace(/\s*-\s*Topic$/i, '')
        ),
        section,
        duration: durations[id] ?? 200,
        thumbnail: thumb,
        fallbackCover,
      };
    });

  return { songs };
}

async function fetchYouTubeVideosWithRotation(
  query: string,
  keys: string[],
  maxResults: number,
  section: SectionKey | 'search',
  fallbackCover: string
): Promise<{ songs: Song[]; error?: string }> {
  if (keys.length === 0) {
    return { songs: [], error: 'No YouTube API key configured.' };
  }

  let lastError = 'YouTube API request failed.';
  const start = keyRotationOffset % keys.length;

  for (let i = 0; i < keys.length; i++) {
    const idx = (start + i) % keys.length;
    const key = keys[idx];
    try {
      const result = await fetchYouTubeVideos(query, key, maxResults, section, fallbackCover);
      if (!result.error) {
        keyRotationOffset = idx;
        return { songs: result.songs };
      }
      lastError = result.error;
      if (isRotatableApiError(result.status ?? 0, result.error)) {
        keyRotationOffset = (idx + 1) % keys.length;
        continue;
      }
      return { songs: [], error: result.error };
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Network error calling YouTube API.';
    }
  }

  return { songs: [], error: lastError };
}

/** Tests one or multiple comma-separated YouTube Data API keys with a lightweight query. */
export async function testYouTubeApiKey(rawKey: string): Promise<KeyTestResult> {
  const keys = parseYouTubeApiKeys(rawKey);
  if (keys.length === 0) {
    return { ok: false, message: 'Please enter a YouTube API key first.' };
  }

  try {
    const result = await fetchYouTubeVideosWithRotation(
      'trending song',
      keys,
      5,
      'search',
      CATEGORY_COVERS.trending
    );
    if (result.error) {
      return { ok: false, message: result.error };
    }
    if (result.songs.length === 0) {
      return { ok: false, message: 'Key responded, but no songs were returned.' };
    }
    return {
      ok: true,
      message:
        keys.length > 1
          ? `Key Working - Songs Loaded (${keys.length} keys ready)`
          : 'Key Working - Songs Loaded',
      count: result.songs.length,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error while testing key.';
    return { ok: false, message: msg };
  }
}

const HOME_SECTION_QUERIES: Array<{
  key: SectionKey;
  title: string;
  subtitle: string;
  query: string;
}> = [
  {
    key: 'trending',
    title: 'Trending Now',
    subtitle: 'Most replayed tracks across India and worldwide',
    query: 'trending songs official music video',
  },
  {
    key: 'bollywood',
    title: 'Bollywood Hits',
    subtitle: 'Modern anthems and timeless Hindi favorites',
    query: 'bollywood hit songs official video',
  },
  {
    key: 'haryanvi',
    title: 'Haryanvi Hits',
    subtitle: 'High-energy Desi basslines and viral anthems',
    query: 'latest haryanvi hit songs official',
  },
  {
    key: 'punjabi',
    title: 'Punjabi Hits',
    subtitle: 'Fresh drops from Chandigarh to Toronto',
    query: 'punjabi hit songs official music video',
  },
  {
    key: 'english',
    title: 'English Hits',
    subtitle: 'Global pop, late-night R&B, and chart leaders',
    query: 'top english pop songs official video',
  },
];

/** Fetches all 5 Home sections live from YouTube using saved/configured API keys with rotation. */
export async function fetchHomeSectionsFromYouTube(
  overrideKey?: string
): Promise<{ sections: CatalogSection[]; error?: string } | null> {
  const keys = getYouTubeApiKeys(overrideKey);
  if (keys.length === 0) return null;

  try {
    const results = await Promise.all(
      HOME_SECTION_QUERIES.map(async (meta) => {
        const res = await fetchYouTubeVideosWithRotation(
          meta.query,
          keys,
          6,
          meta.key,
          CATEGORY_COVERS[meta.key]
        );
        return { meta, ...res };
      })
    );

    const firstError = results.find((r) => r.error)?.error;
    const validSections: CatalogSection[] = results
      .filter((r) => r.songs.length > 0)
      .map((r) => ({
        key: r.meta.key,
        title: r.meta.title,
        subtitle: r.meta.subtitle,
        songs: r.songs,
      }));

    if (validSections.length === 0) {
      return { sections: [], error: firstError || 'No songs loaded from YouTube.' };
    }

    return { sections: validSections, error: firstError };
  } catch (err) {
    return {
      sections: [],
      error: err instanceof Error ? err.message : 'Unable to reach YouTube API.',
    };
  }
}

export async function searchYouTubeSongs(query: string): Promise<SearchResponse> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { songs: ALL_CATALOG_SONGS, source: 'catalog' };
  }

  // Allow pasting any direct YouTube URL or 11-char ID to play immediately
  const directId = extractYouTubeVideoId(trimmed);
  if (directId) {
    const existing = ALL_CATALOG_SONGS.find((song) => song.id === directId);
    if (existing) {
      return { songs: [existing], source: 'catalog' };
    }
    const directSong: Song = {
      id: directId,
      title: `YouTube Track (${directId})`,
      artist: 'YouTube Stream',
      section: 'search',
      duration: 210,
      thumbnail: `https://i.ytimg.com/vi/${directId}/hqdefault.jpg`,
      fallbackCover: CATEGORY_COVERS.trending,
    };
    return {
      songs: [directSong],
      source: 'youtube',
      note: 'Direct YouTube link ready to play',
    };
  }

  const keys = getYouTubeApiKeys();
  if (keys.length === 0) {
    return {
      songs: searchLocalCatalog(trimmed),
      source: 'catalog',
      note: 'Showing saved songs',
    };
  }

  try {
    const res = await fetchYouTubeVideosWithRotation(
      trimmed,
      keys,
      15,
      'search',
      CATEGORY_COVERS.trending
    );
    if (res.error) {
      return {
        songs: searchLocalCatalog(trimmed),
        source: 'catalog',
        note: 'Showing saved songs',
      };
    }
    return { songs: res.songs, source: 'youtube' };
  } catch {
    return {
      songs: searchLocalCatalog(trimmed),
      source: 'catalog',
      note: 'Showing saved songs',
    };
  }
}
