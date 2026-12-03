// Photo -> pencil sketch. Same recipe as common client-side sketch tools:
// grayscale -> invert -> blur -> colour-dodge divide -> gamma set by strength -> ink/paper colours.
// Everything here is pure (arrays in, arrays out) so it runs in a worker and in tests.

import type { RGB } from './palette';

export interface SketchOptions {
  /** Pencil strength, 1 (light) to 8 (heavy). */
  strength: number;
  /** Line softness, 1 to 20. Expressed for an 800px image and scaled to the real size. */
  softness: number;
  ink: RGB;
  paper: RGB;
  grain: boolean;
  /** Seed for the paper grain so the same settings give the same pixels. */
  seed?: number;
}

/** Longest edge, in pixels, that the softness slider is calibrated against. */
export const SOFTNESS_REFERENCE_EDGE = 800;

/** Blur the data in place, three box passes (close to a Gaussian). `tmp` is scratch space of the same size. */
function boxBlurInPlace(buf: Float32Array, tmp: Float32Array, w: number, h: number, radius: number): void {
  const r = Math.max(1, Math.round(radius));
  const clamp = (v: number, max: number) => Math.min(max, Math.max(0, v));
  const size = 2 * r + 1;
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let acc = 0;
      for (let x = -r; x <= r; x++) acc += buf[row + clamp(x, w - 1)]!;
      for (let x = 0; x < w; x++) {
        tmp[row + x] = acc / size;
        acc += buf[row + clamp(x + r + 1, w - 1)]! - buf[row + clamp(x - r, w - 1)]!;
      }
    }
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let y = -r; y <= r; y++) acc += tmp[clamp(y, h - 1) * w + x]!;
      for (let y = 0; y < h; y++) {
        buf[y * w + x] = acc / size;
        acc += tmp[clamp(y + r + 1, h - 1) * w + x]! - tmp[clamp(y - r, h - 1) * w + x]!;
      }
    }
  }
}

export function boxBlur(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  const out = new Float32Array(src);
  boxBlurInPlace(out, new Float32Array(src.length), w, h, radius);
  return out;
}

export function toGray(data: Uint8ClampedArray): Float32Array {
  const gray = new Float32Array(data.length / 4);
  for (let i = 0; i < gray.length; i++) {
    const k = i * 4;
    gray[i] = 0.299 * data[k]! + 0.587 * data[k + 1]! + 0.114 * data[k + 2]!;
  }
  return gray;
}

export function invert(gray: Float32Array): Float32Array {
  const out = new Float32Array(gray.length);
  for (let i = 0; i < gray.length; i++) out[i] = 255 - gray[i]!;
  return out;
}

/** v = min(255, 255 * gray / max(1, 255 - blurred)). Writes into `out` (may be `blurred`). */
export function colourDodge(
  gray: Float32Array,
  blurred: Float32Array,
  out: Float32Array = new Float32Array(gray.length),
): Float32Array {
  for (let i = 0; i < gray.length; i++) {
    out[i] = Math.min(255, (255 * gray[i]!) / Math.max(1, 255 - blurred[i]!));
  }
  return out;
}

export function gammaFor(strength: number): number {
  return 1 + strength / 4;
}

/** Blur radius in pixels for the given slider value and image size, so a photo looks the same at any resolution. */
export function blurRadius(softness: number, w: number, h: number): number {
  return Math.max(1, (softness * Math.max(w, h)) / SOFTNESS_REFERENCE_EDGE);
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Peak-to-peak size of the paper grain, in 0-255 colour units. */
const GRAIN_AMOUNT = 14;

export function sketchPixels(
  gray: Float32Array,
  w: number,
  h: number,
  opts: SketchOptions,
): Uint8ClampedArray<ArrayBuffer> {
  const n = w * h;
  const work = invert(gray);
  boxBlurInPlace(work, new Float32Array(n), w, h, blurRadius(opts.softness, w, h));
  colourDodge(gray, work, work);

  const out = new Uint8ClampedArray(n * 4);
  const gamma = gammaFor(opts.strength);
  const [ir, ig, ib] = opts.ink;
  const [pr, pg, pb] = opts.paper;
  const rand = mulberry32(opts.seed ?? 1);
  for (let i = 0; i < n; i++) {
    const t = Math.pow(work[i]! / 255, gamma);
    // Grain shows on the paper and fades out under dark lines.
    const noise = opts.grain ? (rand() - 0.5) * GRAIN_AMOUNT * (0.35 + 0.65 * t) : 0;
    const k = i * 4;
    out[k] = ir + (pr - ir) * t + noise;
    out[k + 1] = ig + (pg - ig) * t + noise;
    out[k + 2] = ib + (pb - ib) * t + noise;
    out[k + 3] = 255;
  }
  return out;
}
