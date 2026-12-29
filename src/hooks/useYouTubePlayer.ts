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
            onPlaybackQualityChange?: (event: { data: string }) => void;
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

type YTQuality = 'tiny' | 'small' | 'medium' | 'large' | 'hd720' | 'hd1080' | 'default';

interface YTPlayerInstance {
  loadVideoById: (
    idOrOptions:
      | string
      | { videoId: string; startSeconds?: number; suggestedQuality?: YTQuality }
  ) => void;
  cueVideoById: (
    idOrOptions:
      | string
      | { videoId: string; startSeconds?: number; suggestedQuality?: YTQuality }
  ) => void;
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
  setPlaybackQuality?: (suggestedQuality: YTQuality) => void;
  getAvailableQualityLevels?: () => string[];
  getPlayerState?: () => number;
  getIframe?: () => HTMLIFrameElement;
  destroy: () => void;
}

const STALL_TIMEOUT_MS = 5000;
const MAX_STALL_RETRIES = 3;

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

function resolveTargetQuality(
  player: YTPlayerInstance | null,
  dataSaver: boolean
): YTQuality {
  if (!player) return dataSaver ? 'small' : 'medium';

  try {
    const levels = player.getAvailableQualityLevels?.() ?? [];
    if (dataSaver) {
      if (levels.includes('tiny')) return 'tiny';
      if (levels.includes('small')) return 'small';
      return 'small';
    }
    if (levels.includes('medium')) return 'medium';
    if (levels.includes('small')) return 'small';
    return 'medium';
  } catch {
    return dataSaver ? 'small' : 'medium';
  }
}

function applyQuality(player: YTPlayerInstance | null, dataSaver: boolean) {
  if (!player?.setPlaybackQuality) return;
  try {
    const target = resolveTargetQuality(player, dataSaver);
    player.setPlaybackQuality(target);
  } catch {
    // Ignore transient YT API errors before metadata loads
  }
}

interface UseYouTubePlayerOptions {
  currentSong: Song | null;
  nextSong?: Song | null;
  dataSaver?: boolean;
  onEnded: () => void;
}

export function useYouTubePlayer({
  currentSong,
  nextSong = null,
  dataSaver = true,
  onEnded,
}: UseYouTubePlayerOptions) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const preloadContainerRef = useRef<HTMLDivElement | null>(null);

  // Single persistent primary player + single persistent muted preloader
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const preloadPlayerRef = useRef<YTPlayerInstance | null>(null);

  const ytReadyRef = useRef(false);
  const preloadReadyRef = useRef(false);
  const ytActiveAudioRef = useRef(false);
  const userInitiatedRef = useRef(false);
  const pendingSongRef = useRef<Song | null>(null);
  const pendingNextSongRef = useRef<Song | null>(null);
  const lastLoadedIdRef = useRef<string | null>(null);
  const lastPreloadedIdRef = useRef<string | null>(null);

  const onEndedRef = useRef(onEnded);
  const currentSongRef = useRef<Song | null>(currentSong);
  const dataSaverRef = useRef<boolean>(dataSaver);

  // Buffering / stall recovery refs (resumes from exact stopped timestamp)
  const bufferingTimerRef = useRef<number | null>(null);
  const lastGoodTimeRef = useRef<number>(0);
  const lastProgressTickAtRef = useRef<number>(Date.now());
  const stallRetryCountRef = useRef<number>(0);
  const isRecoveringRef = useRef<boolean>(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(100);
  const [isMuted, setIsMuted] = useState(false);
  const [isUsingFallbackClock, setIsUsingFallbackClock] = useState(false);

  const volumeRef = useRef(volume);
  const isMutedRef = useRef(isMuted);
  const isPlayingRef = useRef(isPlaying);

  onEndedRef.current = onEnded;
  currentSongRef.current = currentSong;
  volumeRef.current = volume;
  isMutedRef.current = isMuted;
  isPlayingRef.current = isPlaying;
  dataSaverRef.current = dataSaver;

  const clearBufferingWatchdog = useCallback(() => {
    if (bufferingTimerRef.current !== null) {
      window.clearTimeout(bufferingTimerRef.current);
      bufferingTimerRef.current = null;
    }
  }, []);

  const ensureAudioAndQuality = useCallback((player: YTPlayerInstance | null) => {
    if (!player) return;
    try {
      applyIframePermissions(player.getIframe?.());
      applyQuality(player, dataSaverRef.current);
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

  // Reloads the current track inside the SAME single player at the exact stuck timestamp
  const recoverFromStall = useCallback(() => {
    const player = playerRef.current;
    const song = currentSongRef.current;
    if (!ytReadyRef.current || !player || !song || !isPlayingRef.current) return;
    if (isRecoveringRef.current) return;
    if (stallRetryCountRef.current >= MAX_STALL_RETRIES) return;

    let ytPos = 0;
    try {
      const t = player.getCurrentTime();
      if (Number.isFinite(t) && t > 0) ytPos = t;
    } catch {
      // Fall back to lastGoodTimeRef
    }

    const resumeAt = Math.max(0, Math.max(ytPos, lastGoodTimeRef.current));
    const quality = resolveTargetQuality(player, dataSaverRef.current);

    isRecoveringRef.current = true;
    stallRetryCountRef.current += 1;
    lastProgressTickAtRef.current = Date.now();

    try {
      applyIframePermissions(player.getIframe?.());
      player.loadVideoById({
        videoId: song.id,
        startSeconds: resumeAt,
        suggestedQuality: quality,
      });
      applyQuality(player, dataSaverRef.current);
      if (!isMutedRef.current) {
        player.unMute();
        player.setVolume(volumeRef.current);
      }
      player.playVideo();

      window.setTimeout(() => {
        ensureAudioAndQuality(playerRef.current);
      }, 250);
    } catch {
      // Keep playing state for next poll retry
    } finally {
      window.setTimeout(() => {
        isRecoveringRef.current = false;
      }, 900);
    }
  }, [ensureAudioAndQuality]);

  const scheduleBufferingWatchdog = useCallback(() => {
    clearBufferingWatchdog();
    if (!isPlayingRef.current) return;
    bufferingTimerRef.current = window.setTimeout(() => {
      bufferingTimerRef.current = null;
      if (!isPlayingRef.current || !ytReadyRef.current || !playerRef.current) return;
      try {
        const state = playerRef.current.getPlayerState?.();
        const BUFFERING = window.YT?.PlayerState?.BUFFERING ?? 3;
        if (state === BUFFERING) {
          recoverFromStall();
        }
      } catch {
        recoverFromStall();
      }
    }, STALL_TIMEOUT_MS);
  }, [clearBufferingWatchdog, recoverFromStall]);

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
        clearBufferingWatchdog();
        stallRetryCountRef.current = 0;
        lastGoodTimeRef.current = 0;
        lastProgressTickAtRef.current = Date.now();

        applyIframePermissions(player.getIframe?.());
        if (!isMutedRef.current) {
          player.unMute();
          player.setVolume(volumeRef.current);
        }

        const quality = resolveTargetQuality(player, dataSaverRef.current);
        player.loadVideoById({
          videoId: song.id,
          startSeconds: 0,
          suggestedQuality: quality,
        });
        applyQuality(player, dataSaverRef.current);
        lastLoadedIdRef.current = song.id;

        if (userInitiatedRef.current) {
          player.playVideo();
        }

        // Re-assert quality + unmute + volume once YouTube finishes reading track metadata
        window.setTimeout(() => {
          ensureAudioAndQuality(playerRef.current);
        }, 180);
        window.setTimeout(() => {
          applyQuality(playerRef.current, dataSaverRef.current);
        }, 900);

        setIsUsingFallbackClock(false);
        pendingSongRef.current = null;
        return true;
      } catch {
        setIsUsingFallbackClock(true);
        return false;
      }
    },
    [clearBufferingWatchdog, ensureAudioAndQuality]
  );

  const cueNextTrackOnPreloader = useCallback((song: Song | null) => {
    pendingNextSongRef.current = song;
    if (!song) return;

    // Warm thumbnail cache immediately
    if (song.thumbnail) {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.src = song.thumbnail;
    }

    const preloader = preloadPlayerRef.current;
    if (!preloadReadyRef.current || !preloader) return;
    if (lastPreloadedIdRef.current === song.id) return;

    try {
      const quality = resolveTargetQuality(preloader, dataSaverRef.current);
      preloader.mute();
      preloader.cueVideoById({
        videoId: song.id,
        startSeconds: 0,
        suggestedQuality: quality,
      });
      applyQuality(preloader, dataSaverRef.current);
      lastPreloadedIdRef.current = song.id;
    } catch {
      // Preloading is best-effort
    }
  }, []);

  // Initialize SINGLE persistent primary player + SINGLE muted preloader once on mount
  useEffect(() => {
    let cancelled = false;

    loadYouTubeIframeApi()
      .then(() => {
        if (cancelled || !containerRef.current || !window.YT?.Player) return;

        // Primary audio player (created ONCE, never recreated per song)
        const mountEl = document.createElement('div');
        containerRef.current.innerHTML = '';
        containerRef.current.appendChild(mountEl);

        const initialQuality: YTQuality = dataSaverRef.current ? 'small' : 'medium';

        const player = new window.YT.Player(mountEl, {
          height: '200',
          width: '200',
          playerVars: {
            autoplay: 0,
            mute: 0,
            playsinline: 1,
            controls: 0,
            disablekb: 1,
            fs: 0,
            modestbranding: 1,
            rel: 0,
            iv_load_policy: 3,
            enablejsapi: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              if (cancelled) return;
              ytReadyRef.current = true;
              playerRef.current = player;

              const iframe =
                player.getIframe?.() ?? containerRef.current?.querySelector('iframe');
              applyIframePermissions(iframe);

              try {
                player.unMute();
                player.setVolume(100);
                applyQuality(player, dataSaverRef.current);
              } catch {
                // Ignore
              }
              volumeRef.current = 100;
              isMutedRef.current = false;
              setVolumeState(100);
              setIsMuted(false);
              setIsUsingFallbackClock(false);

              // Only play if the user explicitly clicked a song while API was loading
              const songToPlay = pendingSongRef.current || currentSongRef.current;
              if (songToPlay && userInitiatedRef.current) {
                try {
                  player.loadVideoById({
                    videoId: songToPlay.id,
                    startSeconds: 0,
                    suggestedQuality: resolveTargetQuality(player, dataSaverRef.current),
                  });
                  lastLoadedIdRef.current = songToPlay.id;
                  player.unMute();
                  player.setVolume(100);
                  applyQuality(player, dataSaverRef.current);
                  player.playVideo();
                  pendingSongRef.current = null;
                } catch {
                  setIsUsingFallbackClock(true);
                }
              }
            },
            onStateChange: (event) => {
              if (cancelled || !window.YT?.PlayerState) return;
              const { PLAYING, PAUSED, ENDED, BUFFERING, CUED } = window.YT.PlayerState;

              if (event.data === PLAYING) {
                clearBufferingWatchdog();
                ytActiveAudioRef.current = true;
                lastProgressTickAtRef.current = Date.now();
                setIsUsingFallbackClock(false);
                setIsPlaying(true);
                ensureAudioAndQuality(player);
                const ytDuration = player.getDuration();
                if (ytDuration > 0) setDuration(ytDuration);
              } else if (event.data === BUFFERING) {
                applyQuality(player, dataSaverRef.current);
                if (isPlayingRef.current) {
                  scheduleBufferingWatchdog();
                }
              } else if (event.data === CUED) {
                applyQuality(player, dataSaverRef.current);
              } else if (event.data === PAUSED) {
                clearBufferingWatchdog();
                setIsPlaying(false);
              } else if (event.data === ENDED) {
                clearBufferingWatchdog();
                stallRetryCountRef.current = 0;
                onEndedRef.current();
              }
            },
            onPlaybackQualityChange: () => {
              // If YouTube automatically bumped quality upward, pull it back down immediately
              applyQuality(player, dataSaverRef.current);
            },
            onError: () => {
              clearBufferingWatchdog();
              ytActiveAudioRef.current = false;
              setIsUsingFallbackClock(true);
            },
          },
        });

        playerRef.current = player;

        window.setTimeout(() => {
          const iframe =
            player.getIframe?.() ?? containerRef.current?.querySelector('iframe');
          applyIframePermissions(iframe);
        }, 0);

        // Lightweight hidden muted preloader player (warms next song metadata, never plays audio)
        if (preloadContainerRef.current) {
          const preloadEl = document.createElement('div');
          preloadContainerRef.current.innerHTML = '';
          preloadContainerRef.current.appendChild(preloadEl);

          const preloader = new window.YT.Player(preloadEl, {
            height: '120',
            width: '120',
            playerVars: {
              autoplay: 0,
              mute: 1,
              playsinline: 1,
              controls: 0,
              disablekb: 1,
              fs: 0,
              rel: 0,
              iv_load_policy: 3,
              enablejsapi: 1,
              origin: window.location.origin,
            },
            events: {
              onReady: () => {
                if (cancelled) return;
                preloadReadyRef.current = true;
                preloadPlayerRef.current = preloader;
                try {
                  preloader.mute();
                  preloader.setPlaybackQuality?.(initialQuality);
                } catch {
                  // Ignore
                }
                if (pendingNextSongRef.current) {
                  cueNextTrackOnPreloader(pendingNextSongRef.current);
                }
              },
            },
          });

          preloadPlayerRef.current = preloader;
        }
      })
      .catch(() => {
        if (!cancelled) {
          ytReadyRef.current = false;
          setIsUsingFallbackClock(true);
        }
      });

    return () => {
      cancelled = true;
      clearBufferingWatchdog();
      try {
        playerRef.current?.destroy();
      } catch {
        // Ignore teardown issues
      }
      try {
        preloadPlayerRef.current?.destroy();
      } catch {
        // Ignore teardown issues
      }
      playerRef.current = null;
      preloadPlayerRef.current = null;
      ytReadyRef.current = false;
      preloadReadyRef.current = false;
    };
    // Empty dependency array guarantees ONE persistent player for the entire app session
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Immediately enforce new quality when user toggles Data Saver in Settings
  useEffect(() => {
    if (ytReadyRef.current && playerRef.current) {
      applyQuality(playerRef.current, dataSaver);
    }
    if (preloadReadyRef.current && preloadPlayerRef.current) {
      applyQuality(preloadPlayerRef.current, dataSaver);
    }
  }, [dataSaver]);

  // Switch songs inside the SAME persistent player when currentSong changes
  useEffect(() => {
    if (!currentSong) {
      clearBufferingWatchdog();
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
      pendingSongRef.current = null;
      lastLoadedIdRef.current = null;
      lastGoodTimeRef.current = 0;
      stallRetryCountRef.current = 0;
      return;
    }

    userInitiatedRef.current = true;
    setCurrentTime(0);
    setDuration(currentSong.duration || 200);
    setIsPlaying(true);
    lastGoodTimeRef.current = 0;
    lastProgressTickAtRef.current = Date.now();
    stallRetryCountRef.current = 0;

    // Avoid double-loading when activateSongWithSound already loaded this track inside the click gesture
    if (lastLoadedIdRef.current === currentSong.id && ytReadyRef.current) {
      return;
    }

    ytActiveAudioRef.current = false;
    const loaded = loadAndPlaySongOnYT(currentSong, true);
    if (!loaded) {
      setIsUsingFallbackClock(true);
    }
  }, [currentSong?.id, clearBufferingWatchdog, loadAndPlaySongOnYT]);

  // Pre-cue next song in queue so track transitions start smoothly without stalling
  useEffect(() => {
    if (!nextSong || nextSong.id === currentSong?.id) return;
    cueNextTrackOnPreloader(nextSong);
  }, [nextSong?.id, currentSong?.id, cueNextTrackOnPreloader]);

  // Sync progress ticker + silent stall detection (if stuck >5s while playing, resume from exact position)
  useEffect(() => {
    if (!isPlaying || !currentSong) return;

    const timer = window.setInterval(() => {
      if (ytReadyRef.current && playerRef.current && ytActiveAudioRef.current) {
        try {
          const ytTime = playerRef.current.getCurrentTime();
          const ytDur = playerRef.current.getDuration();
          if (Number.isFinite(ytTime)) {
            if (ytTime > lastGoodTimeRef.current + 0.15) {
              lastGoodTimeRef.current = ytTime;
              lastProgressTickAtRef.current = Date.now();
              stallRetryCountRef.current = 0;
              clearBufferingWatchdog();
            } else if (Date.now() - lastProgressTickAtRef.current > STALL_TIMEOUT_MS + 300) {
              // Silent stall safety net: resume from exact stopped timestamp
              recoverFromStall();
            }
            setCurrentTime(ytTime);
          }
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
  }, [isPlaying, currentSong, duration, isUsingFallbackClock, clearBufferingWatchdog, recoverFromStall]);

  // Called synchronously from song click handlers so browser allows unmuted audio
  const activateSongWithSound = useCallback(
    (song: Song) => {
      userInitiatedRef.current = true;
      setIsMuted(false);
      isMutedRef.current = false;
      const targetVol = volumeRef.current > 0 ? volumeRef.current : 100;
      setVolumeState(targetVol);
      volumeRef.current = targetVol;

      clearBufferingWatchdog();
      stallRetryCountRef.current = 0;
      lastGoodTimeRef.current = 0;
      lastProgressTickAtRef.current = Date.now();

      if (ytReadyRef.current && playerRef.current) {
        try {
          applyIframePermissions(playerRef.current.getIframe?.());
          playerRef.current.unMute();
          playerRef.current.setVolume(100);
          setVolumeState(100);
          volumeRef.current = 100;
          lastLoadedIdRef.current = song.id;
          ytActiveAudioRef.current = false;
          const quality = resolveTargetQuality(playerRef.current, dataSaverRef.current);
          playerRef.current.loadVideoById({
            videoId: song.id,
            startSeconds: 0,
            suggestedQuality: quality,
          });
          applyQuality(playerRef.current, dataSaverRef.current);
          playerRef.current.playVideo();
          window.setTimeout(() => {
            applyQuality(playerRef.current, dataSaverRef.current);
          }, 250);
          setIsUsingFallbackClock(false);
        } catch {
          lastLoadedIdRef.current = null;
          // Will retry via effect
        }
      } else {
        pendingSongRef.current = song;
      }
    },
    [clearBufferingWatchdog]
  );

  const togglePlay = useCallback(() => {
    if (!currentSong) return;
    userInitiatedRef.current = true;
    setIsPlaying((prev) => {
      const next = !prev;
      if (ytReadyRef.current && playerRef.current) {
        try {
          if (next) {
            lastProgressTickAtRef.current = Date.now();
            if (!isMutedRef.current) {
              playerRef.current.unMute();
              playerRef.current.setVolume(volumeRef.current);
            }
            applyQuality(playerRef.current, dataSaverRef.current);
            playerRef.current.playVideo();
          } else {
            clearBufferingWatchdog();
            playerRef.current.pauseVideo();
          }
        } catch {
          // Ignore YT errors
        }
      }
      return next;
    });
  }, [currentSong, clearBufferingWatchdog]);

  const play = useCallback(() => {
    if (!currentSong) return;
    userInitiatedRef.current = true;
    lastProgressTickAtRef.current = Date.now();
    setIsPlaying(true);
    if (ytReadyRef.current && playerRef.current) {
      try {
        if (!isMutedRef.current) {
          playerRef.current.unMute();
          playerRef.current.setVolume(volumeRef.current);
        }
        applyQuality(playerRef.current, dataSaverRef.current);
        playerRef.current.playVideo();
      } catch {
        // Ignore
      }
    }
  }, [currentSong]);

  const pause = useCallback(() => {
    clearBufferingWatchdog();
    setIsPlaying(false);
    if (ytReadyRef.current && playerRef.current) {
      try {
        playerRef.current.pauseVideo();
      } catch {
        // Ignore
      }
    }
  }, [clearBufferingWatchdog]);

  const seekTo = useCallback(
    (seconds: number) => {
      const safe = Math.max(0, Math.min(seconds, duration || 200));
      setCurrentTime(safe);
      lastGoodTimeRef.current = safe;
      lastProgressTickAtRef.current = Date.now();
      stallRetryCountRef.current = 0;
      if (ytReadyRef.current && playerRef.current) {
        try {
          playerRef.current.seekTo(safe, true);
          applyQuality(playerRef.current, dataSaverRef.current);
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
    preloadContainerRef,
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
