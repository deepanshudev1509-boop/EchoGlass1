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
            onError?: (event: { data: number }) => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState: {
        UNSTARTED: number;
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
  getPlayerState?: () => number;
  getIframe?: () => HTMLIFrameElement;
  destroy: () => void;
}

const STALL_TIMEOUT_MS = 12000;
const SILENT_STALL_TIMEOUT_MS = 15000;
const MAX_STALL_RETRIES = 3;
const MAX_CONSECUTIVE_SKIP_ERRORS = 5;
const PRELOAD_THUMB_AFTER_SECONDS = 8;

let ytApiPromise: Promise<void> | null = null;

function loadYouTubeIframeApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<void>((resolve, reject) => {
    const existing = document.getElementById('echoglass-yt-api');
    if (existing && !window.YT?.Player) {
      existing.remove();
    }

    const script = document.createElement('script');
    script.id = 'echoglass-yt-api';
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;

    let settled = false;
    const finishResolve = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const finishReject = (err: Error) => {
      if (settled) return;
      settled = true;
      // Clear cached promise so subsequent clicks can retry cleanly
      ytApiPromise = null;
      script.remove();
      reject(err);
    };

    script.onerror = () => finishReject(new Error('Failed to load YouTube IFrame API'));
    document.head.appendChild(script);

    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevCallback?.();
      finishResolve();
    };

    window.setTimeout(() => {
      if (window.YT?.Player) {
        finishResolve();
      } else {
        finishReject(new Error('YouTube IFrame API timed out'));
      }
    }, 10000);
  });

  return ytApiPromise;
}

function applyIframePermissionsOnce(iframe: HTMLIFrameElement | null | undefined) {
  if (!iframe || iframe.dataset.permsApplied === '1') return;
  iframe.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture');
  iframe.setAttribute('allowFullScreen', 'false');
  iframe.dataset.permsApplied = '1';
}

function getSuggestedQuality(dataSaver: boolean): YTQuality {
  // Let YouTube's native ABR handle smooth switching when Data Saver is off;
  // only hint 'small' on load when Data Saver is explicitly enabled.
  return dataSaver ? 'small' : 'default';
}

function getSafePlayerVars(): Record<string, string | number> {
  const vars: Record<string, string | number> = {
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
  };

  // Only pass origin for standard http(s) origins (avoids Capacitor custom scheme mismatches)
  const origin = window.location.origin;
  if (origin && (origin.startsWith('https://') || origin.startsWith('http://'))) {
    vars.origin = origin;
  }
  return vars;
}

interface UseYouTubePlayerOptions {
  currentSong: Song | null;
  nextSong?: Song | null;
  dataSaver?: boolean;
  backgroundPlay?: boolean;
  onEnded: () => void;
  onSkipUnplayable?: (song: Song, reason: string) => void;
}

export function useYouTubePlayer({
  currentSong,
  nextSong = null,
  dataSaver = true,
  backgroundPlay = true,
  onEnded,
  onSkipUnplayable,
}: UseYouTubePlayerOptions) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Single persistent YouTube player (no competing hidden preloader iframe)
  const playerRef = useRef<YTPlayerInstance | null>(null);

  const ytReadyRef = useRef(false);
  const ytActiveAudioRef = useRef(false);
  const userInitiatedRef = useRef(false);
  const pendingSongRef = useRef<Song | null>(null);
  const lastLoadedIdRef = useRef<string | null>(null);
  const preloadedThumbIdRef = useRef<string | null>(null);

  const onEndedRef = useRef(onEnded);
  const onSkipUnplayableRef = useRef(onSkipUnplayable);
  const currentSongRef = useRef<Song | null>(currentSong);
  const nextSongRef = useRef<Song | null>(nextSong);
  const dataSaverRef = useRef<boolean>(dataSaver);
  const backgroundPlayRef = useRef<boolean>(backgroundPlay);
  const bgResumeTimerRef = useRef<number | null>(null);
  const bgResumeAttemptsRef = useRef<number>(0);

  // Non-destructive buffering & recovery refs
  const bufferingTimerRef = useRef<number | null>(null);
  const lastGoodTimeRef = useRef<number>(0);
  const lastUiTimeRef = useRef<number>(0);
  const lastProgressTickAtRef = useRef<number>(Date.now());
  const stallRetryCountRef = useRef<number>(0);
  const isRecoveringRef = useRef<boolean>(false);
  const isBufferingRef = useRef<boolean>(false);
  const consecutiveErrorsRef = useRef<number>(0);
  const errorSkipTimerRef = useRef<number | null>(null);
  const transientErrorRetriedForRef = useRef<string | null>(null);
  const intendedPlayRef = useRef<boolean>(false);
  const pausedByUserRef = useRef<boolean>(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(100);
  const [isMuted, setIsMuted] = useState(false);
  const [isUsingFallbackClock, setIsUsingFallbackClock] = useState(false);

  const volumeRef = useRef(volume);
  const isMutedRef = useRef(isMuted);
  const isPlayingRef = useRef(isPlaying);
  const durationRef = useRef(duration);

  onEndedRef.current = onEnded;
  onSkipUnplayableRef.current = onSkipUnplayable;
  currentSongRef.current = currentSong;
  nextSongRef.current = nextSong;
  volumeRef.current = volume;
  isMutedRef.current = isMuted;
  isPlayingRef.current = isPlaying;
  durationRef.current = duration;
  dataSaverRef.current = dataSaver;
  backgroundPlayRef.current = backgroundPlay;

  const clearBufferingWatchdog = useCallback(() => {
    if (bufferingTimerRef.current !== null) {
      window.clearTimeout(bufferingTimerRef.current);
      bufferingTimerRef.current = null;
    }
  }, []);

  const clearBgResumeTimer = useCallback(() => {
    if (bgResumeTimerRef.current !== null) {
      window.clearTimeout(bgResumeTimerRef.current);
      bgResumeTimerRef.current = null;
    }
  }, []);

  const clearErrorSkipTimer = useCallback(() => {
    if (errorSkipTimerRef.current !== null) {
      window.clearTimeout(errorSkipTimerRef.current);
      errorSkipTimerRef.current = null;
    }
  }, []);

  const ensureAudioState = useCallback((player: YTPlayerInstance | null) => {
    if (!player) return;
    try {
      if (isMutedRef.current) {
        if (!player.isMuted?.()) player.mute();
      } else {
        if (player.isMuted?.()) player.unMute();
        const currentVol = player.getVolume?.();
        if (!Number.isFinite(currentVol) || Math.abs(currentVol - volumeRef.current) > 2) {
          player.setVolume(volumeRef.current);
        }
      }
    } catch {
      // Ignore transient YT API errors before frame settles
    }
  }, []);

  const preloadNextThumbnail = useCallback((song: Song | null) => {
    if (!song?.thumbnail || preloadedThumbIdRef.current === song.id) return;
    preloadedThumbIdRef.current = song.id;
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.src = song.thumbnail;
  }, []);

  /**
   * Calm, non-destructive stall recovery:
   *  - Attempt 1: gentle playVideo() nudge (keeps downloaded buffer!)
   *  - Attempt 2: reload at exact resumeAt timestamp (no mid-song setPlaybackQuality churn)
   *  - Attempt 3: skip cleanly to the next playable track instead of staying stuck forever
   */
  const recoverFromStall = useCallback(() => {
    const player = playerRef.current;
    const song = currentSongRef.current;
    if (
      !ytReadyRef.current ||
      !player ||
      !song ||
      !intendedPlayRef.current ||
      pausedByUserRef.current ||
      document.hidden
    ) {
      return;
    }
    if (isRecoveringRef.current) return;

    let ytPos = 0;
    try {
      const t = player.getCurrentTime();
      if (Number.isFinite(t) && t > 0) ytPos = t;
    } catch {
      // Fall back to lastGoodTimeRef
    }

    const resumeAt = Math.max(0, Math.max(ytPos, lastGoodTimeRef.current));
    const attempt = stallRetryCountRef.current + 1;
    stallRetryCountRef.current = attempt;
    isRecoveringRef.current = true;
    lastProgressTickAtRef.current = Date.now();
    clearBufferingWatchdog();

    try {
      if (attempt === 1) {
        player.playVideo();
      } else if (attempt === 2) {
        player.loadVideoById({
          videoId: song.id,
          startSeconds: resumeAt,
          suggestedQuality: getSuggestedQuality(dataSaverRef.current),
        });
        ensureAudioState(player);
      } else if (attempt >= MAX_STALL_RETRIES) {
        stallRetryCountRef.current = 0;
        if (onSkipUnplayableRef.current) {
          onSkipUnplayableRef.current(song, 'Connection stalled — skipping track');
        } else {
          onEndedRef.current();
        }
      }
    } catch {
      // Ignore transient bridge errors
    } finally {
      window.setTimeout(() => {
        isRecoveringRef.current = false;
      }, 3000);
    }
  }, [clearBufferingWatchdog, ensureAudioState]);

  const scheduleBufferingWatchdog = useCallback(() => {
    clearBufferingWatchdog();
    if (!intendedPlayRef.current || pausedByUserRef.current || document.hidden) return;
    bufferingTimerRef.current = window.setTimeout(() => {
      bufferingTimerRef.current = null;
      if (!intendedPlayRef.current || pausedByUserRef.current || document.hidden) return;
      if (!ytReadyRef.current || !playerRef.current) return;
      try {
        const state = playerRef.current.getPlayerState?.();
        const BUFFERING = window.YT?.PlayerState?.BUFFERING ?? 3;
        if (state === BUFFERING) {
          recoverFromStall();
        }
      } catch {
        // Never disrupt playback when state query fails
      }
    }, STALL_TIMEOUT_MS);
  }, [clearBufferingWatchdog, recoverFromStall]);

  const loadSongIntoPlayer = useCallback(
    (song: Song, fromUserGesture: boolean) => {
      if (fromUserGesture) {
        userInitiatedRef.current = true;
      }
      pendingSongRef.current = song;
      intendedPlayRef.current = true;
      pausedByUserRef.current = false;

      const player = playerRef.current;
      if (!ytReadyRef.current || !player) {
        return false;
      }

      try {
        clearBufferingWatchdog();
        clearErrorSkipTimer();
        stallRetryCountRef.current = 0;
        lastGoodTimeRef.current = 0;
        lastUiTimeRef.current = 0;
        lastProgressTickAtRef.current = Date.now();
        isBufferingRef.current = false;
        isRecoveringRef.current = false;

        ensureAudioState(player);
        player.loadVideoById({
          videoId: song.id,
          startSeconds: 0,
          suggestedQuality: getSuggestedQuality(dataSaverRef.current),
        });
        lastLoadedIdRef.current = song.id;
        setIsUsingFallbackClock(false);
        pendingSongRef.current = null;
        return true;
      } catch {
        setIsUsingFallbackClock(true);
        return false;
      }
    },
    [clearBufferingWatchdog, clearErrorSkipTimer, ensureAudioState]
  );

  // Initialize SINGLE persistent YouTube IFrame Player once on mount
  useEffect(() => {
    let cancelled = false;

    const handlePlayerError = (errorCode: number, song: Song | null) => {
      clearBufferingWatchdog();
      clearErrorSkipTimer();
      ytActiveAudioRef.current = false;
      isBufferingRef.current = false;

      if (!song) return;

      // Error 5 = transient HTML5 player glitch — retry once smoothly before skipping
      if (errorCode === 5 && transientErrorRetriedForRef.current !== song.id) {
        transientErrorRetriedForRef.current = song.id;
        errorSkipTimerRef.current = window.setTimeout(() => {
          if (
            !cancelled &&
            currentSongRef.current?.id === song.id &&
            playerRef.current &&
            ytReadyRef.current
          ) {
            try {
              playerRef.current.loadVideoById({
                videoId: song.id,
                startSeconds: lastGoodTimeRef.current || 0,
                suggestedQuality: getSuggestedQuality(dataSaverRef.current),
              });
            } catch {
              // Fall through to skip on next error
            }
          }
        }, 800);
        return;
      }

      if (consecutiveErrorsRef.current < MAX_CONSECUTIVE_SKIP_ERRORS) {
        consecutiveErrorsRef.current += 1;
        const reason =
          errorCode === 101 || errorCode === 150
            ? 'Track unavailable for playback'
            : errorCode === 100
              ? 'Track removed or unavailable'
              : 'Skipping unavailable track';

        errorSkipTimerRef.current = window.setTimeout(() => {
          if (cancelled || currentSongRef.current?.id !== song.id) return;
          if (onSkipUnplayableRef.current) {
            onSkipUnplayableRef.current(song, reason);
          } else {
            onEndedRef.current();
          }
        }, 450);
      } else {
        intendedPlayRef.current = false;
        setIsUsingFallbackClock(true);
        setIsPlaying(false);
      }
    };

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        // Returning from background must never trigger a false stall reload
        lastProgressTickAtRef.current = Date.now();
        clearBufferingWatchdog();
        if (intendedPlayRef.current && !pausedByUserRef.current && playerRef.current && ytReadyRef.current) {
          try {
            const state = playerRef.current.getPlayerState?.();
            const BUFFERING = window.YT?.PlayerState?.BUFFERING ?? 3;
            if (state === BUFFERING) {
              scheduleBufferingWatchdog();
            }
          } catch {
            // Ignore
          }
        }
      }
    };

    const handleOnline = () => {
      if (
        intendedPlayRef.current &&
        !pausedByUserRef.current &&
        playerRef.current &&
        ytReadyRef.current &&
        currentSongRef.current
      ) {
        lastProgressTickAtRef.current = Date.now();
        stallRetryCountRef.current = 0;
        try {
          const state = playerRef.current.getPlayerState?.();
          const PLAYING = window.YT?.PlayerState?.PLAYING ?? 1;
          if (state !== PLAYING) {
            playerRef.current.playVideo();
          }
        } catch {
          // Ignore
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleOnline);

    loadYouTubeIframeApi()
      .then(() => {
        if (cancelled || !containerRef.current || !window.YT?.Player) return;

        const mountEl = document.createElement('div');
        containerRef.current.innerHTML = '';
        containerRef.current.appendChild(mountEl);

        const player = new window.YT.Player(mountEl, {
          height: '240',
          width: '240',
          playerVars: getSafePlayerVars(),
          events: {
            onReady: () => {
              if (cancelled) return;
              ytReadyRef.current = true;
              playerRef.current = player;

              const iframe =
                player.getIframe?.() ?? containerRef.current?.querySelector('iframe');
              applyIframePermissionsOnce(iframe);

              try {
                player.unMute();
                player.setVolume(volumeRef.current > 0 ? volumeRef.current : 100);
              } catch {
                // Ignore
              }
              setIsUsingFallbackClock(false);

              const songToPlay = pendingSongRef.current || currentSongRef.current;
              if (songToPlay && userInitiatedRef.current && intendedPlayRef.current) {
                try {
                  player.loadVideoById({
                    videoId: songToPlay.id,
                    startSeconds: 0,
                    suggestedQuality: getSuggestedQuality(dataSaverRef.current),
                  });
                  lastLoadedIdRef.current = songToPlay.id;
                  ensureAudioState(player);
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
                clearErrorSkipTimer();
                clearBgResumeTimer();
                bgResumeAttemptsRef.current = 0;
                isBufferingRef.current = false;
                ytActiveAudioRef.current = true;
                pausedByUserRef.current = false;
                intendedPlayRef.current = true;
                consecutiveErrorsRef.current = 0;
                transientErrorRetriedForRef.current = null;
                lastProgressTickAtRef.current = Date.now();
                setIsUsingFallbackClock(false);
                setIsPlaying(true);
                ensureAudioState(player);
                try {
                  const ytDuration = player.getDuration();
                  if (Number.isFinite(ytDuration) && ytDuration > 0) {
                    setDuration((prev) => (Math.abs(ytDuration - prev) > 0.5 ? ytDuration : prev));
                  }
                } catch {
                  // Ignore
                }
              } else if (event.data === BUFFERING) {
                isBufferingRef.current = true;
                if (intendedPlayRef.current && !pausedByUserRef.current) {
                  scheduleBufferingWatchdog();
                }
              } else if (event.data === CUED) {
                isBufferingRef.current = false;
              } else if (event.data === PAUSED) {
                isBufferingRef.current = false;
                clearBufferingWatchdog();
                // Auto-resume if YouTube unexpectedly pauses while Background Play is ON
                if (
                  backgroundPlayRef.current &&
                  intendedPlayRef.current &&
                  !pausedByUserRef.current &&
                  bgResumeAttemptsRef.current < 3
                ) {
                  const attempt = bgResumeAttemptsRef.current + 1;
                  bgResumeAttemptsRef.current = attempt;
                  clearBgResumeTimer();
                  bgResumeTimerRef.current = window.setTimeout(() => {
                    bgResumeTimerRef.current = null;
                    if (
                      !cancelled &&
                      backgroundPlayRef.current &&
                      intendedPlayRef.current &&
                      !pausedByUserRef.current &&
                      playerRef.current &&
                      ytReadyRef.current
                    ) {
                      try {
                        playerRef.current.playVideo();
                      } catch {
                        // Ignore
                      }
                    }
                  }, attempt * 450);
                  return;
                }
                setIsPlaying(false);
              } else if (event.data === ENDED) {
                isBufferingRef.current = false;
                clearBufferingWatchdog();
                clearBgResumeTimer();
                bgResumeAttemptsRef.current = 0;
                stallRetryCountRef.current = 0;
                consecutiveErrorsRef.current = 0;
                onEndedRef.current();
              }
            },
            onError: (event) => {
              handlePlayerError(event?.data ?? -1, currentSongRef.current);
            },
          },
        });

        playerRef.current = player;

        window.setTimeout(() => {
          const iframe =
            player.getIframe?.() ?? containerRef.current?.querySelector('iframe');
          applyIframePermissionsOnce(iframe);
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
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleOnline);
      clearBufferingWatchdog();
      clearErrorSkipTimer();
      clearBgResumeTimer();
      try {
        playerRef.current?.destroy();
      } catch {
        // Ignore teardown issues
      }
      playerRef.current = null;
      ytReadyRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch songs inside the SAME persistent player when currentSong changes
  useEffect(() => {
    if (!currentSong) {
      clearBufferingWatchdog();
      clearErrorSkipTimer();
      intendedPlayRef.current = false;
      pausedByUserRef.current = false;
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
      pendingSongRef.current = null;
      lastLoadedIdRef.current = null;
      lastGoodTimeRef.current = 0;
      lastUiTimeRef.current = 0;
      stallRetryCountRef.current = 0;
      isBufferingRef.current = false;
      return;
    }

    userInitiatedRef.current = true;
    intendedPlayRef.current = true;
    pausedByUserRef.current = false;
    setCurrentTime(0);
    setDuration(currentSong.duration || 200);
    setIsPlaying(true);
    lastGoodTimeRef.current = 0;
    lastUiTimeRef.current = 0;
    lastProgressTickAtRef.current = Date.now();
    stallRetryCountRef.current = 0;
    isBufferingRef.current = false;

    if (lastLoadedIdRef.current === currentSong.id && ytReadyRef.current) {
      return;
    }

    ytActiveAudioRef.current = false;
    const loaded = loadSongIntoPlayer(currentSong, true);
    if (!loaded && !ytReadyRef.current) {
      setIsUsingFallbackClock(false);
    }
  }, [currentSong?.id, clearBufferingWatchdog, clearErrorSkipTimer, loadSongIntoPlayer]);

  // Smooth progress ticker + next-thumbnail prefetch + non-destructive silent stall safety net
  useEffect(() => {
    if (!isPlaying || !currentSong?.id) return;

    const timer = window.setInterval(() => {
      if (document.hidden) return;

      if (ytReadyRef.current && playerRef.current && ytActiveAudioRef.current) {
        try {
          const ytTime = playerRef.current.getCurrentTime();
          const ytDur = playerRef.current.getDuration();

          if (Number.isFinite(ytTime)) {
            if (ytTime > lastGoodTimeRef.current + 0.15) {
              lastGoodTimeRef.current = ytTime;
              lastProgressTickAtRef.current = Date.now();
              stallRetryCountRef.current = 0;
              isBufferingRef.current = false;
              clearBufferingWatchdog();

              if (
                ytTime >= PRELOAD_THUMB_AFTER_SECONDS &&
                nextSongRef.current &&
                nextSongRef.current.id !== currentSongRef.current?.id
              ) {
                preloadNextThumbnail(nextSongRef.current);
              }
            } else if (
              !isBufferingRef.current &&
              !isRecoveringRef.current &&
              intendedPlayRef.current &&
              !pausedByUserRef.current &&
              Date.now() - lastProgressTickAtRef.current > SILENT_STALL_TIMEOUT_MS
            ) {
              const state = playerRef.current.getPlayerState?.();
              const PAUSED = window.YT?.PlayerState?.PAUSED ?? 2;
              if (state !== PAUSED) {
                recoverFromStall();
              }
            }

            if (Math.abs(ytTime - lastUiTimeRef.current) >= 0.25) {
              lastUiTimeRef.current = ytTime;
              setCurrentTime(ytTime);
            }
          }

          if (Number.isFinite(ytDur) && ytDur > 0 && Math.abs(ytDur - durationRef.current) > 0.5) {
            setDuration(ytDur);
          }
          return;
        } catch {
          // Ignore transient bridge errors
        }
      }

      if (!isUsingFallbackClock) return;

      setCurrentTime((prev) => {
        const next = prev + 0.5;
        const limit = durationRef.current || currentSongRef.current?.duration || 200;
        if (next >= limit) {
          window.setTimeout(() => onEndedRef.current(), 0);
          return 0;
        }
        return next;
      });
    }, 500);

    return () => window.clearInterval(timer);
  }, [
    isPlaying,
    currentSong?.id,
    isUsingFallbackClock,
    clearBufferingWatchdog,
    preloadNextThumbnail,
    recoverFromStall,
  ]);

  // Called synchronously from song click handlers so mobile browsers allow unmuted audio
  const activateSongWithSound = useCallback(
    (song: Song) => {
      userInitiatedRef.current = true;
      intendedPlayRef.current = true;
      pausedByUserRef.current = false;
      setIsMuted(false);
      isMutedRef.current = false;
      const targetVol = volumeRef.current > 0 ? volumeRef.current : 100;
      setVolumeState(targetVol);
      volumeRef.current = targetVol;

      clearBufferingWatchdog();
      clearErrorSkipTimer();
      stallRetryCountRef.current = 0;
      consecutiveErrorsRef.current = 0;
      transientErrorRetriedForRef.current = null;
      lastGoodTimeRef.current = 0;
      lastUiTimeRef.current = 0;
      lastProgressTickAtRef.current = Date.now();
      isBufferingRef.current = false;
      isRecoveringRef.current = false;

      if (ytReadyRef.current && playerRef.current) {
        try {
          if (playerRef.current.isMuted?.()) playerRef.current.unMute();
          const curVol = playerRef.current.getVolume?.();
          if (!Number.isFinite(curVol) || Math.abs(curVol - targetVol) > 2) {
            playerRef.current.setVolume(targetVol);
          }
          lastLoadedIdRef.current = song.id;
          ytActiveAudioRef.current = false;
          playerRef.current.loadVideoById({
            videoId: song.id,
            startSeconds: 0,
            suggestedQuality: getSuggestedQuality(dataSaverRef.current),
          });
          setIsUsingFallbackClock(false);
        } catch {
          lastLoadedIdRef.current = null;
        }
      } else {
        pendingSongRef.current = song;
      }
    },
    [clearBufferingWatchdog, clearErrorSkipTimer]
  );

  const togglePlay = useCallback(() => {
    if (!currentSongRef.current) return;
    userInitiatedRef.current = true;
    setIsPlaying((prev) => {
      const next = !prev;
      intendedPlayRef.current = next;
      pausedByUserRef.current = !next;
      if (ytReadyRef.current && playerRef.current) {
        try {
          if (next) {
            lastProgressTickAtRef.current = Date.now();
            stallRetryCountRef.current = 0;
            ensureAudioState(playerRef.current);
            playerRef.current.playVideo();
          } else {
            clearBufferingWatchdog();
            isBufferingRef.current = false;
            playerRef.current.pauseVideo();
          }
        } catch {
          // Ignore YT errors
        }
      }
      return next;
    });
  }, [clearBufferingWatchdog, ensureAudioState]);

  const play = useCallback(() => {
    if (!currentSongRef.current) return;
    userInitiatedRef.current = true;
    intendedPlayRef.current = true;
    pausedByUserRef.current = false;
    lastProgressTickAtRef.current = Date.now();
    stallRetryCountRef.current = 0;
    setIsPlaying(true);
    if (ytReadyRef.current && playerRef.current) {
      try {
        ensureAudioState(playerRef.current);
        playerRef.current.playVideo();
      } catch {
        // Ignore
      }
    }
  }, [ensureAudioState]);

  const ensurePlay = useCallback(() => {
    if (
      !currentSongRef.current ||
      !intendedPlayRef.current ||
      pausedByUserRef.current ||
      !backgroundPlayRef.current
    ) {
      return;
    }
    if (ytReadyRef.current && playerRef.current) {
      try {
        const state = playerRef.current.getPlayerState?.();
        const PLAYING = window.YT?.PlayerState?.PLAYING ?? 1;
        const BUFFERING = window.YT?.PlayerState?.BUFFERING ?? 3;
        if (state !== PLAYING && state !== BUFFERING) {
          ensureAudioState(playerRef.current);
          playerRef.current.playVideo();
        }
      } catch {
        // Ignore
      }
    }
  }, [ensureAudioState]);

  const pause = useCallback(() => {
    clearBufferingWatchdog();
    clearErrorSkipTimer();
    clearBgResumeTimer();
    bgResumeAttemptsRef.current = 0;
    intendedPlayRef.current = false;
    pausedByUserRef.current = true;
    isBufferingRef.current = false;
    setIsPlaying(false);
    if (ytReadyRef.current && playerRef.current) {
      try {
        playerRef.current.pauseVideo();
      } catch {
        // Ignore
      }
    }
  }, [clearBufferingWatchdog, clearErrorSkipTimer, clearBgResumeTimer]);

  const seekTo = useCallback((seconds: number) => {
    const safe = Math.max(0, Math.min(seconds, durationRef.current || 200));
    setCurrentTime(safe);
    lastGoodTimeRef.current = safe;
    lastUiTimeRef.current = safe;
    lastProgressTickAtRef.current = Date.now();
    stallRetryCountRef.current = 0;
    if (ytReadyRef.current && playerRef.current) {
      try {
        playerRef.current.seekTo(safe, true);
      } catch {
        // Ignore
      }
    }
  }, []);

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
    ensurePlay,
    seekTo,
    setVolume,
    toggleMute,
  };
}
