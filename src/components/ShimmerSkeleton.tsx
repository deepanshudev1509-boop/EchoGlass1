export type ShimmerTheme = 'glass' | 'hud' | 'amoled';

function shimmerClassFor(theme: ShimmerTheme): string {
  if (theme === 'hud') return 'eg-shimmer-hud';
  if (theme === 'amoled') return 'eg-shimmer-amoled';
  return 'eg-shimmer';
}

export function SearchLoadingPulse({ color = 'var(--accent-color)' }: { color?: string }) {
  return (
    <span
      role="status"
      aria-label="Searching"
      className="flex h-4 w-4 shrink-0 items-center justify-center gap-[2.5px]"
    >
      <span
        className="eg-pulse-bar h-3"
        style={{ backgroundColor: color, animationDelay: '0ms' }}
      />
      <span
        className="eg-pulse-bar h-4"
        style={{ backgroundColor: color, animationDelay: '150ms' }}
      />
      <span
        className="eg-pulse-bar h-2.5"
        style={{ backgroundColor: color, animationDelay: '300ms' }}
      />
    </span>
  );
}

export function SearchShimmerSkeleton({
  theme = 'glass',
  count = 6,
}: {
  theme?: ShimmerTheme;
  count?: number;
}) {
  const shimmer = shimmerClassFor(theme);

  return (
    <div className="space-y-2.5" aria-busy="true" aria-label="Loading search results">
      {Array.from({ length: count }).map((_, idx) => {
        if (theme === 'hud') {
          return (
            <div key={idx} className="hud-frame">
              <div className="hud-frame-inner flex items-center gap-3 p-2.5">
                <div className={`${shimmer} hud-hero-cut h-12 w-12 shrink-0`} />
                <div className="min-w-0 flex-1 space-y-2">
                  <div
                    className={`${shimmer} h-3.5 rounded-sm`}
                    style={{ width: `${idx % 2 === 0 ? 68 : 54}%` }}
                  />
                  <div
                    className={`${shimmer} h-2.5 rounded-sm`}
                    style={{ width: `${idx % 3 === 0 ? 44 : 36}%` }}
                  />
                </div>
                <div className="flex shrink-0 items-center gap-2 pr-1">
                  <div className={`${shimmer} h-5 w-5 rounded-full`} />
                  <div className={`${shimmer} h-5 w-5 rounded-full`} />
                </div>
              </div>
            </div>
          );
        }

        if (theme === 'amoled') {
          return (
            <div
              key={idx}
              className="flex items-center gap-3 rounded-[20px] bg-[#1A1A1A] p-2.5"
            >
              <div className={`${shimmer} h-12 w-12 shrink-0 rounded-[14px]`} />
              <div className="min-w-0 flex-1 space-y-2">
                <div
                  className={`${shimmer} h-3.5 rounded-full`}
                  style={{ width: `${idx % 2 === 0 ? 66 : 52}%` }}
                />
                <div
                  className={`${shimmer} h-2.5 rounded-full`}
                  style={{ width: `${idx % 3 === 0 ? 42 : 34}%` }}
                />
              </div>
              <div className="flex shrink-0 items-center gap-2 pr-1">
                <div className={`${shimmer} h-6 w-6 rounded-full`} />
                <div className={`${shimmer} h-6 w-6 rounded-full`} />
              </div>
            </div>
          );
        }

        return (
          <div
            key={idx}
            className="liquid-glass flex items-center gap-3 rounded-[24px] p-2.5"
          >
            <div className={`${shimmer} h-12 w-12 shrink-0 rounded-[16px]`} />
            <div className="min-w-0 flex-1 space-y-2">
              <div
                className={`${shimmer} h-3.5 rounded-full`}
                style={{ width: `${idx % 2 === 0 ? 68 : 56}%` }}
              />
              <div
                className={`${shimmer} h-2.5 rounded-full`}
                style={{ width: `${idx % 3 === 0 ? 46 : 36}%` }}
              />
            </div>
            <div className="flex shrink-0 items-center gap-2 pr-1">
              <div className={`${shimmer} h-6 w-6 rounded-full`} />
              <div className={`${shimmer} h-6 w-6 rounded-full`} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function HomeShimmerSkeleton({ theme = 'glass' }: { theme?: ShimmerTheme }) {
  const shimmer = shimmerClassFor(theme);

  if (theme === 'hud') {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading songs">
        {/* Hero Banner Skeleton */}
        <section className="space-y-2.5">
          <div className="space-y-1.5 px-0.5">
            <div className={`${shimmer} h-2.5 w-40 rounded-sm`} />
            <div className={`${shimmer} h-5 w-48 rounded-sm`} />
          </div>
          <div className="hud-frame">
            <div className="hud-frame-inner relative h-[228px] w-full overflow-hidden p-4">
              <div className={`${shimmer} absolute inset-0`} />
              <div className="absolute inset-x-4 bottom-4 flex items-end justify-between gap-3">
                <div className="space-y-2">
                  <div className={`${shimmer} h-2.5 w-24 rounded-sm`} />
                  <div className={`${shimmer} h-5 w-44 rounded-sm`} />
                  <div className={`${shimmer} h-3 w-28 rounded-sm`} />
                </div>
                <div className={`${shimmer} h-11 w-11 shrink-0 rounded-full`} />
              </div>
            </div>
          </div>
        </section>

        {/* Horizontal Cut-Corner Rows */}
        {[0, 1].map((row) => (
          <section key={row} className="space-y-2.5">
            <div className="space-y-1.5 px-0.5">
              <div className={`${shimmer} h-2.5 w-28 rounded-sm`} />
              <div className={`${shimmer} h-4 w-36 rounded-sm`} />
            </div>
            <div className="no-scrollbar flex gap-3 overflow-hidden">
              {[0, 1, 2].map((card) => (
                <div key={card} className="hud-frame w-[144px] shrink-0">
                  <div className="hud-frame-inner space-y-2 p-2">
                    <div className={`${shimmer} aspect-square w-full`} />
                    <div className={`${shimmer} h-3 w-4/5 rounded-sm`} />
                    <div className={`${shimmer} h-2.5 w-3/5 rounded-sm`} />
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    );
  }

  if (theme === 'amoled') {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading songs">
        {/* Hero Cover Skeleton */}
        <div className="relative aspect-[16/11] w-full overflow-hidden rounded-[20px] bg-[#1A1A1A]">
          <div className={`${shimmer} absolute inset-0 rounded-[20px]`} />
          <div className="absolute right-4 bottom-4 left-4 flex items-end justify-between gap-3">
            <div className="space-y-2">
              <div className={`${shimmer} h-2.5 w-20 rounded-full`} />
              <div className={`${shimmer} h-5 w-44 rounded-full`} />
              <div className={`${shimmer} h-3 w-28 rounded-full`} />
            </div>
            <div className={`${shimmer} h-12 w-12 shrink-0 rounded-full`} />
          </div>
        </div>

        {/* Horizontal Playlist Rows */}
        {[0, 1].map((row) => (
          <section key={row} className="space-y-3">
            <div className="space-y-1.5">
              <div className={`${shimmer} h-2.5 w-32 rounded-full`} />
              <div className={`${shimmer} h-5 w-44 rounded-full`} />
            </div>
            <div className="no-scrollbar -mx-4 flex gap-3 overflow-hidden px-4">
              {[0, 1, 2].map((card) => (
                <div key={card} className="w-[146px] shrink-0 space-y-2">
                  <div className={`${shimmer} aspect-square w-full rounded-[20px]`} />
                  <div className={`${shimmer} h-3.5 w-4/5 rounded-full`} />
                  <div className={`${shimmer} h-2.5 w-3/5 rounded-full`} />
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-7" aria-busy="true" aria-label="Loading songs">
      {/* Jump Back In Skeleton */}
      <section className="space-y-3">
        <div className="space-y-1.5 px-0.5">
          <div className={`${shimmer} h-5 w-36 rounded-full`} />
          <div className={`${shimmer} h-3 w-48 rounded-full`} />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="liquid-glass flex items-center gap-2.5 rounded-[20px] p-1.5 pr-3"
            >
              <div className={`${shimmer} h-12 w-12 shrink-0 rounded-[14px]`} />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className={`${shimmer} h-3 w-4/5 rounded-full`} />
                <div className={`${shimmer} h-2.5 w-3/5 rounded-full`} />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Featured Spotlight Card Skeleton */}
      <div className="liquid-glass space-y-4 rounded-[30px] p-4">
        <div className="flex items-center gap-4">
          <div className={`${shimmer} h-24 w-24 shrink-0 rounded-[22px]`} />
          <div className="min-w-0 flex-1 space-y-2.5">
            <div className={`${shimmer} h-3 w-24 rounded-full`} />
            <div className={`${shimmer} h-5 w-4/5 rounded-full`} />
            <div className={`${shimmer} h-3.5 w-3/5 rounded-full`} />
            <div className={`${shimmer} h-3 w-2/5 rounded-full`} />
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <div className={`${shimmer} h-11 flex-1 rounded-full`} />
          <div className={`${shimmer} h-11 w-11 shrink-0 rounded-full`} />
          <div className={`${shimmer} h-11 w-11 shrink-0 rounded-full`} />
          <div className={`${shimmer} h-11 w-11 shrink-0 rounded-full`} />
        </div>
      </div>

      {/* Horizontal Card Row Skeleton */}
      <section className="space-y-3">
        <div className="space-y-1.5 px-0.5">
          <div className={`${shimmer} h-5 w-36 rounded-full`} />
          <div className={`${shimmer} h-3 w-28 rounded-full`} />
        </div>
        <div className="no-scrollbar flex gap-3 overflow-hidden">
          {[0, 1, 2].map((card) => (
            <div
              key={card}
              className="liquid-glass w-[152px] shrink-0 space-y-2.5 rounded-[26px] p-2.5"
            >
              <div className={`${shimmer} aspect-square w-full rounded-[20px]`} />
              <div className={`${shimmer} h-3.5 w-4/5 rounded-full`} />
              <div className={`${shimmer} h-2.5 w-3/5 rounded-full`} />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
