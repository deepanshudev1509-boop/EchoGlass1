import { APP_VERSION, STORAGE_KEYS, VERSION_CHECK_URL } from '../config';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export interface UpdateManifest {
  latestVersion: string;
  minVersion: string;
  title: string;
  changes: string[];
  downloadUrl: string;
  forceUpdate: boolean;
  /** Backwards compatibility fields */
  apkUrl: string;
  notes: string;
}

export interface UpdateCheckResult {
  status: 'update' | 'force' | 'latest' | 'silent';
  manifest?: UpdateManifest;
}

/** Numeric version comparison (e.g. "1.10.0" > "1.9.0" returns 1). */
export function compareVersions(a: string, b: string): number {
  const partsA = a
    .trim()
    .replace(/^v/i, '')
    .split('.')
    .map((n) => {
      const parsed = Number.parseInt(n, 10);
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    });
  const partsB = b
    .trim()
    .replace(/^v/i, '')
    .split('.')
    .map((n) => {
      const parsed = Number.parseInt(n, 10);
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    });

  const maxLen = Math.max(partsA.length, partsB.length);
  for (let i = 0; i < maxLen; i++) {
    const numA = partsA[i] ?? 0;
    const numB = partsB[i] ?? 0;
    if (numA > numB) return 1;
    if (numA < numB) return -1;
  }
  return 0;
}

function readTimestamp(key: string): number {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeTimestamp(key: string, value: number): void {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function dismissUpdateFor24Hours(): void {
  writeTimestamp(STORAGE_KEYS.updateDismissedAt, Date.now());
}

export function sanitizeApkUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function isValidVersionString(val: unknown): val is string {
  return typeof val === 'string' && /^v?\d+(?:\.\d+)*$/i.test(val.trim());
}

/**
 * Checks https://echo-glass-website.vercel.app/version.json for app updates.
 * - Automatic checks run on app start and respect the 24-hour "Later" dismissal.
 * - Manual checks ignore the 24-hour dismissal limit.
 * - All network/format failures return status: 'silent' without throwing or showing errors.
 */
export async function checkForAppUpdate(options?: {
  manual?: boolean;
}): Promise<UpdateCheckResult> {
  const manual = options?.manual ?? false;
  const now = Date.now();

  try {
    const res = await fetch(VERSION_CHECK_URL, { cache: 'no-store' });
    if (!res.ok) return { status: 'silent' };

    const raw: unknown = await res.json();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { status: 'silent' };
    }

    const data = raw as Record<string, unknown>;
    const latestVersion = isValidVersionString(data.latestVersion)
      ? data.latestVersion.trim().replace(/^v/i, '')
      : '';
    if (!latestVersion) return { status: 'silent' };

    const minVersion = isValidVersionString(data.minVersion)
      ? data.minVersion.trim().replace(/^v/i, '')
      : '0.0.0';

    const title =
      typeof data.title === 'string' && data.title.trim()
        ? data.title.trim()
        : 'New Update Available';

    const rawDownloadUrl =
      typeof data.downloadUrl === 'string' && data.downloadUrl.trim()
        ? data.downloadUrl.trim()
        : typeof data.apkUrl === 'string'
          ? data.apkUrl.trim()
          : '';

    const parsedChanges = Array.isArray(data.changes)
      ? data.changes
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .map((item) => item.trim())
      : [];

    const fallbackNotes =
      typeof data.notes === 'string' && data.notes.trim()
        ? data.notes.trim()
        : 'New improvements and bug fixes.';

    const changes =
      parsedChanges.length > 0
        ? parsedChanges
        : fallbackNotes
            .split(/\r?\n/)
            .map((line) => line.replace(/^[-•*]\s*/, '').trim())
            .filter(Boolean);

    const forceUpdateFlag = Boolean(data.forceUpdate);
    const isBelowMin = compareVersions(APP_VERSION, minVersion) < 0;
    const isNewer = compareVersions(latestVersion, APP_VERSION) > 0;

    const manifest: UpdateManifest = {
      latestVersion,
      minVersion,
      title,
      changes,
      downloadUrl: rawDownloadUrl,
      forceUpdate: forceUpdateFlag || isBelowMin,
      apkUrl: rawDownloadUrl,
      notes: changes.join('\n') || fallbackNotes,
    };

    if (isNewer && (isBelowMin || forceUpdateFlag)) {
      return { status: 'force', manifest };
    }

    if (isBelowMin) {
      return { status: 'force', manifest };
    }

    if (isNewer) {
      if (!manual) {
        const dismissedAt = readTimestamp(STORAGE_KEYS.updateDismissedAt);
        if (dismissedAt > 0 && now - dismissedAt < ONE_DAY_MS) {
          return { status: 'silent' };
        }
      }
      return { status: 'update', manifest };
    }

    return { status: 'latest' };
  } catch {
    return { status: 'silent' };
  }
}
