import { Heart, Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const BURST_ANGLES = [0, 60, 120, 180, 240, 300];

export function HeartBurstButton({
  isLiked,
  onClick,
  ariaLabel,
  className = '',
  iconClassName = 'h-[18px] w-[18px]',
  likedColor = 'var(--accent-color)',
  unlikedColor = '#ffffff',
}: {
  isLiked: boolean;
  onClick: () => void;
  ariaLabel: string;
  className?: string;
  iconClassName?: string;
  likedColor?: string;
  unlikedColor?: string;
}) {
  const [burstKey, setBurstKey] = useState(0);
  const prevLikedRef = useRef(isLiked);

  useEffect(() => {
    if (isLiked && !prevLikedRef.current) {
      setBurstKey((k) => k + 1);
    }
    prevLikedRef.current = isLiked;
  }, [isLiked]);

  const handleClick = () => {
    if (!isLiked) {
      setBurstKey((k) => k + 1);
    }
    onClick();
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={ariaLabel}
      className={`eg-spring-btn relative overflow-visible ${className}`}
    >
      {burstKey > 0 && (
        <span
          key={burstKey}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          <span
            className="eg-heart-ring absolute h-7 w-7 rounded-full"
            style={{ borderColor: likedColor }}
          />
          {BURST_ANGLES.map((angle, i) => (
            <span
              key={angle}
              className="eg-heart-dot absolute h-1.5 w-1.5 rounded-full"
              style={{
                backgroundColor: likedColor,
                ['--eg-angle' as string]: `${angle}deg`,
                animationDelay: `${i * 18}ms`,
              }}
            />
          ))}
        </span>
      )}
      <Heart
        key={isLiked ? `liked-${burstKey}` : 'unliked'}
        className={`${iconClassName} transition-colors duration-200 ${
          isLiked && burstKey > 0 ? 'eg-heart-pop' : ''
        }`}
        style={{
          color: isLiked ? likedColor : unlikedColor,
          fill: isLiked ? likedColor : 'none',
        }}
      />
    </button>
  );
}

export function MorphPlayPause({
  isPlaying,
  className = 'h-7 w-7',
  playOffsetClass = 'ml-0.5',
}: {
  isPlaying: boolean;
  className?: string;
  playOffsetClass?: string;
}) {
  return (
    <span className="relative inline-flex items-center justify-center" aria-hidden="true">
      <Pause
        className={`${className} fill-current transition-all duration-250 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
          isPlaying ? 'scale-100 rotate-0 opacity-100' : 'scale-50 -rotate-45 opacity-0'
        }`}
      />
      <Play
        className={`${className} ${playOffsetClass} absolute fill-current transition-all duration-250 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
          isPlaying ? 'scale-50 rotate-45 opacity-0' : 'scale-100 rotate-0 opacity-100'
        }`}
      />
    </span>
  );
}
