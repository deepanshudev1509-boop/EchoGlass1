import type { Song } from '../types';

const colorCache = new Map<string, string>();

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      default:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  return [h, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const hue2rgb = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  let r: number;
  let g: number;
  let b: number;
  if (s === 0) {
    r = g = b = l;
  } else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }
  const toHex = (n: number) =>
    Math.round(Math.max(0, Math.min(255, n * 255)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function sampleImageColor(src: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';

    img.onload = () => {
      try {
        const size = 24;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const data = ctx.getImageData(0, 0, size, size).data;

        let bestScore = -1;
        let bestRgb: [number, number, number] | null = null;
        let avgR = 0;
        let avgG = 0;
        let avgB = 0;
        let count = 0;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];
          if (a < 180) continue;

          avgR += r;
          avgG += g;
          avgB += b;
          count++;

          const [, s, l] = rgbToHsl(r, g, b);
          // Favor vivid mid-luminance hues that look luminous on glass
          if (l < 0.14 || l > 0.9) continue;
          const score = s * (1 - Math.abs(l - 0.56));
          if (score > bestScore) {
            bestScore = score;
            bestRgb = [r, g, b];
          }
        }

        const picked = bestRgb ?? (count > 0 ? [avgR / count, avgG / count, avgB / count] : null);
        if (!picked) {
          resolve(null);
          return;
        }

        const [h, s] = rgbToHsl(picked[0], picked[1], picked[2]);
        // Normalize saturation & lightness so accent always pops cleanly against dark/light glass
        const tunedSat = Math.max(0.55, Math.min(0.88, s * 1.15));
        const tunedLight = 0.64;
        resolve(hslToHex(h, tunedSat, tunedLight));
      } catch {
        resolve(null);
      }
    };

    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function extractSongAccentColor(song: Song): Promise<string | null> {
  if (colorCache.has(song.id)) {
    return colorCache.get(song.id)!;
  }

  // Try thumbnail first, fall back to same-origin category artwork if CORS blocks canvas read
  const primary = await sampleImageColor(song.thumbnail);
  const resolved = primary ?? (await sampleImageColor(song.fallbackCover));

  if (resolved) {
    colorCache.set(song.id, resolved);
  }
  return resolved;
}
