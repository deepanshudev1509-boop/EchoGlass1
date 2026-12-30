import { APP_VERSION, STORAGE_KEYS, getApiUrl } from '../config';

const TRACK_TIMEOUT_MS = 6000;
let trackedThisSession = false;

function generateRandomId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `eg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function getOrCreateInstallIdentity(): { deviceId: string; firstOpen: string } {
  let deviceId = '';
  let firstOpen = '';

  try {
    deviceId = window.localStorage.getItem(STORAGE_KEYS.installDeviceId)?.trim() || '';
    firstOpen = window.localStorage.getItem(STORAGE_KEYS.installFirstOpen)?.trim() || '';
  } catch {
    // Ignore storage access errors
  }

  if (!/^[A-Za-z0-9_-]{8,80}$/.test(deviceId)) {
    deviceId = generateRandomId();
    try {
      window.localStorage.setItem(STORAGE_KEYS.installDeviceId, deviceId);
    } catch {
      // Ignore storage errors
    }
  }

  if (!firstOpen || Number.isNaN(Date.parse(firstOpen))) {
    firstOpen = new Date().toISOString();
    try {
      window.localStorage.setItem(STORAGE_KEYS.installFirstOpen, firstOpen);
    } catch {
      // Ignore storage errors
    }
  }

  return { deviceId, firstOpen };
}

/**
 * Extracts a concise, anonymous device/model label from navigator.userAgent.
 * Never requests location, contacts, phone number, or any permissions.
 */
export function detectPhoneModel(): string {
  if (typeof navigator === 'undefined') return 'Unknown';
  const ua = navigator.userAgent || '';
  if (!ua) return 'Unknown';

  // Android: usually "(Linux; Android 14; SM-S918B Build/UP1A...)" or "(Linux; Android 13; Pixel 7)"
  const androidMatch = ua.match(/Android\s+([0-9.]+)(?:;\s*([^;)]+?))?(?:\s+Build\/|\))/i);
  if (androidMatch) {
    const version = androidMatch[1];
    const rawModel = (androidMatch[2] || '').replace(/\b(wv|Mobile|Linux|U|en-[a-z]{2})\b/gi, '').trim();
    const cleanModel = rawModel && rawModel.toUpperCase() !== 'K' ? rawModel : 'Android Phone';
    return `${cleanModel} (Android ${version})`.slice(0, 80);
  }

  if (/iPhone/i.test(ua)) {
    const iosMatch = ua.match(/OS\s+([0-9_]+)/i);
    const ver = iosMatch ? iosMatch[1].replace(/_/g, '.') : '';
    return (ver ? `iPhone (iOS ${ver})` : 'iPhone').slice(0, 80);
  }

  if (/iPad/i.test(ua)) {
    return 'iPad';
  }

  if (/Windows NT/i.test(ua)) return 'Windows PC';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'Mac';
  if (/CrOS/i.test(ua)) return 'Chromebook';
  if (/Linux/i.test(ua)) return 'Linux Device';
  return 'Unknown Device';
}

/**
 * Sends one anonymous install/open ping per session without blocking UI or playback.
 * Uses relative '/api/track' in web preview/Vercel and API_BASE_URL in Capacitor APK.
 */
export async function trackAppOpen(): Promise<void> {
  if (trackedThisSession || typeof window === 'undefined') return;
  trackedThisSession = true;

  const { deviceId, firstOpen } = getOrCreateInstallIdentity();
  const phoneModel = detectPhoneModel();
  const url = getApiUrl('/api/track');

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), TRACK_TIMEOUT_MS);

  try {
    await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        deviceId,
        firstOpen,
        phoneModel,
        appVersion: APP_VERSION,
      }),
      signal: controller.signal,
      keepalive: true,
    });
  } catch {
    // Silent failure: never disturb music playback or show tracking errors to users
  } finally {
    window.clearTimeout(timer);
  }
}
