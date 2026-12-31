/**
 * Shared real-time audio spectrum provider for EchoGlass visualizers.
 *
 * - For local/downloaded HTML5 <audio> playback, attaches a singleton Web Audio
 *   AnalyserNode so the visualizer reacts to the ACTUAL live frequency spectrum.
 * - For cross-origin YouTube IFrame playback (where browsers block raw PCM access),
 *   computes a song-synced spectrum locked to playback `currentTime`, song duration,
 *   and genre/title-derived BPM & bass energy so drops and rhythm match the track.
 */

let sharedCtx: AudioContext | null = null;
let sharedAnalyser: AnalyserNode | null = null;
let connectedElement: WeakSet<HTMLAudioElement> = new WeakSet();
let fftBuffer: Uint8Array<ArrayBuffer> | null = null;

export function attachLocalAudioAnalyser(audio: HTMLAudioElement | null): void {
  if (!audio || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!sharedCtx) {
      sharedCtx = new AudioCtx();
      sharedAnalyser = sharedCtx.createAnalyser();
      sharedAnalyser.fftSize = 128;
      sharedAnalyser.smoothingTimeConstant = 0.78;
      fftBuffer = new Uint8Array(new ArrayBuffer(sharedAnalyser.frequencyBinCount));
    }

    if (sharedCtx.state === 'suspended') {
      sharedCtx.resume().catch(() => {
        // Ignore autoplay resume errors
      });
    }

    if (!connectedElement.has(audio) && sharedAnalyser) {
      const source = sharedCtx.createMediaElementSource(audio);
      source.connect(sharedAnalyser);
      sharedAnalyser.connect(sharedCtx.destination);
      connectedElement.add(audio);
    }
  } catch {
    // Fallback gracefully to song-synced rhythm synthesis without breaking playback
  }
}

export interface SongSyncProfile {
  seed: number;
  bpm: number;
  bassWeight: number;
  energy: number;
}

const profileCache = new Map<string, SongSyncProfile>();

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getSongSyncProfile(songKey: string, title = '', artist = ''): SongSyncProfile {
  const cacheKey = `${songKey}|${title}|${artist}`;
  const cached = profileCache.get(cacheKey);
  if (cached) return cached;

  const seed = hashString(cacheKey || 'echoglass');
  const text = `${title} ${artist}`.toLowerCase();

  let bpm = 98 + (seed % 32); // Default 98-129 BPM
  let bassWeight = 0.78;
  let energy = 0.78;

  if (/phonk|drift|brazil|hardstyle|dubstep|trap|bass|remix|dj|club/.test(text)) {
    bpm = 128 + (seed % 20);
    bassWeight = 1.15;
    energy = 1.05;
  } else if (/punjabi|haryanvi|bhangra|party|dance|nach|beat|gym|workout/.test(text)) {
    bpm = 114 + (seed % 18);
    bassWeight = 1.02;
    energy = 0.96;
  } else if (/lofi|lo-fi|chill|sleep|calm|rain|acoustic|piano|sad|slow|reverb/.test(text)) {
    bpm = 68 + (seed % 18);
    bassWeight = 0.56;
    energy = 0.52;
  } else if (/love|dil|ishq|pyar|romantic|tum|tere|heart/.test(text)) {
    bpm = 86 + (seed % 20);
    bassWeight = 0.72;
    energy = 0.7;
  }

  const profile: SongSyncProfile = { seed, bpm, bassWeight, energy };
  if (profileCache.size > 80) profileCache.clear();
  profileCache.set(cacheKey, profile);
  return profile;
}

/**
 * Fills `out` (values 0..1) from live FFT analyser when available and active,
 * otherwise synthesizes a song-time-locked spectrum with realistic beats & drops.
 */
export function sampleSongSpectrum(
  out: Float32Array,
  params: {
    isPlaying: boolean;
    isLocalAudio: boolean;
    songKey: string;
    title: string;
    artist: string;
    currentTime: number;
    duration: number;
    wallTimeSec: number;
  }
): { bass: number; mid: number; high: number; isLiveFft: boolean } {
  const n = out.length;

  if (!params.isPlaying) {
    for (let i = 0; i < n; i++) {
      out[i] *= 0.86;
      if (out[i] < 0.04) out[i] = 0.04 + 0.03 * Math.sin(i * 0.65);
    }
    return { bass: 0.08, mid: 0.06, high: 0.04, isLiveFft: false };
  }

  // 1. Try real Web Audio FFT for local/offline audio
  if (params.isLocalAudio && sharedAnalyser && fftBuffer) {
    sharedAnalyser.getByteFrequencyData(fftBuffer);
    let sum = 0;
    const len = fftBuffer.length;
    for (let i = 0; i < len; i++) sum += fftBuffer[i];
    if (sum > 18) {
      let bassSum = 0;
      let midSum = 0;
      let highSum = 0;
      const bEnd = Math.max(1, Math.floor(n * 0.25));
      const mEnd = Math.max(bEnd + 1, Math.floor(n * 0.68));
      for (let i = 0; i < n; i++) {
        const srcIdx = Math.min(len - 1, Math.floor((i / n) * (len * 0.82)));
        const raw = fftBuffer[srcIdx] / 255;
        const curved = Math.min(1, Math.pow(raw, 0.88) * 1.12);
        out[i] = out[i] * 0.3 + curved * 0.7;
        if (i < bEnd) bassSum += out[i];
        else if (i < mEnd) midSum += out[i];
        else highSum += out[i];
      }
      return {
        bass: bassSum / bEnd,
        mid: midSum / (mEnd - bEnd),
        high: highSum / Math.max(1, n - mEnd),
        isLiveFft: true,
      };
    }
  }

  // 2. Song-synced rhythmic spectrum (locked to playback time + song profile)
  const profile = getSongSyncProfile(params.songKey, params.title, params.artist);
  const t = params.currentTime > 0 ? params.currentTime : params.wallTimeSec;
  const beatsPerSec = profile.bpm / 60;
  const beatPhase = (t * beatsPerSec) % 1;
  const barIndex = Math.floor((t * beatsPerSec) / 4);
  const subBeat = (t * beatsPerSec * 2) % 1;

  // Musical song structure envelope (quiet intro, chorus peaks, bridge, final drop)
  const songPos = params.duration > 10 ? (params.currentTime / params.duration) % 1 : 0.45;
  let sectionLift = 0.78;
  if (songPos < 0.08) sectionLift = 0.48 + (songPos / 0.08) * 0.35;
  else if (songPos >= 0.24 && songPos <= 0.44) sectionLift = 1.06;
  else if (songPos >= 0.56 && songPos <= 0.66) sectionLift = 0.68;
  else if (songPos >= 0.7 && songPos <= 0.9) sectionLift = 1.1;
  else if (songPos > 0.9) sectionLift = Math.max(0.38, 1 - (songPos - 0.9) * 5.2);

  // Kick punch & snare pulse synced to bar rhythm
  const kick = Math.pow(Math.max(0, 1 - beatPhase * 2.7), 2.1) * profile.bassWeight;
  const snare =
    barIndex % 2 === 0 || (t * beatsPerSec) % 2 >= 1
      ? Math.pow(Math.max(0, 1 - subBeat * 3.8), 1.9) * 0.72
      : 0.12;
  const seedShift = (profile.seed % 97) * 0.13;

  let bassSum = 0;
  let midSum = 0;
  let highSum = 0;
  const bEnd = Math.max(1, Math.floor(n * 0.25));
  const mEnd = Math.max(bEnd + 1, Math.floor(n * 0.68));

  for (let i = 0; i < n; i++) {
    const freqPos = i / Math.max(1, n - 1);
    const wave1 = 0.5 + 0.5 * Math.sin(t * (2.6 + freqPos * 5.2) + i * 0.58 + seedShift);
    const wave2 = 0.5 + 0.5 * Math.cos(t * (4.1 + freqPos * 6.8) - i * 0.92 + barIndex * 0.7);
    const bassBand = Math.max(0, 1 - freqPos * 2.4);
    const midBand = Math.max(0, 1 - Math.abs(freqPos - 0.44) * 2.5);
    const highBand = Math.max(0, (freqPos - 0.45) * 1.9);

    const raw =
      (bassBand * (0.28 + kick * 0.78) +
        midBand * (0.22 + wave1 * 0.48 + snare * 0.28) +
        highBand * (0.14 + wave2 * 0.55 + snare * 0.22)) *
      profile.energy *
      sectionLift;

    const clamped = Math.max(0.06, Math.min(1, raw));
    out[i] = out[i] * 0.34 + clamped * 0.66;
    if (i < bEnd) bassSum += out[i];
    else if (i < mEnd) midSum += out[i];
    else highSum += out[i];
  }

  return {
    bass: Math.min(1, bassSum / bEnd),
    mid: Math.min(1, midSum / (mEnd - bEnd)),
    high: Math.min(1, highSum / Math.max(1, n - mEnd)),
    isLiveFft: false,
  };
}
