import { useEffect } from 'react';

/**
 * Publishes smoothed GPU-ready scroll offset (`--eg-scroll-y`) directly to :root
 * via requestAnimationFrame with zero React re-renders.
 */
export function useParallaxScroll(disabled = false) {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const root = document.documentElement;
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (disabled || prefersReduced) {
      root.style.setProperty('--eg-scroll-y', '0');
      return;
    }

    let rafId: number | null = null;

    const update = () => {
      rafId = null;
      const y = Math.max(0, Math.min(600, window.scrollY || window.pageYOffset || 0));
      root.style.setProperty('--eg-scroll-y', String(y));
    };

    const onScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      root.style.setProperty('--eg-scroll-y', '0');
    };
  }, [disabled]);
}
