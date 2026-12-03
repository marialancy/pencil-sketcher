import { describe, expect, it } from 'vitest';
import { blurRadius, boxBlur, colourDodge, invert, sketchPixels, toGray, type SketchOptions } from './sketch';

const INK = [43, 43, 42] as const;
const PAPER = [246, 242, 234] as const;
const base: SketchOptions = { strength: 5, softness: 6, ink: INK, paper: PAPER, grain: false };

/** A grey square on a lighter background: has flat areas and a hard edge. */
function squareImage(w: number, h: number): Float32Array {
  const g = new Float32Array(w * h).fill(200);
  for (let y = h / 4; y < (3 * h) / 4; y++) for (let x = w / 4; x < (3 * w) / 4; x++) g[y * w + x] = 60;
  return g;
}

describe('toGray', () => {
  it('maps black to 0 and white to 255', () => {
    const g = toGray(new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]));
    expect(g[0]).toBe(0);
    expect(g[1]).toBeCloseTo(255, 3);
  });

  it('weights green above red above blue', () => {
    const g = toGray(new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255]));
    expect(g[0]).toBeCloseTo(76.245, 3);
    expect(g[1]).toBeCloseTo(149.685, 3);
    expect(g[2]).toBeCloseTo(29.07, 3);
  });

  it('returns one value per pixel and ignores alpha', () => {
    const g = toGray(new Uint8ClampedArray([10, 20, 30, 0, 10, 20, 30, 255]));
    expect(g).toHaveLength(2);
    expect(g[0]).toBeCloseTo(g[1]!, 6);
  });
});

describe('boxBlur', () => {
  it('leaves a flat image unchanged', () => {
    const out = boxBlur(new Float32Array(20 * 15).fill(137), 20, 15, 3);
    for (const v of out) expect(v).toBeCloseTo(137, 3);
  });

  it('does not modify its input', () => {
    const src = squareImage(16, 16);
    const copy = new Float32Array(src);
    boxBlur(src, 16, 16, 2);
    expect(src).toEqual(copy);
  });

  it('spreads a bright pixel out and keeps the total brightness away from the edges', () => {
    const w = 41;
    const src = new Float32Array(w * w);
    src[20 * w + 20] = 1000;
    const out = boxBlur(src, w, w, 2);
    expect(Math.max(...out)).toBeLessThan(1000);
    expect(out.reduce((a, b) => a + b, 0)).toBeCloseTo(1000, 1);
  });

  it('never goes outside the range of its input', () => {
    const src = squareImage(32, 24);
    const out = boxBlur(src, 32, 24, 4);
    expect(Math.min(...out)).toBeGreaterThanOrEqual(60 - 1e-3);
    expect(Math.max(...out)).toBeLessThanOrEqual(200 + 1e-3);
  });
});

describe('colourDodge', () => {
  it('turns flat areas white', () => {
    const gray = new Float32Array([40, 128, 250]);
    const out = colourDodge(gray, invert(gray));
    for (const v of out) expect(v).toBeCloseTo(255, 3);
  });

  it('keeps black black and caps bright results at 255', () => {
    const out = colourDodge(new Float32Array([0, 255, 100]), new Float32Array([255, 0, 200]));
    expect(out[0]).toBe(0);
    expect(out[1]).toBe(255);
    expect(out[2]).toBe(255);
  });
});

describe('blurRadius', () => {
  it('scales with the size of the image and never drops below 1px', () => {
    expect(blurRadius(6, 800, 600)).toBeCloseTo(6, 6);
    expect(blurRadius(6, 1600, 1200)).toBeCloseTo(12, 6);
    expect(blurRadius(1, 100, 80)).toBe(1);
  });
});

describe('sketchPixels', () => {
  const w = 48;
  const h = 36;
  const gray = squareImage(w, h);

  it('returns an opaque RGBA buffer of the right size', () => {
    const px = sketchPixels(gray, w, h, base);
    expect(px).toHaveLength(w * h * 4);
    for (let i = 3; i < px.length; i += 4) expect(px[i]).toBe(255);
  });

  it('keeps every channel between the ink and paper colours', () => {
    const px = sketchPixels(gray, w, h, base);
    for (let i = 0; i < px.length; i += 4) {
      for (let c = 0; c < 3; c++) {
        expect(px[i + c]!).toBeGreaterThanOrEqual(Math.min(INK[c]!, PAPER[c]!));
        expect(px[i + c]!).toBeLessThanOrEqual(Math.max(INK[c]!, PAPER[c]!));
      }
    }
  });

  it('draws flat areas as plain paper and puts darker marks on the edge', () => {
    const px = sketchPixels(gray, w, h, base);
    const at = (x: number, y: number) => px[(y * w + x) * 4]!;
    expect(at(1, 1)).toBe(PAPER[0]);
    expect(at(w / 2, h / 2)).toBe(PAPER[0]);
    expect(at(w / 4, h / 2)).toBeLessThan(PAPER[0] - 40);
  });

  it('makes lines heavier as strength goes up', () => {
    const mean = (s: number) => {
      const px = sketchPixels(gray, w, h, { ...base, strength: s });
      let sum = 0;
      for (let i = 0; i < px.length; i += 4) sum += px[i]!;
      return sum / (px.length / 4);
    };
    expect(mean(8)).toBeLessThan(mean(1));
  });

  it('stays valid with grain on, and repeats for the same seed', () => {
    const a = sketchPixels(gray, w, h, { ...base, grain: true, seed: 7 });
    const b = sketchPixels(gray, w, h, { ...base, grain: true, seed: 7 });
    const c = sketchPixels(gray, w, h, { ...base, grain: true, seed: 8 });
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    expect(a).not.toEqual(sketchPixels(gray, w, h, base));
  });

  it('handles a one-pixel image', () => {
    const px = sketchPixels(new Float32Array([128]), 1, 1, base);
    expect(Array.from(px)).toEqual([PAPER[0], PAPER[1], PAPER[2], 255]);
  });
});
