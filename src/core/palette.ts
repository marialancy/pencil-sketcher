export type RGB = readonly [number, number, number];

export interface Swatch<Id extends string> {
  id: Id;
  label: string;
  rgb: RGB;
}

export type PaperId = 'white' | 'warm' | 'cool';
export type InkId = 'graphite' | 'blue' | 'sepia';

export const PAPERS: readonly Swatch<PaperId>[] = [
  { id: 'white', label: 'White', rgb: [255, 255, 255] },
  { id: 'warm', label: 'Warm paper', rgb: [246, 242, 234] },
  { id: 'cool', label: 'Cool grey', rgb: [226, 229, 233] },
];

export const INKS: readonly Swatch<InkId>[] = [
  { id: 'graphite', label: 'Graphite', rgb: [43, 43, 42] },
  { id: 'blue', label: 'Blue', rgb: [30, 58, 110] },
  { id: 'sepia', label: 'Sepia', rgb: [92, 58, 30] },
];

export const DEFAULTS = {
  strength: 5,
  softness: 6,
  paper: 'warm' as PaperId,
  ink: 'graphite' as InkId,
  grain: true,
};

export function paperRgb(id: PaperId): RGB {
  return (PAPERS.find((p) => p.id === id) ?? PAPERS[1]!).rgb;
}

export function inkRgb(id: InkId): RGB {
  return (INKS.find((i) => i.id === id) ?? INKS[0]!).rgb;
}
