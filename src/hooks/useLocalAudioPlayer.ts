import { useCallback, useEffect, useRef, useState } from 'react';
import { attachLocalAudioAnalyser } from '../services/audioAnalyser';
import { getDownloadedSongBlob, getDownloadedSongSource } from '../services/downloads';
import { getLocalSongBlob } from '../services/localSongs';
import type { Song } from '../types';

interface UseLocalAudioPlayerOptions {
  currentSong: Song | null;
  onEnded: () => void;
}

export function useLocalAudioPlayer({ currentSong, onEnded }: UseLocalAudioPlayerOptions) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const loadedSongIdRef = useRef<string | null>(null);
  const onEndedRef = useRef(onEnded);
  onEndedRef.current = onEnded;

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(100);
  const [isMuted, setIsMuted] = useState(false);
  const volumeRef = useRef(100);
  const isMutedRef = useRef(false);

  // Initialize one persistent HTML5 Audio element for offline MP3 playback
  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.volume = 1;
    audioRef.current = audio;

    const handleTime = () => setCurrentTime(audio.currentTime || 0);
    const handleMeta = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const handlePlay = () => setIsPlaying(true);
    const handlePause = () => setIsPlaying(false);
    const handleEnded = () => {
      setIsPlaying(false);
      onEndedRef.current();
    };
    const handleError = () => {
      setIsPlaying(false);
    };

    audio.addEventListener('timeupdate', handleTime);
    audio.addEventListener('loadedmetadata', handleMeta);
    audio.addEventListener('play', handlePlay);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('error', handleError);

    return () => {
      audio.pause();
      audio.removeEventListener('timeupdate', handleTime);
      audio.removeEventListener('loadedmetadata', handleMeta);
      audio.removeEventListener('play', handlePlay);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('error', handleError);
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      audioRef.current = null;
    };
  }, []);

  // Load and play selected offline MP3 from native storage or IndexedDB
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!currentSong || (!currentSong.isLocal && !currentSong.isDownloaded)) {
      audio.pause();
      setIsPlaying(false);
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      loadedSongIdRef.current = null;
      return;
    }

    if (loadedSongIdRef.current === currentSong.id) {
      return;
    }

    let cancelled = false;
    let triedBlobFallback = false;
    setCurrentTime(0);
    setDuration(currentSong.duration || 0);

    const resolveOfflineSource = async (): Promise<{
      url?: string;
      blob?: Blob;
      mimeType?: string;
      filePath?: string;
    } | null> => {
      if (currentSong.isDownloaded) {
        const dl = await getDownloadedSongSource(currentSong.id);
        if (dl) return dl;
      }
      return getLocalSongBlob(currentSong.id);
    };

    const startPlayback = (targetUrl: string) => {
      const el = audioRef.current;
      if (!el || cancelled) return;
      loadedSongIdRef.current = currentSong.id;
      el.src = targetUrl;
      el.currentTime = 0;
      el.volume = volumeRef.current / 100;
      el.muted = isMutedRef.current;
      attachLocalAudioAnalyser(el);
      el.play().catch(() => {
        setIsPlaying(false);
      });
    };

    const onNativeUrlError = async () => {
      if (cancelled || triedBlobFallback) return;
      triedBlobFallback = true;
      const blobPayload = await getDownloadedSongBlob(currentSong.id);
      if (cancelled || !blobPayload) return;
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      const fallbackUrl = URL.createObjectURL(blobPayload.blob);
      objectUrlRef.current = fallbackUrl;
      startPlayback(fallbackUrl);
    };

    resolveOfflineSource().then((payload) => {
      if (cancelled || !payload || !audioRef.current) return;

      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }

      if (payload.url) {
        audioRef.current.addEventListener('error', onNativeUrlError, { once: true });
        startPlayback(payload.url);
        return;
      }
      if (payload.blob) {
        const blobUrl = URL.createObjectURL(payload.blob);
        objectUrlRef.current = blobUrl;
        startPlayback(blobUrl);
      }
    });

    return () => {
      cancelled = true;
      audio.removeEventListener('error', onNativeUrlError);
    };
  }, [currentSong?.id, currentSong?.isLocal, currentSong?.isDownloaded]);

  const play = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !loadedSongIdRef.current) return;
    attachLocalAudioAnalyser(audio);
    audio.play().catch(() => {
      setIsPlaying(false);
    });
  }, []);

  const pause = useCallback(() => {
    audioRef.current?.pause();
  }, []);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !loadedSongIdRef.current) return;
    if (audio.paused) {
      attachLocalAudioAnalyser(audio);
      audio.play().catch(() => setIsPlaying(false));
    } else {
      audio.pause();
    }
  }, []);

  const seekTo = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const max = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : seconds;
    const safe = Math.max(0, Math.min(seconds, max));
    audio.currentTime = safe;
    setCurrentTime(safe);
  }, []);

  const setVolume = useCallback((nextVolume: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(nextVolume)));
    volumeRef.current = clamped;
    setVolumeState(clamped);
    const shouldMute = clamped === 0;
    isMutedRef.current = shouldMute;
    setIsMuted(shouldMute);
    if (audioRef.current) {
      audioRef.current.volume = clamped / 100;
      audioRef.current.muted = shouldMute;
    }
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      isMutedRef.current = next;
      if (audioRef.current) {
        audioRef.current.muted = next;
        if (!next && audioRef.current.volume === 0) {
          audioRef.current.volume = 1;
          volumeRef.current = 100;
          setVolumeState(100);
        }
      }
      return next;
    });
  }, []);

  return {
    isPlaying,
    currentTime,
    duration,
    volume,
    isMuted,
    play,
    pause,
    togglePlay,
    seekTo,
    setVolume,
    toggleMute,
  };
}
