/** Shapes of the backend's JSON (see backend/app/api/routes.py). */

export type Modality = 'CT' | 'MR' | string

export interface Study {
  id: string
  source: 'sample' | 'upload'
  modality: Modality
  description: string
  body_part: string
  shape: [number, number, number] // slices, rows, columns
  spacing: [number, number, number] // mm: slice, row, column
  plane: Plane // acquisition plane of the slices
  window: [number, number] // level, width
  value_range: [number, number]
  surface_level: number
  /** False for radiographs, whose images are not the slices of a volume. */
  volumetric: boolean
  created: number
  attribution: { collection: string; doi: string; license: string; patient_id: string } | null
}

export type Category =
  | 'noise'
  | 'filtering'
  | 'frequency'
  | 'contrast'
  | 'threshold'
  | 'edges'
  | 'morphology'
  | 'compression'

export interface ParamSpec {
  key: string
  default: number
  min: number
  max: number
  step: number
  unit: string
}

export interface AlgorithmSpec {
  id: string
  category: Category
  library: boolean
  params: ParamSpec[]
}

export type SelectionShape = 'rectangle' | 'ellipse' | 'lasso' | 'grow'

/** Part of the slice; points are fractions of the image width and height. */
export interface Selection {
  shape: SelectionShape
  points: [number, number][]
  /** Grow only: accepted difference, as a fraction of the intensity range. */
  tolerance: number
  /** Soft edge, in pixels. */
  feather: number
  inverted: boolean
}

export interface Region {
  outlines: [number, number][][]
  /** null when the selection holds no pixel. */
  stats: {
    pixels: number
    area_mm2: number
    mean: number
    sd: number
    median: number
    min: number
    max: number
  } | null
}

export interface ChainStep {
  algorithm: string
  params: Record<string, number>
  opacity?: number
  /** The step acts inside this selection only. */
  selection?: Selection | null
}

export type Domain = 'raw' | 'unit' | 'derived' | 'mask'

export interface Quality {
  psnr: number | null // null when the images are identical (∞ dB)
  ssim: number
}

export interface ProcessResult {
  slice: number
  domain: Domain
  image: string
  quality: Quality | null
  trace: { algorithm: string; domain: Domain; quality: Quality | null }[]
  extras: Record<string, number | string | number[] | number[][]>
  steps: { name: string; image: string }[]
  histogram: { before: number[]; after: number[] | null; marker: number | null }
  elapsed_ms: number
}

export interface DicomTag {
  tag: string
  keyword: string
  vr: string
  value: string
  hidden: boolean
}

export type Plane = 'axial' | 'coronal' | 'sagittal'
export type ProjectionMethod = 'mip' | 'minip' | 'mean'
export type Colormap = 'gray' | 'bone' | 'hot' | 'viridis' | 'inferno'

export interface Display {
  level: number
  width: number
  colormap: Colormap
}
