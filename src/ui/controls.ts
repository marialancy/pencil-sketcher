import { DEFAULTS, INKS, PAPERS, inkRgb, paperRgb, type InkId, type PaperId, type Swatch } from '../core/palette';
import type { RenderSettings } from '../worker/protocol';
import { byId } from './dom';

function buildSwatches<Id extends string>(host: HTMLElement, name: string, swatches: readonly Swatch<Id>[], current: Id): void {
  for (const s of swatches) {
    const wrap = document.createElement('span');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = name;
    input.id = `${name}-${s.id}`;
    input.value = s.id;
    input.checked = s.id === current;
    const label = document.createElement('label');
    label.htmlFor = input.id;
    const dot = document.createElement('i');
    dot.className = 'sw';
    dot.style.background = `rgb(${s.rgb.join(',')})`;
    label.append(dot, s.label);
    wrap.append(input, label);
    host.append(wrap);
  }
}

export interface Controls {
  read(): RenderSettings;
  reset(): void;
}

export function initControls(onChange: () => void): Controls {
  const strength = byId<HTMLInputElement>('strength');
  const soft = byId<HTMLInputElement>('soft');
  const grain = byId<HTMLInputElement>('grain');
  const strengthOut = byId<HTMLOutputElement>('strengthv');
  const softOut = byId<HTMLOutputElement>('softv');
  const form = byId<HTMLFormElement>('controls');
  buildSwatches(byId('paper'), 'paper', PAPERS, DEFAULTS.paper);
  buildSwatches(byId('ink'), 'ink', INKS, DEFAULTS.ink);

  const checked = (name: string) => form.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)?.value;
  const syncLabels = () => {
    strengthOut.textContent = strength.value;
    softOut.textContent = soft.value;
  };

  const read = (): RenderSettings => ({
    strength: Number(strength.value),
    softness: Number(soft.value),
    paper: paperRgb((checked('paper') as PaperId | undefined) ?? DEFAULTS.paper),
    ink: inkRgb((checked('ink') as InkId | undefined) ?? DEFAULTS.ink),
    grain: grain.checked,
  });

  const changed = () => {
    syncLabels();
    onChange();
  };
  form.addEventListener('input', changed);
  form.addEventListener('change', changed);
  form.addEventListener('submit', (e) => e.preventDefault());

  const reset = () => {
    strength.value = String(DEFAULTS.strength);
    soft.value = String(DEFAULTS.softness);
    grain.checked = DEFAULTS.grain;
    byId<HTMLInputElement>(`paper-${DEFAULTS.paper}`).checked = true;
    byId<HTMLInputElement>(`ink-${DEFAULTS.ink}`).checked = true;
    changed();
  };
  byId('reset').addEventListener('click', reset);
  syncLabels();
  return { read, reset };
}
