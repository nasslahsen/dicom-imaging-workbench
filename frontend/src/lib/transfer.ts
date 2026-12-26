import type { Study } from '@/api/types'

/** Value, colour (0…1) and opacity per reference length. */
export type Stop = [value: number, r: number, g: number, b: number, opacity: number]

export interface RenderPreset {
  id: string
  /** Swatch of the preset in the interface. */
  swatch: string
  stops: Stop[]
}

/** Range of the CT volume sent by the server, in HU (`CT_RANGE` in volume.py). */
const [CT_MIN, CT_MAX] = [-1000, 1500]
const hu = (stops: Stop[]): Stop[] =>
  stops.map(([v, ...rest]) => [(v - CT_MIN) / (CT_MAX - CT_MIN), ...rest])

const CT: RenderPreset[] = [
  {
    id: 'vessels',
    swatch: 'linear-gradient(135deg,#a3201b 45%,#f0e4c8 55%)',
    stops: hu([
      [140, 0.55, 0.05, 0.04, 0],
      [210, 0.72, 0.1, 0.07, 0.3],
      [330, 0.86, 0.32, 0.18, 0.55],
      [480, 0.93, 0.8, 0.62, 0.8],
      [900, 1, 0.97, 0.9, 1],
    ]),
  },
  {
    id: 'bone',
    swatch: 'linear-gradient(135deg,#8f7450,#f6eedb)',
    stops: hu([
      [190, 0.62, 0.45, 0.3, 0],
      [330, 0.8, 0.68, 0.5, 0.5],
      [650, 0.95, 0.9, 0.78, 0.95],
      [1200, 1, 1, 0.97, 1],
    ]),
  },
  {
    id: 'muscle',
    swatch: 'linear-gradient(135deg,#7c2a22,#d98a72)',
    stops: hu([
      [0, 0.45, 0.1, 0.08, 0],
      [35, 0.58, 0.17, 0.13, 0.28],
      [90, 0.75, 0.33, 0.26, 0.5],
      [220, 0.9, 0.62, 0.48, 0.7],
      [450, 0.97, 0.92, 0.8, 1],
    ]),
  },
  {
    id: 'lung',
    swatch: 'linear-gradient(135deg,#27507a,#a9d4ee)',
    stops: hu([
      [-960, 0.2, 0.4, 0.6, 0],
      [-820, 0.35, 0.6, 0.8, 0.012],
      [-600, 0.75, 0.88, 0.98, 0.09],
      [-450, 0.9, 0.6, 0.55, 0.05],
      [-380, 0.9, 0.6, 0.55, 0],
      [300, 0.95, 0.88, 0.75, 0],
      [700, 1, 0.96, 0.88, 0.16],
    ]),
  },
]

/** Brain alone, extracted by the server (brain.py); 1 is 1.7 × the mean of the tissue. */
const BRAIN: RenderPreset = {
  id: 'brain',
  swatch: 'linear-gradient(135deg,#8d5a55,#f0cfc0)',
  stops: [
    [0.16, 0.45, 0.24, 0.23, 0],
    [0.3, 0.66, 0.42, 0.39, 0.45],
    [0.46, 0.83, 0.62, 0.57, 0.95],
    [0.62, 0.95, 0.83, 0.76, 1],
    [0.76, 1, 0.95, 0.9, 1],
    [1, 0.85, 0.2, 0.16, 1],
  ],
}

const MR: RenderPreset[] = [
  {
    id: 'tissue',
    swatch: 'linear-gradient(135deg,#2b2b2e,#f3efe9)',
    stops: [
      [0.1, 0.24, 0.23, 0.24, 0],
      [0.2, 0.4, 0.38, 0.38, 0.35],
      [0.45, 0.62, 0.6, 0.58, 0.8],
      [0.75, 0.9, 0.88, 0.85, 1],
      [1, 1, 1, 0.98, 1],
    ],
  },
  {
    id: 'warm',
    swatch: 'linear-gradient(135deg,#5a1f2c,#f2b08a)',
    stops: [
      [0.1, 0.18, 0.04, 0.08, 0],
      [0.2, 0.38, 0.12, 0.18, 0.35],
      [0.45, 0.76, 0.4, 0.36, 0.8],
      [0.75, 0.97, 0.78, 0.62, 1],
      [1, 1, 0.95, 0.86, 1],
    ],
  },
  {
    id: 'glass',
    swatch: 'linear-gradient(135deg,#123a52,#8fe3f2)',
    stops: [
      [0.15, 0.05, 0.3, 0.45, 0],
      [0.35, 0.15, 0.55, 0.7, 0.02],
      [0.6, 0.5, 0.85, 0.95, 0.07],
      [0.9, 1, 1, 1, 0.4],
    ],
  },
]

/** Whether the brain can be extracted: a T1-weighted volume of the whole head. */
const showsBrain = (study: Study) =>
  study.modality === 'MR' &&
  /BRAIN|HEAD/i.test(study.body_part) &&
  /T1|MP-?RAGE|SPGR|BRAVO/i.test(study.description) &&
  study.shape[0] * study.spacing[0] > 100

export function renderPresets(study: Study): RenderPreset[] {
  if (study.modality === 'CT') return CT
  return showsBrain(study) ? [BRAIN, ...MR] : MR
}

/** Preset a series opens with: vessels where contrast was injected for them, else bone. */
export function defaultPreset(study: Study): string {
  if (study.modality !== 'CT') return showsBrain(study) ? 'brain' : 'tissue'
  return /CTA|ANGIO/i.test(study.description) || study.body_part === 'HEART' ? 'vessels' : 'bone'
}

const SIZE = 1024

/** Transfer function as an RGBA texture row, with its values moved by `shift`. */
export function transferTable(stops: Stop[], shift: number): Uint8Array<ArrayBuffer> {
  const table = new Uint8Array(SIZE * 4)
  for (let i = 0; i < SIZE; i++) {
    const v = i / (SIZE - 1) - shift
    let k = stops.findIndex(([s]) => s > v)
    if (k < 0) k = stops.length
    const a = stops[Math.max(0, k - 1)]
    const b = stops[Math.min(stops.length - 1, k)]
    const f = a === b ? 0 : (v - a[0]) / (b[0] - a[0])
    for (let c = 0; c < 4; c++) table[i * 4 + c] = 255 * (a[c + 1] + f * (b[c + 1] - a[c + 1]))
    if (k === 0) table[i * 4 + 3] = 0
  }
  return table
}
