import { useEffect, useRef } from 'react';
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
  const handlersRef = useRef({ onPlay, onPause, onPrev, onNext, onSeek });
  const timeRef = useRef({ currentTime, duration });

  handlersRef.current = { onPlay, onPause, onPrev, onNext, onSeek };
  timeRef.current = { currentTime, duration };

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
        album: currentSong.album || 'EchoGlass',
        artwork: [
          { src: currentSong.thumbnail, sizes: '480x360', type: 'image/jpeg' },
          { src: fallbackAbsolute, sizes: '512x512', type: 'image/jpeg' },
        ],
      });
    } catch {
      // Some embedded browsers throw on MediaMetadata artwork options
    }
  }, [currentSong?.id, currentSong?.title, currentSong?.artist, currentSong?.album, currentSong?.thumbnail, currentSong?.fallbackCover]);

  // Sync playback state
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.playbackState = currentSong
      ? isPlaying
        ? 'playing'
        : 'paused'
      : 'none';
  }, [currentSong?.id, isPlaying]);

  // Register lock screen & earphone hardware buttons ONCE using refs (prevents mobile stutter)
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;

    const actions: Array<[MediaSessionAction, MediaSessionActionHandler]> = [
      ['play', () => handlersRef.current.onPlay()],
      ['pause', () => handlersRef.current.onPause()],
      ['previoustrack', () => handlersRef.current.onPrev()],
      ['nexttrack', () => handlersRef.current.onNext()],
      [
        'seekto',
        (details) => {
          if (typeof details.seekTime === 'number') {
            handlersRef.current.onSeek(details.seekTime);
          }
        },
      ],
      [
        'seekbackward',
        (details) => {
          const offset = details.seekOffset ?? 10;
          handlersRef.current.onSeek(Math.max(0, timeRef.current.currentTime - offset));
        },
      ],
      [
        'seekforward',
        (details) => {
          const offset = details.seekOffset ?? 10;
          handlersRef.current.onSeek(
            Math.min(timeRef.current.duration || 200, timeRef.current.currentTime + offset)
          );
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
  }, []);

  // Keep lock screen progress scrubber in sync cleanly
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
  }, [currentSong?.id, currentTime, duration]);
}
