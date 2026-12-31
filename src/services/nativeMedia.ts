export type NativeMediaAction =
  | 'play'
  | 'pause'
  | 'toggle'
  | 'next'
  | 'prev'
  | 'seek'
  | 'stop'
  | 'ensurePlay';

interface EchoGlassNativeInterface {
  updatePlaybackState?: (
    title: string,
    artist: string,
    thumbnailUrl: string,
    isPlaying: boolean,
    durationMs: number,
    positionMs: number
  ) => void;
  stopService?: () => void;
  setBackgroundPlayEnabled?: (enabled: boolean) => void;
  isBackgroundPlayEnabled?: () => boolean;
  needsNotificationPermission?: () => boolean;
  requestNotificationPermission?: () => void;
  openBatteryOptimizationSettings?: () => void;
  setAppIcon?: (iconId: string) => void;
  setCustomPhotoIcon?: (base64Png: string) => void;
  downloadSongNative?: (videoId: string, quality: string) => void;
  downloadSongNativeWithMeta?: (videoId: string, quality: string, title: string, artist: string) => void;
  hasOfflineSong?: (videoId: string) => boolean;
  deleteOfflineSong?: (videoId: string) => boolean;
  exitApp?: () => void;
}

export type NativeDownloadListener = (event: {
  videoId: string;
  percent: number;
  status: 'downloading' | 'done' | 'error';
  sizeBytes: number;
  mimeType: string;
  errorMsg: string;
}) => void;

declare global {
  interface Window {
    EchoGlassNative?: EchoGlassNativeInterface;
    __echoGlassNativeCommand?: (action: string, seekPositionMs?: number) => void;
    __echoGlassNativeDownloadProgress?: (
      videoId: string,
      percent: number,
      status: string,
      sizeBytes: number,
      mimeType: string,
      errorMsg: string
    ) => void;
  }
}

export function isNativeAndroid(): boolean {
  return typeof window !== 'undefined' && Boolean(window.EchoGlassNative);
}

export function syncNativeMediaState(params: {
  title: string;
  artist: string;
  thumbnailUrl: string;
  isPlaying: boolean;
  durationSec: number;
  positionSec: number;
}): void {
  const bridge = window.EchoGlassNative;
  if (!bridge?.updatePlaybackState) return;
  try {
    bridge.updatePlaybackState(
      params.title || 'EchoGlass',
      params.artist || '',
      params.thumbnailUrl || '',
      Boolean(params.isPlaying),
      Math.max(0, Math.round((params.durationSec || 0) * 1000)),
      Math.max(0, Math.round((params.positionSec || 0) * 1000))
    );
  } catch {
    // Ignore bridge call errors
  }
}

export function stopNativeMediaService(): void {
  try {
    window.EchoGlassNative?.stopService?.();
  } catch {
    // Ignore
  }
}

export function exitNativeApp(): void {
  try {
    window.EchoGlassNative?.exitApp?.();
  } catch {
    // Ignore
  }
}

export function setNativeBackgroundPlay(enabled: boolean): void {
  try {
    window.EchoGlassNative?.setBackgroundPlayEnabled?.(enabled);
  } catch {
    // Ignore
  }
}

export function needsNativeNotifPermission(): boolean {
  try {
    return Boolean(window.EchoGlassNative?.needsNotificationPermission?.());
  } catch {
    return false;
  }
}

export function requestNativeNotifPermission(): void {
  try {
    window.EchoGlassNative?.requestNotificationPermission?.();
  } catch {
    // Ignore
  }
}

export function openNativeBatterySettings(): boolean {
  const bridge = window.EchoGlassNative;
  if (!bridge?.openBatteryOptimizationSettings) return false;
  try {
    bridge.openBatteryOptimizationSettings();
    return true;
  } catch {
    return false;
  }
}

export function applyNativeAppIcon(packId: string, customPhotoDataUrl?: string | null): void {
  const bridge = window.EchoGlassNative;
  if (!bridge) return;
  try {
    if (packId === 'my-photo' && customPhotoDataUrl && bridge.setCustomPhotoIcon) {
      bridge.setCustomPhotoIcon(customPhotoDataUrl);
      return;
    }
    bridge.setAppIcon?.(packId);
  } catch {
    // Ignore bridge call errors on unsupported devices
  }
}

export function registerNativeCommandHandler(
  handler: (action: NativeMediaAction, seekPositionMs?: number) => void
): () => void {
  window.__echoGlassNativeCommand = (rawAction: string, seekPositionMs?: number) => {
    const valid: NativeMediaAction[] = [
      'play',
      'pause',
      'toggle',
      'next',
      'prev',
      'seek',
      'stop',
      'ensurePlay',
    ];
    if (valid.includes(rawAction as NativeMediaAction)) {
      handler(rawAction as NativeMediaAction, seekPositionMs);
    }
  };
  return () => {
    delete window.__echoGlassNativeCommand;
  };
}

const nativeDownloadListeners = new Map<string, NativeDownloadListener>();

function ensureNativeDownloadDispatcher(): void {
  if (typeof window === 'undefined') return;
  if (!window.__echoGlassNativeDownloadProgress) {
    window.__echoGlassNativeDownloadProgress = (
      videoId: string,
      percent: number,
      status: string,
      sizeBytes: number,
      mimeType: string,
      errorMsg: string
    ) => {
      const listener = nativeDownloadListeners.get(videoId);
      if (!listener) return;
      const normalizedStatus =
        status === 'done' ? 'done' : status === 'error' ? 'error' : 'downloading';
      listener({
        videoId,
        percent: Number(percent) || 0,
        status: normalizedStatus,
        sizeBytes: Number(sizeBytes) || 0,
        mimeType: mimeType || 'audio/mp4',
        errorMsg: errorMsg || '',
      });
    };
  }
}

export function hasNativeOfflineDownloader(): boolean {
  return typeof window !== 'undefined' && typeof window.EchoGlassNative?.downloadSongNative === 'function';
}

export function hasNativeOfflineSong(videoId: string): boolean {
  try {
    return Boolean(window.EchoGlassNative?.hasOfflineSong?.(videoId));
  } catch {
    return false;
  }
}

export function deleteNativeOfflineSong(videoId: string): void {
  try {
    window.EchoGlassNative?.deleteOfflineSong?.(videoId);
  } catch {
    // Ignore
  }
}

export function getNativeOfflineAudioUrl(videoId: string): string {
  return `${window.location.origin}/__offline/${encodeURIComponent(videoId)}`;
}

export function downloadSongViaNative(
  videoId: string,
  quality: 'normal' | 'high',
  onProgress: (percent: number) => void,
  meta?: { title?: string; artist?: string }
): Promise<{ sizeBytes: number; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const bridge = window.EchoGlassNative;
    if (!bridge?.downloadSongNative && !bridge?.downloadSongNativeWithMeta) {
      reject(new Error('Native downloader unavailable'));
      return;
    }

    ensureNativeDownloadDispatcher();
    const timer = window.setTimeout(() => {
      nativeDownloadListeners.delete(videoId);
      reject(new Error('Download timed out'));
    }, 90000);

    nativeDownloadListeners.set(videoId, (event) => {
      if (event.status === 'downloading') {
        onProgress(Math.min(95, Math.max(2, Math.round(event.percent))));
        return;
      }
      window.clearTimeout(timer);
      nativeDownloadListeners.delete(videoId);
      if (event.status === 'done') {
        resolve({ sizeBytes: event.sizeBytes, mimeType: event.mimeType });
      } else {
        reject(new Error(event.errorMsg || 'Download failed'));
      }
    });

    try {
      if (bridge.downloadSongNativeWithMeta) {
        bridge.downloadSongNativeWithMeta(videoId, quality, meta?.title || '', meta?.artist || '');
      } else {
        bridge.downloadSongNative?.(videoId, quality);
      }
    } catch (err) {
      window.clearTimeout(timer);
      nativeDownloadListeners.delete(videoId);
      reject(err instanceof Error ? err : new Error('Download failed'));
    }
  });
}
