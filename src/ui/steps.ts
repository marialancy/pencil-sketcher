import { blurRadius, boxBlur, colourDodge, invert, sketchPixels, toGray } from '../core/sketch';
import type { RenderSettings } from '../worker/protocol';
import { fitWithin } from '../worker/protocol';
import { byId } from './dom';

const THUMB_EDGE = 320;

function putGray(canvas: HTMLCanvasElement, gray: Float32Array, w: number, h: number): void {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < gray.length; i++) {
    const v = gray[i]!;
    px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = v;
    px[i * 4 + 3] = 255;
  }
  canvas.getContext('2d')?.putImageData(new ImageData(px, w, h), 0, 0);
}

/** Draw each stage of the algorithm for the current photo, small, using the same functions as the real thing. */
export function drawSteps(source: HTMLCanvasElement, settings: RenderSettings): void {
  const { width: w, height: h } = fitWithin(source.width, source.height, THUMB_EDGE);
  const scratch = document.createElement('canvas');
  scratch.width = w;
  scratch.height = h;
  const sctx = scratch.getContext('2d', { willReadFrequently: true });
  if (!sctx) return;
  sctx.drawImage(source, 0, 0, w, h);

  const gray = toGray(sctx.getImageData(0, 0, w, h).data);
  const negative = invert(gray);
  const blurred = boxBlur(negative, w, h, blurRadius(settings.softness, w, h));
  const dodged = colourDodge(gray, blurred);

  const canvases = Array.from(byId('steps').querySelectorAll('canvas'));
  canvases.forEach((c) => {
    c.width = w;
    c.height = h;
  });
  const [c1, c2, c3, c4, c5] = canvases;
  if (!c1 || !c2 || !c3 || !c4 || !c5) return;
  putGray(c1, gray, w, h);
  putGray(c2, negative, w, h);
  putGray(c3, blurred, w, h);
  putGray(c4, dodged, w, h);
  const final = sketchPixels(gray, w, h, { ...settings, grain: false });
  c5.getContext('2d')?.putImageData(new ImageData(final, w, h), 0, 0);
}
