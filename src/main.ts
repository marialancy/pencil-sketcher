import '@fontsource-variable/fraunces';
import '@fontsource-variable/inter';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/caveat/500.css';
import './styles/global.css';

import { canCopyImage, copyImage, downloadBlob, sketchFileName } from './image/export';
import { checkFile, decodeFile, loadSample } from './image/load';
import { initCompare } from './ui/compare';
import { initControls } from './ui/controls';
import { byId } from './ui/dom';
import { drawSteps } from './ui/steps';
import { initTheme } from './ui/theme';
import { SketchClient } from './worker/client';
import { fitWithin, WORKING_EDGE } from './worker/protocol';

const client = new SketchClient();
const stage = byId('stage');
const before = byId<HTMLCanvasElement>('before');
const after = byId<HTMLCanvasElement>('after');
const caption = byId('caption');
const status = byId('status');
const dropzone = byId('dropzone');
const fileInput = byId<HTMLInputElement>('file');
const downloadBtn = byId<HTMLButtonElement>('download');
const copyBtn = byId<HTMLButtonElement>('copy');

let current: { name: string; width: number; height: number } | null = null;
let loadToken = 0;
let exporting = false;

function say(text: string, kind: 'info' | 'error' = 'info'): void {
  status.textContent = text;
  status.dataset.kind = kind;
}

const controls = initControls(() => {
  if (!current) return;
  client.render(controls.read());
  drawSteps(before, controls.read());
});
initTheme();
initCompare();

client.onRender = ({ width, height, pixels }) => {
  after.getContext('2d')?.putImageData(new ImageData(pixels, width, height), 0, 0);
  stage.dataset.state = 'ready';
};
client.onError = (message) => say(message, 'error');

async function openImage(file: File, label?: string): Promise<void> {
  const problem = checkFile(file);
  if (problem) return say(problem, 'error');
  const token = ++loadToken;
  say('Loading photo…');
  try {
    const bitmap = await decodeFile(file);
    if (token !== loadToken) return bitmap.close();

    const { width, height } = fitWithin(bitmap.width, bitmap.height, WORKING_EDGE);
    for (const c of [before, after]) {
      c.width = width;
      c.height = height;
    }
    const ctx = before.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bitmap, 0, 0, width, height);
    }
    stage.style.setProperty('--ar', String(bitmap.width / bitmap.height));
    const info = { name: file.name, width: bitmap.width, height: bitmap.height };

    await client.load(bitmap, WORKING_EDGE);
    if (token !== loadToken) return;
    current = info;
    caption.textContent = label ?? `${info.name}, ${info.width} × ${info.height}`;
    client.render(controls.read());
    drawSteps(before, controls.read());
    if (info.width > WORKING_EDGE || info.height > WORKING_EDGE) {
      say(`Large photo. The preview uses a ${width} × ${height} copy. The download uses the full size.`);
    } else {
      say('');
    }
  } catch (err) {
    if (token === loadToken) say(err instanceof Error ? err.message : 'That photo couldn’t be opened.', 'error');
  }
}

async function useSample(): Promise<void> {
  try {
    await openImage(await loadSample(), 'sample photo');
  } catch (err) {
    if (stage.dataset.state === 'loading') byId('loading').textContent = 'Choose a photo to start.';
    say(err instanceof Error ? err.message : 'The sample photo couldn’t be loaded.', 'error');
  }
}

// Choose, drop, paste, sample
byId('choose').addEventListener('click', () => fileInput.click());
byId('sample').addEventListener('click', () => void useSample());
fileInput.addEventListener('change', () => {
  const file = fileInput.files?.[0];
  if (file) void openImage(file);
  fileInput.value = '';
});

let dragDepth = 0;
const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');
document.addEventListener('dragenter', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dragDepth++;
  dropzone.classList.add('over');
});
document.addEventListener('dragover', (e) => {
  if (hasFiles(e)) e.preventDefault();
});
document.addEventListener('dragleave', (e) => {
  if (!hasFiles(e)) return;
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) dropzone.classList.remove('over');
});
document.addEventListener('drop', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dragDepth = 0;
  dropzone.classList.remove('over');
  const file = e.dataTransfer?.files[0];
  if (file) void openImage(file);
});
document.addEventListener('paste', (e) => {
  const file = Array.from(e.clipboardData?.files ?? []).find((f) => f.type.startsWith('image/'));
  if (!file) return;
  e.preventDefault();
  void openImage(file.name ? file : new File([file], 'pasted-image.png', { type: file.type }));
});

// Download and copy
function setExporting(on: boolean): void {
  exporting = on;
  downloadBtn.disabled = on;
  copyBtn.disabled = on;
  downloadBtn.textContent = on ? 'Preparing…' : 'Download PNG';
}

downloadBtn.addEventListener('click', async () => {
  if (!current || exporting) return;
  setExporting(true);
  say('Drawing the full-size sketch…');
  try {
    const result = await client.exportPng(controls.read());
    downloadBlob(result.blob, sketchFileName(current.name));
    say(
      `Saved a ${result.width} × ${result.height} PNG.` +
        (result.scaledDown ? ' Photos over 6000px are scaled down to fit browser memory.' : ''),
    );
  } catch (err) {
    say(err instanceof Error ? err.message : 'The download failed. Try again.', 'error');
  } finally {
    setExporting(false);
  }
});

if (canCopyImage()) {
  copyBtn.hidden = false;
  copyBtn.addEventListener('click', async () => {
    if (!current || exporting) return;
    setExporting(true);
    say('Drawing the full-size sketch…');
    try {
      await copyImage(client.exportPng(controls.read()).then((r) => r.blob));
      say('Copied to the clipboard.');
    } catch {
      say('Copy didn’t work in this browser. Use Download PNG instead.', 'error');
    } finally {
      setExporting(false);
    }
  });
}

void useSample();
