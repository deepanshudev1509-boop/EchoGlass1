interface ProxyRequest {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
}

interface ProxyResponse {
  status: (code: number) => ProxyResponse;
  json: (payload: unknown) => unknown;
  setHeader: (name: string, value: string) => unknown;
  end?: (chunk?: string) => unknown;
}

const ALLOWED_CORS_ORIGINS = new Set([
  'capacitor://localhost',
  'https://localhost',
  'http://localhost',
  'ionic://localhost',
]);

function resolveAllowedOrigin(req: ProxyRequest): string | null {
  const raw = req.headers?.origin ?? req.headers?.Origin;
  const origin = Array.isArray(raw) ? raw[0] : raw;
  if (!origin || typeof origin !== 'string') return null;
  const trimmed = origin.trim();
  if (ALLOWED_CORS_ORIGINS.has(trimmed)) return trimmed;
  if (/^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(trimmed)) return trimmed;
  return null;
}

type AllowedAction = 'search' | 'browse';

const INNERTUBE_ENDPOINTS: Record<AllowedAction, string> = {
  search: 'https://music.youtube.com/youtubei/v1/search',
  browse: 'https://music.youtube.com/youtubei/v1/browse',
};

const INNERTUBE_CONTEXT = {
  client: {
    clientName: 'WEB_REMIX',
    clientVersion: '1.20241202.01.00',
    hl: 'en',
    gl: 'IN',
  },
};

const SAFE_PARAMS_PATTERN = /^[A-Za-z0-9+/=_%-]{1,180}$/;
const SAFE_BROWSE_ID_PATTERN =
  /^(FEmusic_[A-Za-z0-9_]{1,48}|VL[A-Za-z0-9_-]{4,80}|MPRE[A-Za-z0-9_-]{4,80}|PL[A-Za-z0-9_-]{4,80}|UC[A-Za-z0-9_-]{4,80})$/;

const UPSTREAM_TIMEOUT_MS = 10000;

function parseBody(raw: unknown): Record<string, unknown> | null {
  if (!raw) return null;
  if (typeof raw === 'string') {
    if (raw.length > 16384) return null;
    try {
      const parsed: unknown = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  return null;
}

export default async function handler(req: ProxyRequest, res: ProxyResponse) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Vary', 'Origin');

  const allowedOrigin = resolveAllowedOrigin(req);
  if (allowedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
    res.setHeader('Access-Control-Max-Age', '86400');
  }

  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'POST, OPTIONS');
    if (typeof res.end === 'function') {
      const out = res.status(204);
      out.end?.();
      return;
    }
    res.status(204).json({});
    return;
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.status(405).json({ error: 'Method not allowed. Use POST.' });
    return;
  }

  const body = parseBody(req.body);
  if (!body) {
    res.status(400).json({ error: 'Invalid JSON request body.' });
    return;
  }

  const action = body.action;
  if (action !== 'search' && action !== 'browse') {
    res.status(400).json({ error: 'Invalid action. Only "search" and "browse" are allowed.' });
    return;
  }

  const upstreamUrl = INNERTUBE_ENDPOINTS[action];
  const upstreamPayload: Record<string, unknown> = {
    context: INNERTUBE_CONTEXT,
  };

  if (action === 'search') {
    const rawQuery = body.query;
    if (typeof rawQuery !== 'string') {
      res.status(400).json({ error: 'Search query must be a string.' });
      return;
    }
    const query = rawQuery.trim();
    if (query.length < 2 || query.length > 160) {
      res.status(400).json({ error: 'Search query must be between 2 and 160 characters.' });
      return;
    }
    upstreamPayload.query = query;

    if (body.params !== undefined && body.params !== null && body.params !== '') {
      if (typeof body.params !== 'string' || !SAFE_PARAMS_PATTERN.test(body.params)) {
        res.status(400).json({ error: 'Invalid search params format.' });
        return;
      }
      upstreamPayload.params = body.params;
    }
  } else {
    const rawBrowseId = body.browseId;
    if (typeof rawBrowseId !== 'string' || !SAFE_BROWSE_ID_PATTERN.test(rawBrowseId.trim())) {
      res.status(400).json({ error: 'Invalid or unsupported browseId.' });
      return;
    }
    upstreamPayload.browseId = rawBrowseId.trim();

    if (body.params !== undefined && body.params !== null && body.params !== '') {
      if (typeof body.params !== 'string' || !SAFE_PARAMS_PATTERN.test(body.params)) {
        res.status(400).json({ error: 'Invalid browse params format.' });
        return;
      }
      upstreamPayload.params = body.params;
    }
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  try {
    const upstreamRes = await fetch(upstreamUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Origin: 'https://music.youtube.com',
        Referer: 'https://music.youtube.com/',
        'Accept-Language': 'en-IN,en;q=0.9',
      },
      body: JSON.stringify(upstreamPayload),
      signal: controller.signal,
    });

    if (!upstreamRes.ok) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(502).json({ error: 'YouTube Music upstream request failed.' });
      return;
    }

    const data: unknown = await upstreamRes.json();
    res.setHeader(
      'Cache-Control',
      action === 'browse'
        ? 'public, s-maxage=3600, stale-while-revalidate=7200'
        : 'public, s-maxage=1800, stale-while-revalidate=3600'
    );
    res.status(200).json(data);
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: 'Unable to reach YouTube Music service.' });
  } finally {
    clearTimeout(timeout);
  }
}
