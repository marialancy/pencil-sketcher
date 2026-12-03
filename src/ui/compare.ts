import { byId } from './dom';

/**
 * Before/after split. A mouse moves the split by hovering over the photo and a click pins it in place.
 * Touch and pen drag sideways. The range input underneath is the keyboard and screen reader control.
 */
export function initCompare(): void {
  const stage = byId('stage');
  const range = byId<HTMLInputElement>('cut');
  const out = byId<HTMLOutputElement>('cutv');
  const hint = byId('hint');

  const setCut = (value: number) => {
    const v = Math.max(0, Math.min(100, Math.round(value)));
    range.value = String(v);
    stage.style.setProperty('--cut', `${v}%`);
    out.textContent = `${v}%`;
    range.setAttribute('aria-valuetext', `${v}% of the photo shows the original`);
  };
  const fromPointer = (e: PointerEvent) => {
    const r = stage.getBoundingClientRect();
    setCut(((e.clientX - r.left) / r.width) * 100);
  };

  const touchOnly = matchMedia('(hover: none)').matches;
  const idleHint = touchOnly ? 'drag across the photo to compare' : 'move over the photo, click to pin';
  hint.textContent = idleHint;
  let pinned = false;
  let dragging = false;
  const setPin = (on: boolean) => {
    pinned = on;
    stage.classList.toggle('pinned', on);
    hint.textContent = on ? 'pinned, click to release' : idleHint;
  };

  range.addEventListener('input', () => setCut(Number(range.value)));
  stage.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') {
      setPin(!pinned);
      if (!pinned) fromPointer(e);
      return;
    }
    dragging = true;
    stage.setPointerCapture(e.pointerId);
    fromPointer(e);
  });
  stage.addEventListener('pointermove', (e) => {
    if ((e.pointerType === 'mouse' && !pinned) || dragging) fromPointer(e);
  });
  const stop = () => (dragging = false);
  stage.addEventListener('pointerup', stop);
  stage.addEventListener('pointercancel', stop);
  setCut(50);
}
