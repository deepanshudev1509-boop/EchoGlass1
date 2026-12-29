import { useCallback, useEffect, useRef, useState } from 'react';
import type { Song } from '../types';

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        options: {
          height?: string | number;
          width?: string | number;
          videoId?: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: () => void;
            onStateChange?: (event: { data: number }) => void;
            onError?: () => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState: {
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YTPlayerInstance {
  loadVideoById: (idOrOptions: string | { videoId: string; startSeconds?: number }) => void;
  cueVideoById: (idOrOptions: string | { videoId: string; startSeconds?: number }) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  setVolume: (volume: number) => void;
  getVolume: () => number;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  getIframe?: () => HTMLIFrameElement;
  destroy: () => void;
}

let ytApiPromise: Promise<void> | null = null;

function loadYouTubeIframeApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<void>((resolve, reject) => {
    const existing = document.getElementById('echoglass-yt-api');
    if (!existing) {
      const script = document.createElement('script');
      script.id = 'echoglass-yt-api';
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => reject(new Error('Failed to load YouTube IFrame API'));
      document.head.appendChild(script);
    }

    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevCallback?.();
      resolve();
    };

    window.setTimeout(() => {
      if (!window.YT?.Player) {
        reject(new Error('YouTube IFrame API timed out'));
      }
    }, 6000);
  });

  return ytApiPromise;
}

function applyIframePermissions(iframe: HTMLIFrameElement | null | undefined) {
  if (!iframe) return;
  iframe.setAttribute('allow', 'autoplay; encrypted-media');
  iframe.setAttribute('allowFullScreen', 'false');
}

interface UseYouTubePlayerOptions {
  currentSong: Song | null;
  onEnded: () => void;
}

export function useYouTubePlayer({ currentSong, onEnded }: UseYouTubePlayerOptions) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const ytReadyRef = useRef(false);
  const ytActiveAudioRef = useRef(false);
  const userInitiatedRef = useRef(false);
  const pendingSongRef = useRef<Song | null>(null);
  const lastLoadedIdRef = useRef<string | null>(null);
  const onEndedRef = useRef(onEnded);
  const currentSongRef = useRef<Song | null>(currentSong);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(100);
  const [isMuted, setIsMuted] = useState(false);
  const [isUsingFallbackClock, setIsUsingFallbackClock] = useState(false);

  const volumeRef = useRef(volume);
  const isMutedRef = useRef(isMuted);

  onEndedRef.current = onEnded;
  currentSongRef.current = currentSong;
  volumeRef.current = volume;
  isMutedRef.current = isMuted;

  const ensureAudioState = useCallback((player: YTPlayerInstance | null) => {
    if (!player) return;
    try {
      applyIframePermissions(player.getIframe?.());
      if (isMutedRef.current) {
        player.mute();
      } else {
        player.unMute();
        player.setVolume(volumeRef.current);
      }
    } catch {
      // Ignore transient YT API errors before frame settles
    }
  }, []);

  const loadAndPlaySongOnYT = useCallback(
    (song: Song, fromUserGesture: boolean) => {
      if (fromUserGesture) {
        userInitiatedRef.current = true;
      }
      pendingSongRef.current = song;

      const player = playerRef.current;
      if (!ytReadyRef.current || !player) {
        return false;
      }

      try {
        applyIframePermissions(player.getIframe?.());
        if (!isMutedRef.current) {
          player.unMute();
          player.setVolume(volumeRef.current);
        }
        player.loadVideoById({ videoId: song.id, startSeconds: 0 });
        lastLoadedIdRef.current = song.id;
        if (userInitiatedRef.current) {
          player.playVideo();
        }
        // Re-assert unmute + volume once playback command is queued
        window.setTimeout(() => {
          ensureAudioState(playerRef.current);
        }, 120);
        setIsUsingFallbackClock(false);
        pendingSongRef.current = null;
        return true;
      } catch {
        setIsUsingFallbackClock(true);
        return false;
      }
    },
    [ensureAudioState]
  );

  // Initialize hidden YouTube IFrame Player once (never autoplays before user clicks a song)
  useEffect(() => {
    let cancelled = false;

    loadYouTubeIframeApi()
      .then(() => {
        if (cancelled || !containerRef.current || !window.YT?.Player) return;

        // Clear any leftover node before creating player
        const mountEl = document.createElement('div');
        containerRef.current.innerHTML = '';
        containerRef.current.appendChild(mountEl);

        const player = new window.YT.Player(mountEl, {
          height: '200',
          width: '200',
          playerVars: {
            autoplay: 1,
            mute: 0,
            playsinline: 1,
            controls: 0,
            disablekb: 1,
            fs: 0,
            modestbranding: 1,
            rel: 0,
            enablejsapi: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              if (cancelled) return;
              ytReadyRef.current = true;
              playerRef.current = player;

              // Ensure iframe explicitly grants autoplay & encrypted-media
              const iframe =
                player.getIframe?.() ?? containerRef.current?.querySelector('iframe');
              applyIframePermissions(iframe);

              // Always unmute & set full volume on ready
              try {
                player.unMute();
                player.setVolume(100);
              } catch {
                // Ignore
              }
              volumeRef.current = 100;
              isMutedRef.current = false;
              setVolumeState(100);
              setIsMuted(false);
              setIsUsingFallbackClock(false);

              // Only play if the user already clicked a song while the API was loading
              const songToPlay = pendingSongRef.current || currentSongRef.current;
              if (songToPlay && userInitiatedRef.current) {
                try {
                  player.loadVideoById({ videoId: songToPlay.id, startSeconds: 0 });
                  lastLoadedIdRef.current = songToPlay.id;
                  player.unMute();
                  player.setVolume(100);
                  player.playVideo();
                  pendingSongRef.current = null;
                } catch {
                  setIsUsingFallbackClock(true);
                }
              }
            },
            onStateChange: (event) => {
              if (cancelled || !window.YT?.PlayerState) return;
              const { PLAYING, PAUSED, ENDED } = window.YT.PlayerState;
              if (event.data === PLAYING) {
                ytActiveAudioRef.current = true;
                setIsUsingFallbackClock(false);
                setIsPlaying(true);
                ensureAudioState(player);
                const ytDuration = player.getDuration();
                if (ytDuration > 0) setDuration(ytDuration);
              } else if (event.data === PAUSED) {
                setIsPlaying(false);
              } else if (event.data === ENDED) {
                onEndedRef.current();
              }
            },
            onError: () => {
              ytActiveAudioRef.current = false;
              setIsUsingFallbackClock(true);
            },
          },
        });

        playerRef.current = player;
        // Also apply allow attribute immediately on the injected iframe element
        window.setTimeout(() => {
          const iframe =
            player.getIframe?.() ?? containerRef.current?.querySelector('iframe');
          applyIframePermissions(iframe);
        }, 0);
      })
      .catch(() => {
        if (!cancelled) {
          ytReadyRef.current = false;
          setIsUsingFallbackClock(true);
        }
      });

    return () => {
      cancelled = true;
      try {
        playerRef.current?.destroy();
      } catch {
        // Ignore teardown issues
      }
      playerRef.current = null;
      ytReadyRef.current = false;
    };
  }, [ensureAudioState]);

  // Load new song when currentSong changes (triggered by user click or queue advance)
  useEffect(() => {
    if (!currentSong) {
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
      pendingSongRef.current = null;
      lastLoadedIdRef.current = null;
      return;
    }

    userInitiatedRef.current = true;
    setCurrentTime(0);
    setDuration(currentSong.duration || 200);
    setIsPlaying(true);

    // Avoid double-loading when activateSongWithSound already loaded this track inside the click gesture
    if (lastLoadedIdRef.current === currentSong.id && ytReadyRef.current) {
      return;
    }

    ytActiveAudioRef.current = false;
    const loaded = loadAndPlaySongOnYT(currentSong, true);
    if (!loaded) {
      setIsUsingFallbackClock(true);
    }
  }, [currentSong?.id, loadAndPlaySongOnYT]);

  // Sync progress ticker (reads YouTube time when available; only falls back if YT isn't active)
  useEffect(() => {
    if (!isPlaying || !currentSong) return;

    const timer = window.setInterval(() => {
      if (ytReadyRef.current && playerRef.current && ytActiveAudioRef.current) {
        try {
          const ytTime = playerRef.current.getCurrentTime();
          const ytDur = playerRef.current.getDuration();
          if (Number.isFinite(ytTime)) setCurrentTime(ytTime);
          if (Number.isFinite(ytDur) && ytDur > 0) setDuration(ytDur);
          return;
        } catch {
          // Fall through to local clock
        }
      }

      if (!isUsingFallbackClock) return;

      setCurrentTime((prev) => {
        const next = prev + 0.5;
        const limit = duration || currentSong.duration || 200;
        if (next >= limit) {
          window.setTimeout(() => onEndedRef.current(), 0);
          return 0;
        }
        return next;
      });
    }, 500);

    return () => window.clearInterval(timer);
  }, [isPlaying, currentSong, duration, isUsingFallbackClock]);

  // Called synchronously from song click handlers so browser allows unmuted audio
  const activateSongWithSound = useCallback(
    (song: Song) => {
      userInitiatedRef.current = true;
      setIsMuted(false);
      isMutedRef.current = false;
      const targetVol = volumeRef.current > 0 ? volumeRef.current : 100;
      setVolumeState(targetVol);
      volumeRef.current = targetVol;

      if (ytReadyRef.current && playerRef.current) {
        try {
          applyIframePermissions(playerRef.current.getIframe?.());
          playerRef.current.unMute();
          playerRef.current.setVolume(100);
          setVolumeState(100);
          volumeRef.current = 100;
          lastLoadedIdRef.current = song.id;
          ytActiveAudioRef.current = false;
          playerRef.current.loadVideoById({ videoId: song.id, startSeconds: 0 });
          playerRef.current.playVideo();
          setIsUsingFallbackClock(false);
        } catch {
          lastLoadedIdRef.current = null;
          // Will retry via effect
        }
      } else {
        pendingSongRef.current = song;
      }
    },
    []
  );

  const togglePlay = useCallback(() => {
    if (!currentSong) return;
    userInitiatedRef.current = true;
    setIsPlaying((prev) => {
      const next = !prev;
      if (ytReadyRef.current && playerRef.current) {
        try {
          if (next) {
            if (!isMutedRef.current) {
              playerRef.current.unMute();
              playerRef.current.setVolume(volumeRef.current);
            }
            playerRef.current.playVideo();
          } else {
            playerRef.current.pauseVideo();
          }
        } catch {
          // Ignore YT errors
        }
      }
      return next;
    });
  }, [currentSong]);

  const play = useCallback(() => {
    if (!currentSong) return;
    userInitiatedRef.current = true;
    setIsPlaying(true);
    if (ytReadyRef.current && playerRef.current) {
      try {
        if (!isMutedRef.current) {
          playerRef.current.unMute();
          playerRef.current.setVolume(volumeRef.current);
        }
        playerRef.current.playVideo();
      } catch {
        // Ignore
      }
    }
  }, [currentSong]);

  const pause = useCallback(() => {
    setIsPlaying(false);
    if (ytReadyRef.current && playerRef.current) {
      try {
        playerRef.current.pauseVideo();
      } catch {
        // Ignore
      }
    }
  }, []);

  const seekTo = useCallback(
    (seconds: number) => {
      const safe = Math.max(0, Math.min(seconds, duration || 200));
      setCurrentTime(safe);
      if (ytReadyRef.current && playerRef.current) {
        try {
          playerRef.current.seekTo(safe, true);
        } catch {
          // Ignore
        }
      }
    },
    [duration]
  );

  const setVolume = useCallback((nextVolume: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(nextVolume)));
    setVolumeState(clamped);
    volumeRef.current = clamped;

    const shouldMute = clamped === 0;
    setIsMuted(shouldMute);
    isMutedRef.current = shouldMute;

    if (ytReadyRef.current && playerRef.current) {
      try {
        if (shouldMute) {
          playerRef.current.mute();
        } else {
          playerRef.current.unMute();
          playerRef.current.setVolume(clamped);
        }
      } catch {
        // Ignore
      }
    }
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      isMutedRef.current = next;

      if (ytReadyRef.current && playerRef.current) {
        try {
          if (next) {
            playerRef.current.mute();
          } else {
            const restoreVol = volumeRef.current > 0 ? volumeRef.current : 100;
            if (volumeRef.current === 0) {
              setVolumeState(100);
              volumeRef.current = 100;
            }
            playerRef.current.unMute();
            playerRef.current.setVolume(restoreVol);
          }
        } catch {
          // Ignore
        }
      }
      return next;
    });
  }, []);

  return {
    containerRef,
    isPlaying,
    currentTime,
    duration,
    volume,
    isMuted,
    isUsingFallbackClock,
    activateSongWithSound,
    togglePlay,
    play,
    pause,
    seekTo,
    setVolume,
    toggleMute,
  };
}
