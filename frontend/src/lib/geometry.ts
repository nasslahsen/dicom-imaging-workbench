import type { Plane, Study } from '@/api/types'

export type Triple = [number, number, number]

/** Patient axis (0 superior, 1 posterior, 2 left) that each plane cuts, and that it shows. */
export const PLANE_AXES: Record<Plane, { fixed: 0 | 1 | 2; across: 0 | 1 | 2; down: 0 | 1 | 2 }> = {
  axial: { fixed: 0, across: 2, down: 1 },
  coronal: { fixed: 1, across: 2, down: 0 },
  sagittal: { fixed: 2, across: 1, down: 0 },
}

/** Patient axis along which the slices of a series follow each other. */
export const SLICE_AXIS: Record<Plane, 0 | 1 | 2> = { axial: 0, coronal: 1, sagittal: 2 }

/** (slice, row, column) values of a series, reordered to patient axes. */
function toBody([s, r, c]: Triple, plane: Plane): Triple {
  if (plane === 'coronal') return [r, s, c]
  if (plane === 'sagittal') return [r, c, s]
  return [s, r, c]
}

export const bodyShape = (study: Study): Triple => toBody(study.shape, study.plane)
export const bodySpacing = (study: Study): Triple => toBody(study.spacing, study.plane)
