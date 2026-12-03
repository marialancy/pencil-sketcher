import type { FromWorker, RenderSettings, ToWorker } from './protocol';

export interface RenderResult {
  width: number;
  height: number;
  pixels: Uint8ClampedArray<ArrayBuffer>;
}

export interface ExportResult {
  blob: Blob;
  width: number;
  height: number;
  scaledDown: boolean;
}

interface Pending {
  resolve: (msg: FromWorker) => void;
  reject: (err: Error) => void;
}

/**
 * Typed wrapper around the sketch worker.
 * Live renders are "latest wins": while one is running, newer requests replace each other,
 * so dragging a slider never builds up a queue of stale frames.
 */
export class SketchClient {
  private readonly worker = new Worker(new URL('./sketch.worker.ts', import.meta.url), { type: 'module' });
  private seq = 0;
  private readonly pending = new Map<number, Pending>();
  private busy = false;
  private queued: RenderSettings | null = null;
  private renderId = 0;
  /** Results for renders requested before this id belong to a previous photo and are dropped. */
  private firstValidRender = 0;

  onRender: (result: RenderResult) => void = () => {};
  onError: (message: string) => void = () => {};

  constructor() {
    this.worker.onmessage = (event: MessageEvent<FromWorker>) => this.handle(event.data);
    this.worker.onerror = () => this.fail('The drawing worker stopped unexpectedly. Reload the page and try again.');
  }

  private post(msg: ToWorker, transfer: Transferable[] = []): void {
    this.worker.postMessage(msg, transfer);
  }

  private request<T extends FromWorker>(make: (id: number) => ToWorker, transfer: Transferable[] = []): Promise<T> {
    const id = ++this.seq;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (m: FromWorker) => void, reject });
      this.post(make(id), transfer);
    });
  }

  private fail(message: string): void {
    for (const p of this.pending.values()) p.reject(new Error(message));
    this.pending.clear();
    this.busy = false;
    this.onError(message);
  }

  private handle(msg: FromWorker): void {
    if (msg.type === 'rendered') {
      this.busy = false;
      if (msg.id >= this.firstValidRender && msg.id === this.renderId) {
        this.onRender({ width: msg.width, height: msg.height, pixels: new Uint8ClampedArray(msg.pixels) });
      }
      this.pump();
      return;
    }
    const pending = this.pending.get(msg.id);
    if (msg.type === 'error') {
      if (pending) {
        this.pending.delete(msg.id);
        pending.reject(new Error(msg.message));
      } else {
        this.busy = false;
        this.onError(msg.message);
        this.pump();
      }
      return;
    }
    if (pending) {
      this.pending.delete(msg.id);
      pending.resolve(msg);
    }
  }

  /** Hand a decoded photo to the worker. The bitmap is transferred, so the caller can no longer use it. */
  async load(bitmap: ImageBitmap, workingEdge: number): Promise<void> {
    this.queued = null;
    this.firstValidRender = this.seq + 1;
    await this.request((id) => ({ type: 'load', id, bitmap, workingEdge }), [bitmap]);
  }

  /** Ask for a live preview. Only the newest request is drawn. */
  render(settings: RenderSettings): void {
    this.queued = settings;
    this.pump();
  }

  private pump(): void {
    if (this.busy || !this.queued) return;
    const settings = this.queued;
    this.queued = null;
    this.busy = true;
    this.renderId = ++this.seq;
    this.post({ type: 'render', id: this.renderId, settings });
  }

  /** Draw the sketch from the original photo at full resolution and encode it as a PNG. */
  async exportPng(settings: RenderSettings): Promise<ExportResult> {
    const msg = await this.request<Extract<FromWorker, { type: 'exported' }>>((id) => ({ type: 'export', id, settings }));
    return { blob: msg.blob, width: msg.width, height: msg.height, scaledDown: msg.scaledDown };
  }
}
