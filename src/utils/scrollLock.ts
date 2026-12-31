import { useEffect } from 'react';

let lockCount = 0;
let savedScrollY = 0;
let savedBodyStyles: {
  position: string;
  top: string;
  left: string;
  right: string;
  width: string;
  overflow: string;
  overscrollBehavior: string;
} | null = null;
let savedHtmlStyles: {
  overflow: string;
  overscrollBehavior: string;
} | null = null;

export function isBodyScrollLocked(): boolean {
  return lockCount > 0;
}

export function lockBodyScroll(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (lockCount === 0) {
    const html = document.documentElement;
    const body = document.body;
    savedScrollY =
      window.scrollY || window.pageYOffset || html.scrollTop || body.scrollTop || 0;

    savedHtmlStyles = {
      overflow: html.style.overflow,
      overscrollBehavior: html.style.overscrollBehavior,
    };
    savedBodyStyles = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
      overflow: body.style.overflow,
      overscrollBehavior: body.style.overscrollBehavior,
    };

    html.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    body.style.position = 'fixed';
    body.style.top = `-${savedScrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';
    body.style.overflow = 'hidden';
    body.style.overscrollBehavior = 'none';
  }
  lockCount += 1;
}

export function unlockBodyScroll(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (lockCount <= 0) return;
  lockCount -= 1;
  if (lockCount > 0) return;

  const html = document.documentElement;
  const body = document.body;
  const restoreY = savedScrollY;

  if (savedHtmlStyles) {
    html.style.overflow = savedHtmlStyles.overflow;
    html.style.overscrollBehavior = savedHtmlStyles.overscrollBehavior;
    savedHtmlStyles = null;
  } else {
    html.style.overflow = '';
    html.style.overscrollBehavior = '';
  }

  if (savedBodyStyles) {
    body.style.position = savedBodyStyles.position;
    body.style.top = savedBodyStyles.top;
    body.style.left = savedBodyStyles.left;
    body.style.right = savedBodyStyles.right;
    body.style.width = savedBodyStyles.width;
    body.style.overflow = savedBodyStyles.overflow;
    body.style.overscrollBehavior = savedBodyStyles.overscrollBehavior;
    savedBodyStyles = null;
  } else {
    body.style.position = '';
    body.style.top = '';
    body.style.left = '';
    body.style.right = '';
    body.style.width = '';
    body.style.overflow = '';
    body.style.overscrollBehavior = '';
  }

  try {
    window.scrollTo({ top: restoreY, left: 0, behavior: 'instant' as ScrollBehavior });
  } catch {
    window.scrollTo(0, restoreY);
  }
  // Double-ensure after paint in WebView if layout height changed slightly
  window.requestAnimationFrame(() => {
    if (lockCount === 0 && Math.abs((window.scrollY || 0) - restoreY) > 1) {
      window.scrollTo(0, restoreY);
    }
  });
}

export function useBodyScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    lockBodyScroll();
    return () => {
      unlockBodyScroll();
    };
  }, [active]);
}
