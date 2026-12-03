import { sketchPixels, toGray } from '../core/sketch';
import { fitWithin, MAX_EXPORT_EDGE, type FromWorker, type RenderSettings, type ToWorker } from './protocol';

// The tsconfig has no WebWorker lib (it would clash with DOM), so describe the little we use of the worker scope.
const scope = self as unknown as {
  postMessage(message: FromWorker, transfer?: Transferable[]): void;
  onmessage: ((event: MessageEvent<ToWorker>) => void) | null;
};

let source: ImageBitmap | null = null;
let gray: Float32Array | null = null;
let width = 0;
let height = 0;

function pixelsOf(bitmap: ImageBitmap, w: number, h: number): { canvas: OffscreenCanvas; data: Uint8ClampedArray } {
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('This browser could not create a drawing surface.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, w, h);
  return { canvas, data: ctx.getImageData(0, 0, w, h).data };
}

const optionsFor = (s: RenderSettings) => ({ ...s, seed: 1 });

scope.onmessage = async (event) => {
  const msg = event.data;
  try {
    if (msg.type === 'load') {
      source?.close();
      const bitmap = msg.bitmap;
      source = bitmap;
      const size = fitWithin(bitmap.width, bitmap.height, msg.workingEdge);
      width = size.width;
      height = size.height;
      gray = toGray(pixelsOf(bitmap, width, height).data);
      scope.postMessage({ type: 'loaded', id: msg.id });
    } else if (msg.type === 'render') {
      if (!gray) throw new Error('No photo is loaded.');
      const pixels = sketchPixels(gray, width, height, optionsFor(msg.settings));
      scope.postMessage({ type: 'rendered', id: msg.id, width, height, pixels: pixels.buffer as ArrayBuffer }, [
        pixels.buffer as ArrayBuffer,
      ]);
    } else if (msg.type === 'export') {
      const bitmap = source;
      if (!bitmap) throw new Error('No photo is loaded.');
      const size = fitWithin(bitmap.width, bitmap.height, MAX_EXPORT_EDGE);
      const { canvas, data } = pixelsOf(bitmap, size.width, size.height);
      const out = sketchPixels(toGray(data), size.width, size.height, optionsFor(msg.settings));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('This browser could not create a drawing surface.');
      ctx.putImageData(new ImageData(out, size.width, size.height), 0, 0);
      const blob = await canvas.convertToBlob({ type: 'image/png' });
      scope.postMessage({
        type: 'exported',
        id: msg.id,
        blob,
        width: size.width,
        height: size.height,
        scaledDown: size.width !== bitmap.width,
      });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Something went wrong while drawing the sketch.';
    scope.postMessage({ type: 'error', id: msg.id, message });
  }
};
