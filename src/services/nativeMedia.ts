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
}

declare global {
  interface Window {
    EchoGlassNative?: EchoGlassNativeInterface;
    __echoGlassNativeCommand?: (action: string, seekPositionMs?: number) => void;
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
