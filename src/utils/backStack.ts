import { useEffect, useRef } from 'react';
import { exitNativeApp, isNativeAndroid } from '../services/nativeMedia';

export interface BackLayerEntry {
  id: string;
  onBack: () => void;
}

declare global {
  interface Window {
    __echoGlassBackPressed?: () => boolean;
  }
}

const stack: BackLayerEntry[] = [];
let initialized = false;
let isHandlingPop = false;
let ignorePopCount = 0;
let lastExitAttemptTs = 0;
let exitPromptCallback: (() => void) | null = null;
let tabBackCallback: (() => boolean) | null = null;

function pushBrowserState(tag: string): void {
  if (typeof window === 'undefined' || !window.history?.pushState) return;
  try {
    window.history.pushState({ egLayer: tag, egTs: Date.now() }, '');
  } catch {
    // Ignore history API restrictions
  }
}

export function initBackStack(): void {
  if (typeof window === 'undefined' || initialized) return;
  initialized = true;

  // Ensure there is always a guard state so first browser back on Home triggers toast instead of exiting
  try {
    const cur = window.history.state as { egSentinel?: boolean } | null;
    if (!cur?.egSentinel) {
      window.history.replaceState({ egSentinel: true }, '');
    }
    window.history.pushState({ egGuard: true }, '');
  } catch {
    // Ignore
  }

  window.addEventListener('popstate', () => {
    if (ignorePopCount > 0) {
      ignorePopCount -= 1;
      return;
    }
    const handled = handleBackAction(true);
    if (handled) {
      // Keep the guard state alive when we're back at root so next back can still show the exit toast
      if (stack.length === 0) {
        pushBrowserState('guard');
      }
    }
  });

  window.__echoGlassBackPressed = () => {
    return handleBackAction(false);
  };
}

export function registerExitPromptHandler(cb: (() => void) | null): void {
  exitPromptCallback = cb;
}

export function registerTabBackHandler(cb: (() => boolean) | null): void {
  tabBackCallback = cb;
}

export function pushBackLayer(id: string, onBack: () => void, syncHistory = true): void {
  initBackStack();
  const existingIdx = stack.findIndex((entry) => entry.id === id);
  if (existingIdx !== -1) {
    // Update handler in place; move to top if it wasn't already
    const existing = stack[existingIdx];
    existing.onBack = onBack;
    if (existingIdx !== stack.length - 1) {
      stack.splice(existingIdx, 1);
      stack.push(existing);
    }
    return;
  }
  stack.push({ id, onBack });
  if (syncHistory) {
    pushBrowserState(id);
  }
}

export function removeBackLayer(id: string): void {
  const idx = stack.findIndex((entry) => entry.id === id);
  if (idx === -1) return;
  stack.splice(idx, 1);
}

/**
 * Handles a hardware/browser back press.
 * Returns true if the press was consumed (app stays open), false if app should exit.
 */
export function handleBackAction(fromPopState = false): boolean {
  initBackStack();
  if (isHandlingPop) return true;

  // 1. Always close topmost overlay / sheet / full player / sub-view first
  if (stack.length > 0) {
    const top = stack.pop();
    if (top) {
      isHandlingPop = true;
      try {
        top.onBack();
      } finally {
        isHandlingPop = false;
      }
      // If triggered by Android hardware button (not browser popstate), rewind one pushed history entry silently
      if (!fromPopState && typeof window !== 'undefined' && window.history?.back) {
        ignorePopCount += 1;
        window.setTimeout(() => {
          // Safety reset in case WebView didn't emit popstate
          if (ignorePopCount > 0) ignorePopCount = 0;
        }, 250);
        try {
          window.history.back();
        } catch {
          ignorePopCount = 0;
        }
      }
      return true;
    }
  }

  // 2. Step back through tab history (e.g. Settings -> Library -> Search -> Home)
  if (tabBackCallback && tabBackCallback()) {
    return true;
  }

  // 3. On Home with nothing open: double-back within 2s to exit
  const now = Date.now();
  if (now - lastExitAttemptTs <= 2000) {
    lastExitAttemptTs = 0;
    if (isNativeAndroid()) {
      exitNativeApp();
      return true;
    }
    return false;
  }

  lastExitAttemptTs = now;
  exitPromptCallback?.();
  return true;
}

/**
 * React hook that pushes a back-button layer while `active` is true
 * and removes it cleanly when closed or unmounted.
 */
export function useBackLayer(active: boolean, id: string, onBack: () => void): void {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    if (!active) return;
    pushBackLayer(id, () => onBackRef.current());
    return () => {
      removeBackLayer(id);
    };
  }, [active, id]);
}
