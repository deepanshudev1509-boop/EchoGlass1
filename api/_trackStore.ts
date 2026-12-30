/// <reference types="node" />

import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export interface InstallRecord {
  deviceId: string;
  firstOpen: string;
  lastOpen: string;
  openCount: number;
  phoneModel: string;
  appVersion: string;
  city: string;
  country: string;
  region: string;
}

export interface ApiRequest {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
  url?: string;
  socket?: { remoteAddress?: string };
}

export interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (payload: unknown) => unknown;
  setHeader: (name: string, value: string) => unknown;
  end?: (chunk?: string) => unknown;
}

const MAX_MEMORY_INSTALLS = 5000;
const KV_HASH_KEY = 'echoglass:installs:v1';
const KV_ADMIN_HASH_KEY = 'echoglass:admin_hash:v1';
const SESSION_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const RATE_LIMIT_MAX_FAILURES = 10;

const CAPACITOR_ORIGINS = new Set([
  'capacitor://localhost',
  'https://localhost',
  'http://localhost',
  'ionic://localhost',
]);

interface GlobalStoreState {
  __echoglassInstalls?: Map<string, InstallRecord>;
  __echoglassAdminHash?: string | null;
  __echoglassSessionSecret?: string;
  __echoglassAuthFailures?: Map<string, { count: number; resetAt: number }>;
}

const globalState = globalThis as unknown as GlobalStoreState;

function getMemoryMap(): Map<string, InstallRecord> {
  if (!globalState.__echoglassInstalls) {
    globalState.__echoglassInstalls = new Map<string, InstallRecord>();
  }
  return globalState.__echoglassInstalls;
}

function getFailureMap(): Map<string, { count: number; resetAt: number }> {
  if (!globalState.__echoglassAuthFailures) {
    globalState.__echoglassAuthFailures = new Map();
  }
  return globalState.__echoglassAuthFailures;
}

function getSessionSecret(): string {
  const fromEnv = process.env.ADMIN_SESSION_SECRET?.trim() || process.env.ADMIN_PASSWORD?.trim();
  if (fromEnv) {
    return createHash('sha256').update(`echoglass-admin-session:${fromEnv}`).digest('hex');
  }
  if (!globalState.__echoglassSessionSecret) {
    globalState.__echoglassSessionSecret = randomBytes(32).toString('hex');
  }
  return globalState.__echoglassSessionSecret;
}

function getKvConfig(): { url: string; token: string } | null {
  const url = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '').trim();
  const token = (process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ''), token };
}

async function kvCommand(args: string[]): Promise<unknown> {
  const cfg = getKvConfig();
  if (!cfg) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(cfg.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(args),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`KV HTTP ${res.status}`);
    }
    const data = (await res.json()) as { result?: unknown };
    return data.result ?? null;
  } finally {
    clearTimeout(timer);
  }
}

export function getHeaderValue(req: ApiRequest, name: string): string {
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

export function resolveAllowedOrigin(
  req: ApiRequest,
  allowCapacitor: boolean
): string | null {
  const origin = getHeaderValue(req, 'origin').trim();
  if (!origin) return null;
  if (allowCapacitor && CAPACITOR_ORIGINS.has(origin)) return origin;
  if (/^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin)) return origin;
  const host = getHeaderValue(req, 'x-forwarded-host') || getHeaderValue(req, 'host');
  if (host) {
    try {
      const parsed = new URL(origin);
      if (parsed.host === host.trim()) return origin;
    } catch {
      return null;
    }
  }
  return null;
}

export function parseJsonBody(raw: unknown, maxBytes = 8192): Record<string, unknown> | null {
  if (!raw) return null;
  if (typeof raw === 'string') {
    if (raw.length > maxBytes) return null;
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

export function cleanText(input: string, maxLen: number): string {
  return input
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function safeDecodeHeader(value: string, maxLen = 64): string {
  if (!value) return '';
  try {
    return cleanText(decodeURIComponent(value), maxLen);
  } catch {
    return cleanText(value, maxLen);
  }
}

function pruneMemoryMap(map: Map<string, InstallRecord>) {
  if (map.size <= MAX_MEMORY_INSTALLS) return;
  const entries = Array.from(map.entries()).sort((a, b) =>
    a[1].lastOpen.localeCompare(b[1].lastOpen)
  );
  const toDelete = map.size - MAX_MEMORY_INSTALLS;
  for (let i = 0; i < toDelete; i++) {
    map.delete(entries[i][0]);
  }
}

export async function upsertInstall(incoming: {
  deviceId: string;
  firstOpen: string;
  phoneModel: string;
  appVersion: string;
  city: string;
  country: string;
  region: string;
}): Promise<{ storageMode: 'kv' | 'memory'; isNew: boolean; record: InstallRecord }> {
  const nowIso = new Date().toISOString();
  const cfg = getKvConfig();

  const buildMerged = (existing: InstallRecord | null): { record: InstallRecord; isNew: boolean } => {
    if (!existing) {
      return {
        isNew: true,
        record: {
          deviceId: incoming.deviceId,
          firstOpen: incoming.firstOpen || nowIso,
          lastOpen: nowIso,
          openCount: 1,
          phoneModel: incoming.phoneModel || 'Unknown',
          appVersion: incoming.appVersion || 'unknown',
          city: incoming.city || 'Unknown',
          country: incoming.country || '',
          region: incoming.region || '',
        },
      };
    }

    const earliestFirstOpen =
      Date.parse(existing.firstOpen) <= Date.parse(incoming.firstOpen)
        ? existing.firstOpen
        : incoming.firstOpen;

    return {
      isNew: false,
      record: {
        deviceId: existing.deviceId,
        firstOpen: Number.isNaN(Date.parse(earliestFirstOpen)) ? existing.firstOpen : earliestFirstOpen,
        lastOpen: nowIso,
        openCount: Math.max(1, (existing.openCount || 1) + 1),
        phoneModel: incoming.phoneModel && incoming.phoneModel !== 'Unknown'
          ? incoming.phoneModel
          : existing.phoneModel,
        appVersion: incoming.appVersion || existing.appVersion,
        city: incoming.city && incoming.city !== 'Unknown' ? incoming.city : existing.city,
        country: incoming.country || existing.country,
        region: incoming.region || existing.region,
      },
    };
  };

  if (cfg) {
    try {
      const existingRaw = await kvCommand(['HGET', KV_HASH_KEY, incoming.deviceId]);
      let existing: InstallRecord | null = null;
      if (typeof existingRaw === 'string') {
        try {
          existing = JSON.parse(existingRaw) as InstallRecord;
        } catch {
          existing = null;
        }
      }
      const { record, isNew } = buildMerged(existing);
      await kvCommand(['HSET', KV_HASH_KEY, incoming.deviceId, JSON.stringify(record)]);
      // Mirror in memory for fast same-instance reads
      const map = getMemoryMap();
      map.set(record.deviceId, record);
      pruneMemoryMap(map);
      return { storageMode: 'kv', isNew, record };
    } catch (err) {
      console.warn('[install-track] KV unavailable, falling back to log/memory:', err instanceof Error ? err.message : 'error');
    }
  }

  const map = getMemoryMap();
  const existing = map.get(incoming.deviceId) ?? null;
  const { record, isNew } = buildMerged(existing);
  map.set(record.deviceId, record);
  pruneMemoryMap(map);
  return { storageMode: 'memory', isNew, record };
}

export async function listInstalls(): Promise<{
  storageMode: 'kv' | 'memory';
  records: InstallRecord[];
}> {
  const cfg = getKvConfig();
  if (cfg) {
    try {
      const raw = await kvCommand(['HGETALL', KV_HASH_KEY]);
      const parsed: InstallRecord[] = [];
      if (Array.isArray(raw)) {
        for (let i = 1; i < raw.length; i += 2) {
          const val = raw[i];
          if (typeof val === 'string') {
            try {
              parsed.push(JSON.parse(val) as InstallRecord);
            } catch {
              // skip corrupt entry
            }
          }
        }
      } else if (raw && typeof raw === 'object') {
        for (const val of Object.values(raw as Record<string, unknown>)) {
          if (typeof val === 'string') {
            try {
              parsed.push(JSON.parse(val) as InstallRecord);
            } catch {
              // skip corrupt entry
            }
          }
        }
      }
      return { storageMode: 'kv', records: parsed };
    } catch (err) {
      console.warn('[admin-stats] KV read failed, using memory:', err instanceof Error ? err.message : 'error');
    }
  }

  return {
    storageMode: 'memory',
    records: Array.from(getMemoryMap().values()),
  };
}

export function getEnvAdminPassword(): string {
  return (process.env.ADMIN_PASSWORD || '').trim();
}

export async function getClaimedAdminHash(): Promise<string | null> {
  const cfg = getKvConfig();
  if (cfg) {
    try {
      const raw = await kvCommand(['GET', KV_ADMIN_HASH_KEY]);
      if (typeof raw === 'string' && raw.includes(':')) {
        return raw;
      }
    } catch {
      // fall through to memory
    }
  }
  return globalState.__echoglassAdminHash ?? null;
}

export async function setClaimedAdminHash(hash: string): Promise<boolean> {
  const cfg = getKvConfig();
  if (cfg) {
    try {
      // Atomic SET NX so first claimant wins
      const result = await kvCommand(['SET', KV_ADMIN_HASH_KEY, hash, 'NX']);
      if (result !== 'OK') return false;
      globalState.__echoglassAdminHash = hash;
      return true;
    } catch {
      // fall through to memory
    }
  }
  if (globalState.__echoglassAdminHash) return false;
  globalState.__echoglassAdminHash = hash;
  return true;
}

export function verifyEnvPassword(input: string, envPassword: string): boolean {
  const a = createHash('sha256').update(input, 'utf8').digest();
  const b = createHash('sha256').update(envPassword, 'utf8').digest();
  return timingSafeEqual(a, b);
}

export function hashPasswordScrypt(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasswordScrypt(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  try {
    const derived = scryptSync(password, salt, 64);
    const expected = Buffer.from(hexHash, 'hex');
    if (derived.length !== expected.length) return false;
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function signAdminToken(): { token: string; expiresIn: number } {
  const payload = Buffer.from(
    JSON.stringify({ role: 'admin', exp: Date.now() + SESSION_TTL_MS }),
    'utf8'
  ).toString('base64url');
  const sig = createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  return { token: `${payload}.${sig}`, expiresIn: SESSION_TTL_MS };
}

export function verifyAdminToken(token: string): boolean {
  if (!token || typeof token !== 'string') return false;
  const dot = token.indexOf('.');
  if (dot <= 0 || dot === token.length - 1) return false;
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!payload || !sig || sig.includes('.')) return false;

  const expectedSig = createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) {
    return false;
  }

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return decoded.role === 'admin' && typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

export function getRateLimitKey(req: ApiRequest): string {
  const forwarded = getHeaderValue(req, 'x-forwarded-for').split(',')[0]?.trim();
  const raw = forwarded || req.socket?.remoteAddress || 'global';
  // Hash so raw IP is never stored in memory
  return createHash('sha256').update(raw).digest('hex').slice(0, 16);
}

export function isAuthRateLimited(key: string): boolean {
  const map = getFailureMap();
  const entry = map.get(key);
  if (!entry) return false;
  if (Date.now() > entry.resetAt) {
    map.delete(key);
    return false;
  }
  return entry.count >= RATE_LIMIT_MAX_FAILURES;
}

export function recordAuthFailure(key: string): void {
  const map = getFailureMap();
  const now = Date.now();
  const entry = map.get(key);
  if (!entry || now > entry.resetAt) {
    map.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export function clearAuthFailures(key: string): void {
  getFailureMap().delete(key);
}
