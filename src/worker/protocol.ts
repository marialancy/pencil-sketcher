import type { RGB } from '../core/palette';

export interface RenderSettings {
  strength: number;
  softness: number;
  ink: RGB;
  paper: RGB;
  grain: boolean;
}

/** Longest edge of the working copy used for the live preview. */
export const WORKING_EDGE = 1600;
/** Longest edge of the PNG download. Larger photos are scaled down to this to stay within browser memory. */
export const MAX_EXPORT_EDGE = 6000;

export type ToWorker =
  | { type: 'load'; id: number; bitmap: ImageBitmap; workingEdge: number }
  | { type: 'render'; id: number; settings: RenderSettings }
  | { type: 'export'; id: number; settings: RenderSettings };

export type FromWorker =
  | { type: 'loaded'; id: number }
  | { type: 'rendered'; id: number; width: number; height: number; pixels: ArrayBuffer }
  | { type: 'exported'; id: number; blob: Blob; width: number; height: number; scaledDown: boolean }
  | { type: 'error'; id: number; message: string };

/** Size of an image scaled down (never up) so its longest edge is at most `maxEdge`. */
export function fitWithin(width: number, height: number, maxEdge: number): { width: number; height: number } {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
