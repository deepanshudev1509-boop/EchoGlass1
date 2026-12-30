/// <reference types="node" />

import {
  clearAuthFailures,
  getClaimedAdminHash,
  getEnvAdminPassword,
  getHeaderValue,
  getRateLimitKey,
  hashPasswordScrypt,
  isAuthRateLimited,
  listInstalls,
  parseJsonBody,
  recordAuthFailure,
  resolveAllowedOrigin,
  setClaimedAdminHash,
  signAdminToken,
  verifyAdminToken,
  verifyEnvPassword,
  verifyPasswordScrypt,
  type ApiRequest,
  type ApiResponse,
} from './_trackStore.ts';

function utcDateKey(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '';
  return new Date(ts).toISOString().slice(0, 10);
}

function maskDeviceId(deviceId: string): string {
  const tail = deviceId.slice(-6);
  return `••••${tail}`;
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Vary', 'Origin');

  // Never allow wildcard CORS on an authenticated admin route
  const allowedOrigin = resolveAllowedOrigin(req, false);
  if (allowedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Accept');
  }

  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    if (typeof res.end === 'function') {
      const out = res.status(204);
      out.end?.();
      return;
    }
    res.status(204).json({});
    return;
  }

  if (req.method === 'POST') {
    const body = parseJsonBody(req.body, 2048);
    if (!body) {
      res.status(400).json({ error: 'Invalid request body.' });
      return;
    }

    const action = body.action;
    const envPassword = getEnvAdminPassword();

    if (action === 'status') {
      if (envPassword) {
        res.status(200).json({ mode: 'env' });
        return;
      }
      const claimed = await getClaimedAdminHash();
      res.status(200).json({ mode: claimed ? 'claimed' : 'setup' });
      return;
    }

    const limitKey = getRateLimitKey(req);
    if (isAuthRateLimited(limitKey)) {
      res.status(429).json({ error: 'Too many failed attempts. Please wait a few minutes.' });
      return;
    }

    const password = typeof body.password === 'string' ? body.password : '';

    if (action === 'setup') {
      if (envPassword) {
        res.status(403).json({ error: 'Admin password is already configured via environment variable.' });
        return;
      }
      const existingClaim = await getClaimedAdminHash();
      if (existingClaim) {
        res.status(403).json({ error: 'Admin password has already been set.' });
        return;
      }
      if (password.trim().length < 6 || password.length > 128) {
        res.status(400).json({ error: 'Choose a password between 6 and 128 characters.' });
        return;
      }
      const saved = await setClaimedAdminHash(hashPasswordScrypt(password));
      if (!saved) {
        res.status(403).json({ error: 'Admin password has already been set.' });
        return;
      }
      clearAuthFailures(limitKey);
      const { token, expiresIn } = signAdminToken();
      res.status(200).json({ ok: true, token, expiresIn, mode: 'claimed' });
      return;
    }

    if (action === 'login') {
      if (!password || password.length > 128) {
        recordAuthFailure(limitKey);
        res.status(401).json({ error: 'Invalid password.' });
        return;
      }

      if (envPassword) {
        if (!verifyEnvPassword(password, envPassword)) {
          recordAuthFailure(limitKey);
          res.status(401).json({ error: 'Invalid password.' });
          return;
        }
      } else {
        const claimedHash = await getClaimedAdminHash();
        if (!claimedHash) {
          res.status(403).json({ error: 'Admin password is not configured yet.' });
          return;
        }
        if (!verifyPasswordScrypt(password, claimedHash)) {
          recordAuthFailure(limitKey);
          res.status(401).json({ error: 'Invalid password.' });
          return;
        }
      }

      clearAuthFailures(limitKey);
      const { token, expiresIn } = signAdminToken();
      res.status(200).json({ ok: true, token, expiresIn });
      return;
    }

    res.status(400).json({ error: 'Unsupported action.' });
    return;
  }

  if (req.method === 'GET') {
    const authHeader = getHeaderValue(req, 'authorization');
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!verifyAdminToken(token)) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }

    try {
      const { storageMode, records } = await listInstalls();
      const todayKey = new Date().toISOString().slice(0, 10);

      let newUsersToday = 0;
      let activeToday = 0;

      for (const r of records) {
        if (utcDateKey(r.firstOpen) === todayKey) newUsersToday += 1;
        if (utcDateKey(r.lastOpen) === todayKey) activeToday += 1;
      }

      const sorted = [...records].sort(
        (a, b) => Date.parse(b.firstOpen || '0') - Date.parse(a.firstOpen || '0')
      );

      res.status(200).json({
        ok: true,
        storageMode,
        totalUsers: records.length,
        newUsersToday,
        activeToday,
        updatedAt: new Date().toISOString(),
        users: sorted.slice(0, 500).map((r) => ({
          id: maskDeviceId(r.deviceId),
          firstOpen: r.firstOpen,
          lastOpen: r.lastOpen,
          openCount: r.openCount || 1,
          phoneModel: r.phoneModel || 'Unknown',
          appVersion: r.appVersion || 'unknown',
          city: r.city || 'Unknown',
          country: r.country || '',
        })),
      });
      return;
    } catch {
      res.status(500).json({ error: 'Unable to load stats right now.' });
      return;
    }
  }

  res.setHeader('Allow', 'GET, POST, OPTIONS');
  res.status(405).json({ error: 'Method not allowed.' });
}
