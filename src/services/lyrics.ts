import type { LyricLine, LyricsResult, Song } from '../types';

const lyricsCache = new Map<string, LyricsResult>();

function parseLrc(lrcText: string): LyricLine[] {
  const lines: LyricLine[] = [];
  const regex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\](.*)/;

  for (const rawLine of lrcText.split(/\r?\n/)) {
    const match = rawLine.match(regex);
    if (!match) continue;
    const mins = Number(match[1]);
    const secs = Number(match[2]);
    const msRaw = match[3] ?? '0';
    const ms = Number(msRaw.padEnd(3, '0').slice(0, 3));
    const text = match[4].trim();
    if (!text) continue;
    lines.push({
      time: mins * 60 + secs + ms / 1000,
      text,
    });
  }

  return lines.sort((a, b) => a.time - b.time);
}

function cleanArtist(artist: string): string {
  return artist.split(',')[0].replace(/\s*-\s*Topic$/i, '').trim();
}

export async function fetchLyricsForSong(song: Song): Promise<LyricsResult> {
  if (lyricsCache.has(song.id)) {
    return lyricsCache.get(song.id)!;
  }

  const primaryArtist = cleanArtist(song.artist);
  const title = song.title.replace(/\([^)]*\)/g, '').trim();

  try {
    const url = new URL('https://lrclib.net/api/get');
    url.searchParams.set('track_name', title);
    url.searchParams.set('artist_name', primaryArtist);

    const res = await fetch(url.toString());
    if (res.ok) {
      const data = (await res.json()) as {
        syncedLyrics?: string | null;
        plainLyrics?: string | null;
      };
      const synced = data.syncedLyrics ? parseLrc(data.syncedLyrics) : [];
      const plain = data.plainLyrics?.trim() || null;

      if (synced.length > 0 || plain) {
        const result: LyricsResult = { synced, plain, source: 'lrclib' };
        lyricsCache.set(song.id, result);
        return result;
      }
    }

    // Fallback search endpoint for looser artist/title matching
    const searchUrl = new URL('https://lrclib.net/api/search');
    searchUrl.searchParams.set('q', `${title} ${primaryArtist}`);
    const searchRes = await fetch(searchUrl.toString());
    if (searchRes.ok) {
      const list = (await searchRes.json()) as Array<{
        syncedLyrics?: string | null;
        plainLyrics?: string | null;
      }>;
      const best =
        list.find((item) => Boolean(item.syncedLyrics)) ||
        list.find((item) => Boolean(item.plainLyrics));
      if (best) {
        const synced = best.syncedLyrics ? parseLrc(best.syncedLyrics) : [];
        const plain = best.plainLyrics?.trim() || null;
        if (synced.length > 0 || plain) {
          const result: LyricsResult = { synced, plain, source: 'lrclib' };
          lyricsCache.set(song.id, result);
          return result;
        }
      }
    }
  } catch {
    // Return graceful empty result if network/CORS prevents fetching
  }

  const empty: LyricsResult = { synced: [], plain: null, source: 'none' };
  lyricsCache.set(song.id, empty);
  return empty;
}
