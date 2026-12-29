import { Home, Library, Search, SlidersHorizontal } from 'lucide-react';
import type { NavStyleId, TabId } from '../types';

interface BottomNavProps {
  activeTab: TabId;
  navStyle?: NavStyleId;
  navScale?: number;
  onChange: (tab: TabId) => void;
}

const NAV_ITEMS: Array<{ id: TabId; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'library', label: 'Library', icon: Library },
  { id: 'settings', label: 'Settings', icon: SlidersHorizontal },
];

export function BottomNav({
  activeTab,
  navStyle = 'floating-pill',
  navScale = 1,
  onChange,
}: BottomNavProps) {
  const scaleStyle = { transform: `scale(${navScale})`, transformOrigin: 'bottom center' };

  if (navStyle === 'full-bar') {
    return (
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center">
        <nav
          aria-label="Primary navigation"
          style={scaleStyle}
          className="pointer-events-auto liquid-glass-strong grid w-full max-w-[430px] grid-cols-4 items-center border-x-0 border-b-0 px-2 pt-1.5 pb-[max(12px,env(safe-area-inset-bottom))]"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChange(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className="flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-2xl transition-transform active:scale-95"
              >
                <Icon
                  className="h-[20px] w-[20px]"
                  style={{ color: isActive ? 'var(--accent-color)' : 'var(--text-secondary)' }}
                  strokeWidth={isActive ? 2.4 : 1.9}
                />
                <span
                  className="whitespace-nowrap text-[11px] font-medium"
                  style={{ color: isActive ? 'var(--accent-color)' : 'var(--text-muted)' }}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>
    );
  }

  if (navStyle === 'floating-circle') {
    return (
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-[max(14px,env(safe-area-inset-bottom))]">
        <nav
          aria-label="Primary navigation"
          style={scaleStyle}
          className="pointer-events-auto flex items-center justify-center gap-3.5"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChange(item.id)}
                aria-label={item.label}
                aria-current={isActive ? 'page' : undefined}
                className="liquid-glass-strong flex h-[54px] w-[54px] items-center justify-center rounded-full transition-transform active:scale-90"
                style={
                  isActive
                    ? {
                        background: 'var(--accent-color)',
                        borderColor: 'var(--accent-color)',
                        boxShadow: '0 8px 24px -4px rgba(var(--accent-rgb), 0.65)',
                      }
                    : undefined
                }
              >
                <Icon
                  className="h-[21px] w-[21px]"
                  style={{ color: isActive ? '#061016' : 'var(--text-primary)' }}
                  strokeWidth={isActive ? 2.4 : 1.9}
                />
              </button>
            );
          })}
        </nav>
      </div>
    );
  }

  if (navStyle === 'minimal-dots') {
    return (
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-[max(14px,env(safe-area-inset-bottom))]">
        <nav
          aria-label="Primary navigation"
          style={scaleStyle}
          className="pointer-events-auto liquid-glass-strong flex items-center gap-6 rounded-full px-6 py-2.5"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChange(item.id)}
                aria-label={item.label}
                aria-current={isActive ? 'page' : undefined}
                className="flex min-h-[40px] flex-col items-center justify-center gap-1.5 transition-transform active:scale-90"
              >
                <Icon
                  className="h-[20px] w-[20px]"
                  style={{ color: isActive ? 'var(--accent-color)' : 'var(--text-secondary)' }}
                  strokeWidth={isActive ? 2.4 : 1.8}
                />
                <span
                  className="h-1.5 w-1.5 rounded-full transition-all"
                  style={{
                    backgroundColor: isActive ? 'var(--accent-color)' : 'transparent',
                    transform: isActive ? 'scale(1)' : 'scale(0.4)',
                  }}
                />
              </button>
            );
          })}
        </nav>
      </div>
    );
  }

  // Default: Floating Pill
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-[max(14px,env(safe-area-inset-bottom))]">
      <nav
        aria-label="Primary navigation"
        style={scaleStyle}
        className="pointer-events-auto liquid-glass-strong grid w-full max-w-[398px] grid-cols-4 items-center rounded-[30px] p-1.5"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChange(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className="relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-[24px] px-2 transition-all duration-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
              style={
                isActive
                  ? {
                      background: 'rgba(var(--accent-rgb), 0.18)',
                      boxShadow: 'inset 0 1px 0 0 rgba(255,255,255,0.22)',
                    }
                  : undefined
              }
            >
              <Icon
                className="h-[20px] w-[20px] transition-transform duration-200"
                style={{
                  color: isActive ? 'var(--accent-color)' : 'var(--text-secondary)',
                  transform: isActive ? 'scale(1.06)' : 'scale(1)',
                }}
                strokeWidth={isActive ? 2.4 : 1.9}
              />
              <span
                className="whitespace-nowrap text-[11px] font-medium tracking-tight"
                style={{
                  color: isActive ? 'var(--accent-color)' : 'var(--text-muted)',
                }}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
