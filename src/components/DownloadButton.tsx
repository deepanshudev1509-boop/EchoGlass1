import { CheckCircle2, Download, RotateCw } from 'lucide-react';
import type { Song } from '../types';

export interface DownloadState {
  status: 'idle' | 'downloading' | 'downloaded' | 'error';
  progress: number;
}

interface DownloadButtonProps {
  song: Song;
  state: DownloadState;
  onDownload: (song: Song) => void;
  size?: 'sm' | 'md';
  variant?: 'ghost' | 'glass';
}

export function DownloadButton({
  song,
  state,
  onDownload,
  size = 'sm',
  variant = 'ghost',
}: DownloadButtonProps) {
  const dim = size === 'md' ? 'h-10 w-10' : 'h-9 w-9';
  const iconDim = size === 'md' ? 'h-[18px] w-[18px]' : 'h-[16px] w-[16px]';
  const baseClass =
    variant === 'glass'
      ? `liquid-glass-button flex ${dim} shrink-0 items-center justify-center rounded-full transition-transform active:scale-90`
      : `flex ${dim} shrink-0 items-center justify-center rounded-full transition-transform active:scale-90`;

  if (state.status === 'downloaded') {
    return (
      <span
        className={baseClass}
        role="img"
        aria-label="Downloaded for offline play"
        title="Downloaded"
        style={variant === 'glass' ? { borderColor: 'rgba(52, 211, 153, 0.5)' } : undefined}
      >
        <CheckCircle2 className={iconDim} style={{ color: '#34d399' }} />
      </span>
    );
  }

  if (state.status === 'downloading') {
    const pct = Math.max(0, Math.min(100, Math.round(state.progress)));
    const radius = 12;
    const circumference = 2 * Math.PI * radius;
    const dashOffset = circumference * (1 - pct / 100);
    return (
      <span
        className={`relative flex ${dim} shrink-0 items-center justify-center rounded-full`}
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Downloading ${pct}%`}
      >
        <svg className="h-7 w-7 -rotate-90" viewBox="0 0 30 30">
          <circle
            cx="15"
            cy="15"
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.2)"
            strokeWidth="2.5"
          />
          <circle
            cx="15"
            cy="15"
            r={radius}
            fill="none"
            stroke="var(--accent-color)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
          />
        </svg>
        <span
          className="absolute text-[8.5px] font-bold tabular-nums"
          style={{ color: variant === 'glass' ? '#ffffff' : 'var(--text-primary)' }}
        >
          {pct}%
        </span>
      </span>
    );
  }

  if (state.status === 'error') {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onDownload(song);
        }}
        aria-label="Download failed, tap to retry"
        title="Download failed, tap to retry"
        className={baseClass}
        style={{
          color: '#fb7185',
          backgroundColor: variant === 'glass' ? 'rgba(244, 63, 94, 0.2)' : 'rgba(244, 63, 94, 0.14)',
        }}
      >
        <RotateCw className={iconDim} />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onDownload(song);
      }}
      aria-label={`Download ${song.title}`}
      title="Download for offline play"
      className={baseClass}
      style={{ color: variant === 'glass' ? '#ffffff' : 'var(--text-secondary)' }}
    >
      <Download className={iconDim} />
    </button>
  );
}
