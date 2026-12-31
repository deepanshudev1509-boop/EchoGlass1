/// <reference types="node" />

interface DownloadRequest {
  method?: string;
  url?: string;
  query?: Record<string, unknown>;
  headers?: Record<string, string | string[] | undefined>;
}

interface DownloadResponse {
  status: (code: number) => DownloadResponse;
  json: (payload: unknown) => unknown;
  setHeader: (name: string, value: string) => unknown;
  write?: (chunk: Buffer) => unknown;
  flushHeaders?: () => void;
  send?: (chunk: Buffer) => unknown;
  end?: (chunk?: Buffer | string) => unknown;
}

const ALLOWED_CORS_ORIGINS = new Set([
  'capacitor://localhost',
  'https://localhost',
  'http://localhost',
  'ionic://localhost',
]);

const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const MAX_AUDIO_BYTES = 25 * 1024 * 1024; // 25 MB safety cap
const RANGE_CHUNK_BYTES = 1024 * 1024; // 1 MB chunks avoid YouTube un-ranged throttling
const UPSTREAM_TIMEOUT_MS = 10000;

const ANDROID_VR_UA =
  'com.google.android.apps.youtube.vr.oculus/1.56.21 (Linux; U; Android 12; en_US; Quest 3; Build/SQ3A.220605.009.A1; Cronet/107.0.5284.2)';

const FALLBACK_PIPED_INSTANCES = [
  'https://api.piped.private.coffee',
  'https://pipedapi.leptons.xyz',
  'https://pipedapi.reallyaweso.me',
];

function getHeader(req: DownloadRequest, name: string): string {
  const headers = req.headers;
  if (!headers) return '';
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) {
      return Array.isArray(v) ? String(v[0] ?? '') : String(v ?? '');
    }
  }
  return '';
}

function resolveAllowedOrigin(req: DownloadRequest): string | null {
  const origin = getHeader(req, 'origin').trim();
  if (!origin) return null;
  if (ALLOWED_CORS_ORIGINS.has(origin)) return origin;
  if (/^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin)) return origin;
  return null;
}

function isSafeExternalHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '169.254.169.254' ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

interface AudioStreamCandidate {
  url?: string;
  mimeType?: string;
  bitrate?: number;
  contentLength?: string | number;
  itag?: number;
}

interface ResolvedStream {
  url: string;
  mimeType: string;
  contentLength: number;
  userAgent: string;
  useRangeChunks: boolean;
}

function pickAudioStream(
  streams: AudioStreamCandidate[],
  quality: 'normal' | 'high'
): AudioStreamCandidate | null {
  const usable = streams.filter(
    (s) =>
      typeof s.url === 'string' &&
      isSafeExternalHttpsUrl(s.url) &&
      typeof s.mimeType === 'string' &&
      (s.mimeType.includes('audio/mp4') ||
        s.mimeType.includes('audio/m4a') ||
        s.mimeType.includes('audio/webm') ||
        s.mimeType.includes('audio/mpeg'))
  );
  if (usable.length === 0) return null;

  // Prefer m4a/mp4 (itag 140 / 139) for best Android & iOS offline compatibility
  const m4a = usable.filter((s) => s.mimeType?.includes('mp4') || s.mimeType?.includes('m4a'));
  const pool = m4a.length > 0 ? m4a : usable;
  const sorted = [...pool].sort((a, b) => (a.bitrate || 0) - (b.bitrate || 0));

  if (quality === 'high') {
    return sorted[sorted.length - 1];
  }
  const target = sorted.find((s) => (s.bitrate || 0) >= 96000 && (s.bitrate || 0) <= 145000);
  return target ?? sorted[0];
}

function extractQueryParams(req: DownloadRequest): { videoId: string; quality: 'normal' | 'high' } {
  let videoId = '';
  let qualityRaw = '';

  if (req.query) {
    const v = req.query.videoId;
    const q = req.query.quality;
    videoId = Array.isArray(v) ? String(v[0] ?? '') : String(v ?? '');
    qualityRaw = Array.isArray(q) ? String(q[0] ?? '') : String(q ?? '');
  }
  if (!videoId && req.url) {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      videoId = parsed.searchParams.get('videoId') || '';
      qualityRaw = parsed.searchParams.get('quality') || '';
    } catch {
      // ignore
    }
  }
  return {
    videoId: videoId.trim(),
    quality: qualityRaw === 'high' ? 'high' : 'normal',
  };
}

async function resolveFromCustomProxy(
  videoId: string,
  quality: 'normal' | 'high'
): Promise<ResolvedStream | null> {
  const customBase = (process.env.AUDIO_STREAM_PROXY_URL || '').trim();
  if (!customBase || !isSafeExternalHttpsUrl(customBase)) return null;

  const base = customBase.replace(/\/+$/, '');
  const targets = [
    `${base}/streams/${encodeURIComponent(videoId)}`,
    `${base}?videoId=${encodeURIComponent(videoId)}&quality=${encodeURIComponent(quality)}`,
  ];

  for (const target of targets) {
    try {
      const res = await fetch(target, {
        headers: { Accept: 'application/json, audio/*' },
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });
      if (!res.ok) continue;

      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct.startsWith('audio/')) {
        return {
          url: target,
          mimeType: ct.split(';')[0] || 'audio/mp4',
          contentLength: Number(res.headers.get('content-length') || '0'),
          userAgent: ANDROID_VR_UA,
          useRangeChunks: false,
        };
      }
      if (!ct.includes('json')) continue;

      const data = (await res.json()) as {
        url?: string;
        mimeType?: string;
        audioStreams?: AudioStreamCandidate[];
      };

      if (typeof data.url === 'string' && isSafeExternalHttpsUrl(data.url)) {
        return {
          url: data.url,
          mimeType: (data.mimeType || 'audio/mp4').split(';')[0],
          contentLength: 0,
          userAgent: ANDROID_VR_UA,
          useRangeChunks: false,
        };
      }

      const picked = pickAudioStream(data.audioStreams || [], quality);
      if (picked?.url) {
        return {
          url: picked.url,
          mimeType: (picked.mimeType || 'audio/mp4').split(';')[0],
          contentLength: Number(picked.contentLength || '0'),
          userAgent: ANDROID_VR_UA,
          useRangeChunks: false,
        };
      }
    } catch {
      // Try next pattern
    }
  }
  return null;
}

async function resolveFromInnerTube(
  videoId: string,
  quality: 'normal' | 'high'
): Promise<{ stream: ResolvedStream | null; botBlocked: boolean }> {
  let botBlocked = false;
  const regions = ['US', 'IN'];

  for (const gl of regions) {
    try {
      const res = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': ANDROID_VR_UA,
        },
        body: JSON.stringify({
          videoId,
          context: {
            client: {
              clientName: 'ANDROID_VR',
              clientVersion: '1.56.21',
              deviceMake: 'Oculus',
              deviceModel: 'Quest 3',
              osName: 'Android',
              osVersion: '12',
              androidSdkVersion: 32,
              hl: 'en',
              gl,
            },
          },
          contentCheckOk: true,
          racyCheckOk: true,
        }),
        signal: AbortSignal.timeout(7000),
      });

      if (!res.ok) continue;
      const data = (await res.json()) as {
        playabilityStatus?: { status?: string; reason?: string };
        streamingData?: { adaptiveFormats?: AudioStreamCandidate[] };
      };

      const status = data?.playabilityStatus?.status || '';
      const reason = data?.playabilityStatus?.reason || '';
      if (status === 'LOGIN_REQUIRED' || /bot/i.test(reason)) {
        botBlocked = true;
        break;
      }

      const formats = (data?.streamingData?.adaptiveFormats || []).filter(
        (f) => typeof f.mimeType === 'string' && f.mimeType.startsWith('audio/') && f.url
      );
      const picked = pickAudioStream(formats, quality);
      if (picked?.url) {
        return {
          stream: {
            url: picked.url,
            mimeType: (picked.mimeType || 'audio/mp4').split(';')[0],
            contentLength: Number(picked.contentLength || '0'),
            userAgent: ANDROID_VR_UA,
            useRangeChunks: true,
          },
          botBlocked: false,
        };
      }
    } catch {
      // Try next region
    }
  }

  return { stream: null, botBlocked };
}

async function resolveFromPiped(
  videoId: string,
  quality: 'normal' | 'high'
): Promise<ResolvedStream | null> {
  for (const instance of FALLBACK_PIPED_INSTANCES) {
    try {
      const res = await fetch(`${instance}/streams/${encodeURIComponent(videoId)}`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(4500),
      });
      if (!res.ok) continue;
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('json')) continue;
      const data = (await res.json()) as { audioStreams?: AudioStreamCandidate[] };
      const picked = pickAudioStream(data.audioStreams || [], quality);
      if (picked?.url) {
        return {
          url: picked.url,
          mimeType: (picked.mimeType || 'audio/mp4').split(';')[0],
          contentLength: Number(picked.contentLength || '0'),
          userAgent: ANDROID_VR_UA,
          useRangeChunks: false,
        };
      }
    } catch {
      // Continue quickly to next instance
    }
  }
  return null;
}

async function streamWithRangeChunks(
  resolved: ResolvedStream,
  res: DownloadResponse
): Promise<void> {
  // Probe first chunk to confirm stream is downloadable & learn exact total byte length
  const firstEnd =
    resolved.contentLength > 0
      ? Math.min(RANGE_CHUNK_BYTES - 1, resolved.contentLength - 1)
      : RANGE_CHUNK_BYTES - 1;

  const firstRes = await fetch(resolved.url, {
    headers: {
      'User-Agent': resolved.userAgent,
      Range: `bytes=0-${firstEnd}`,
    },
    signal: AbortSignal.timeout(10000),
  });

  if (!firstRes.ok && firstRes.status !== 206) {
    res.status(502).json({ error: 'Audio stream rejected by upstream.', code: 'STREAM_ERROR' });
    return;
  }

  let totalBytes = resolved.contentLength;
  const contentRange = firstRes.headers.get('content-range') || '';
  const match = contentRange.match(/\/(\d+)$/);
  if (match) {
    totalBytes = Number(match[1]);
  } else if (totalBytes <= 0) {
    totalBytes = Number(firstRes.headers.get('content-length') || '0');
  }

  if (totalBytes > MAX_AUDIO_BYTES) {
    res.status(413).json({
      error: 'Audio file is too large for offline storage.',
      code: 'TOO_LARGE',
    });
    return;
  }

  const firstChunk = Buffer.from(await firstRes.arrayBuffer());
  if (firstChunk.byteLength === 0) {
    res.status(502).json({ error: 'Empty audio stream received.', code: 'STREAM_ERROR' });
    return;
  }

  const mimeType = (firstRes.headers.get('content-type') || resolved.mimeType || 'audio/mp4').split(
    ';'
  )[0];

  const canStream = typeof res.write === 'function' && typeof res.end === 'function';
  if (canStream) {
    res.status(200);
    res.setHeader('Content-Type', mimeType);
    if (totalBytes > 0) {
      res.setHeader('Content-Length', String(totalBytes));
    }
    res.flushHeaders?.();
    res.write?.(firstChunk);
  }

  const collected: Buffer[] = canStream ? [] : [firstChunk];
  let downloaded = firstChunk.byteLength;

  if (firstRes.status === 206 && (totalBytes === 0 || downloaded < totalBytes)) {
    while (totalBytes === 0 || downloaded < totalBytes) {
      const end =
        totalBytes > 0
          ? Math.min(downloaded + RANGE_CHUNK_BYTES - 1, totalBytes - 1)
          : downloaded + RANGE_CHUNK_BYTES - 1;
      const chunkRes = await fetch(resolved.url, {
        headers: {
          'User-Agent': resolved.userAgent,
          Range: `bytes=${downloaded}-${end}`,
        },
        signal: AbortSignal.timeout(12000),
      });
      if (!chunkRes.ok && chunkRes.status !== 206) break;
      const chunkBuf = Buffer.from(await chunkRes.arrayBuffer());
      if (chunkBuf.byteLength === 0) break;

      downloaded += chunkBuf.byteLength;
      if (downloaded > MAX_AUDIO_BYTES) break;

      if (canStream) {
        res.write?.(chunkBuf);
      } else {
        collected.push(chunkBuf);
      }
      if (chunkBuf.byteLength < RANGE_CHUNK_BYTES && totalBytes === 0) break;
    }
  }

  if (canStream) {
    res.end?.();
    return;
  }

  const full = Buffer.concat(collected);
  res.setHeader('Content-Type', mimeType);
  res.setHeader('Content-Length', String(full.byteLength));
  if (typeof res.send === 'function') {
    res.status(200).send?.(full);
    return;
  }
  res.status(200).end?.(full);
}

export default async function handler(req: DownloadRequest, res: DownloadResponse) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Vary', 'Origin');

  const allowedOrigin = resolveAllowedOrigin(req);
  if (allowedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Type');
    res.setHeader('Access-Control-Max-Age', '86400');
  }

  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'GET, OPTIONS');
    if (typeof res.end === 'function') {
      res.status(204).end?.();
      return;
    }
    res.status(204).json({});
    return;
  }

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET, OPTIONS');
    res.status(405).json({ error: 'Method not allowed. Use GET.', code: 'METHOD_NOT_ALLOWED' });
    return;
  }

  const { videoId, quality } = extractQueryParams(req);
  if (!VIDEO_ID_PATTERN.test(videoId)) {
    res.status(400).json({ error: 'Invalid videoId.', code: 'INVALID_ID' });
    return;
  }

  // 1. Optional custom proxy backend (AUDIO_STREAM_PROXY_URL)
  let resolved = await resolveFromCustomProxy(videoId, quality);
  let botBlocked = false;

  // 2. Direct YouTube InnerTube ANDROID_VR resolution (fast, works without Piped)
  if (!resolved) {
    const direct = await resolveFromInnerTube(videoId, quality);
    resolved = direct.stream;
    botBlocked = direct.botBlocked;
  }

  // 3. Public Piped fallback
  if (!resolved) {
    resolved = await resolveFromPiped(videoId, quality);
  }

  if (!resolved) {
    res.status(503).json({
      error: botBlocked
        ? 'YouTube blocked server download for this song. Try again in the Android app or configure AUDIO_STREAM_PROXY_URL.'
        : 'Offline audio stream is temporarily unavailable.',
      code: botBlocked ? 'BOT_BLOCKED' : 'UNAVAILABLE',
    });
    return;
  }

  try {
    if (resolved.useRangeChunks) {
      await streamWithRangeChunks(resolved, res);
      return;
    }

    const audioRes = await fetch(resolved.url, {
      headers: { 'User-Agent': resolved.userAgent },
      signal: AbortSignal.timeout(25000),
    });
    if (!audioRes.ok) {
      res.status(502).json({ error: 'Could not download audio stream.', code: 'STREAM_ERROR' });
      return;
    }

    const contentLength = Number(audioRes.headers.get('content-length') || '0');
    if (contentLength > MAX_AUDIO_BYTES) {
      res.status(413).json({
        error: 'Audio file is too large for offline storage.',
        code: 'TOO_LARGE',
      });
      return;
    }

    const arrayBuffer = await audioRes.arrayBuffer();
    if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > MAX_AUDIO_BYTES) {
      res.status(502).json({ error: 'Invalid audio stream size.', code: 'STREAM_ERROR' });
      return;
    }

    const buffer = Buffer.from(arrayBuffer);
    const mimeType = (audioRes.headers.get('content-type') || resolved.mimeType || 'audio/mp4').split(
      ';'
    )[0];

    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Length', String(buffer.byteLength));
    if (typeof res.send === 'function') {
      res.status(200).send?.(buffer);
      return;
    }
    res.status(200).end?.(buffer);
  } catch {
    res.status(502).json({ error: 'Download failed, please try again.', code: 'STREAM_ERROR' });
  }
}
