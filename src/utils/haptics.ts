import type { VibrationLevel } from '../types';

export const VIBRATION_MS: Record<VibrationLevel, number> = {
  off: 0,
  light: 10,
  medium: 25,
  strong: 50,
};

export function isVibrationSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export function triggerVibration(level: VibrationLevel): void {
  if (!isVibrationSupported()) return;
  const ms = VIBRATION_MS[level] ?? 0;
  if (ms <= 0) return;
  try {
    navigator.vibrate(ms);
  } catch {
    // Ignore devices or WebViews that block vibrate calls
  }
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function getSongChangeAnimationClass(
  style: 'slide' | 'flip' | 'zoom' | 'fade',
  direction: 'next' | 'prev'
): string {
  const effective = prefersReducedMotion() ? 'fade' : style;
  if (effective === 'slide') {
    return direction === 'prev' ? 'animate-song-slide-prev' : 'animate-song-slide-next';
  }
  if (effective === 'flip') return 'animate-song-flip';
  if (effective === 'zoom') return 'animate-song-zoom';
  return 'animate-song-fade';
}
