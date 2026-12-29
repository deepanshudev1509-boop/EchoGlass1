import { useEffect } from 'react';
import type { Song } from '../types';

interface UseMediaSessionOptions {
  currentSong: Song | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  onPlay: () => void;
  onPause: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (seconds: number) => void;
}

export function useMediaSession({
  currentSong,
  isPlaying,
  currentTime,
  duration,
  onPlay,
  onPause,
  onPrev,
  onNext,
  onSeek,
}: UseMediaSessionOptions) {
  // Update lock screen metadata when song changes
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;

    if (!currentSong) {
      navigator.mediaSession.metadata = null;
      navigator.mediaSession.playbackState = 'none';
      return;
    }

    const fallbackAbsolute = currentSong.fallbackCover.startsWith('http')
      ? currentSong.fallbackCover
      : `${window.location.origin}${currentSong.fallbackCover}`;

    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentSong.title,
        artist: currentSong.artist,
        album: 'EchoGlass',
        artwork: [
          { src: currentSong.thumbnail, sizes: '480x360', type: 'image/jpeg' },
          { src: fallbackAbsolute, sizes: '512x512', type: 'image/jpeg' },
        ],
      });
    } catch {
      // Some embedded browsers throw on MediaMetadata artwork options
    }
  }, [currentSong]);

  // Sync playback state
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.playbackState = currentSong
      ? isPlaying
        ? 'playing'
        : 'paused'
      : 'none';
  }, [currentSong, isPlaying]);

  // Wire lock screen & earphone hardware buttons
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;

    const actions: Array<[MediaSessionAction, MediaSessionActionHandler | null]> = [
      ['play', () => onPlay()],
      ['pause', () => onPause()],
      ['previoustrack', () => onPrev()],
      ['nexttrack', () => onNext()],
      [
        'seekto',
        (details) => {
          if (typeof details.seekTime === 'number') {
            onSeek(details.seekTime);
          }
        },
      ],
      [
        'seekbackward',
        (details) => {
          const offset = details.seekOffset ?? 10;
          onSeek(Math.max(0, currentTime - offset));
        },
      ],
      [
        'seekforward',
        (details) => {
          const offset = details.seekOffset ?? 10;
          onSeek(Math.min(duration || 200, currentTime + offset));
        },
      ],
    ];

    for (const [action, handler] of actions) {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {
        // Ignore unsupported action handlers
      }
    }

    return () => {
      for (const [action] of actions) {
        try {
          navigator.mediaSession.setActionHandler(action, null);
        } catch {
          // Ignore
        }
      }
    };
  }, [onPlay, onPause, onPrev, onNext, onSeek, currentTime, duration]);

  // Keep lock screen progress scrubber in sync
  useEffect(() => {
    if (
      !('mediaSession' in navigator) ||
      typeof navigator.mediaSession.setPositionState !== 'function' ||
      !currentSong ||
      !duration ||
      duration <= 0
    ) {
      return;
    }

    try {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate: 1,
        position: Math.max(0, Math.min(currentTime, duration)),
      });
    } catch {
      // Ignore transient invalid position states
    }
  }, [currentSong, currentTime, duration]);
}
