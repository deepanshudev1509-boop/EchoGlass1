/// <reference types="node" />

import {
  cleanText,
  getHeaderValue,
  parseJsonBody,
  resolveAllowedOrigin,
  safeDecodeHeader,
  upsertInstall,
  type ApiRequest,
  type ApiResponse,
} from './_trackStore.ts';

const DEVICE_ID_PATTERN = /^[A-Za-z0-9_-]{8,80}$/;
const APP_VERSION_PATTERN = /^[0-9A-Za-z._-]{1,24}$/;

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Vary', 'Origin');

  const allowedOrigin = resolveAllowedOrigin(req, true);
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

  const body = parseJsonBody(req.body, 4096);
  if (!body) {
    res.status(400).json({ error: 'Invalid request body.' });
    return;
  }

  const rawDeviceId = typeof body.deviceId === 'string' ? body.deviceId.trim() : '';
  if (!DEVICE_ID_PATTERN.test(rawDeviceId)) {
    res.status(400).json({ error: 'Invalid deviceId.' });
    return;
  }

  const rawFirstOpen = typeof body.firstOpen === 'string' ? body.firstOpen.trim() : '';
  const parsedFirstOpen = rawFirstOpen.length <= 40 ? Date.parse(rawFirstOpen) : NaN;
  const firstOpen = Number.isNaN(parsedFirstOpen)
    ? new Date().toISOString()
    : new Date(parsedFirstOpen).toISOString();

  const rawPhoneModel = typeof body.phoneModel === 'string' ? body.phoneModel : '';
  const phoneModel = cleanText(rawPhoneModel, 80) || 'Unknown';

  const rawVersion = typeof body.appVersion === 'string' ? body.appVersion.trim() : '';
  const appVersion = APP_VERSION_PATTERN.test(rawVersion) ? rawVersion : 'unknown';

  // Read anonymous geo info strictly from Vercel headers (never request location or store IP)
  const city = safeDecodeHeader(getHeaderValue(req, 'x-vercel-ip-city'), 64) || 'Unknown';
  const country = safeDecodeHeader(getHeaderValue(req, 'x-vercel-ip-country'), 12);
  const region = safeDecodeHeader(getHeaderValue(req, 'x-vercel-ip-country-region'), 32);

  try {
    const result = await upsertInstall({
      deviceId: rawDeviceId,
      firstOpen,
      phoneModel,
      appVersion,
      city,
      country,
      region,
    });

    if (result.storageMode === 'memory') {
      // Log anonymous install event when external persistent KV store is not configured
      console.log(
        '[install-track]',
        JSON.stringify({
          event: result.isNew ? 'new_install' : 'app_open',
          deviceIdTail: rawDeviceId.slice(-6),
          firstOpen: result.record.firstOpen,
          phoneModel: result.record.phoneModel,
          appVersion: result.record.appVersion,
          city: result.record.city,
          country: result.record.country,
        })
      );
    }

    res.status(200).json({ ok: true });
  } catch {
    // Even if storage fails, log safely and acknowledge ok
    console.log(
      '[install-track]',
      JSON.stringify({
        event: 'fallback_log',
        deviceIdTail: rawDeviceId.slice(-6),
        firstOpen,
        phoneModel,
        appVersion,
        city,
        country,
      })
    );
    res.status(200).json({ ok: true });
  }
}
