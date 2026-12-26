import type { ProjectionMethod, Study } from '@/api/types'
import type { View } from '@/state/workspace'

/** Standard CT windows (level, width) in HU. */
export const CT_PRESETS: [key: string, level: number, width: number][] = [
  ['soft', 40, 400],
  ['lung', -600, 1500],
  ['bone', 400, 1800],
  ['mediastinum', 50, 350],
  ['brain', 40, 80],
  ['liver', 60, 160],
]

/** Bone window for projections, wide enough to keep soft tissue visible behind the ribs. */
const PROJECTION_WINDOW: [number, number] = [300, 1400]

/**
 * Window a study opens with in a given view. The window stored in a CT series is chosen for
 * thin slices; a maximum intensity projection keeps the densest voxel of each ray, so a
 * lung window would saturate it to white.
 */
export function defaultWindow(
  study: Study,
  view: View,
  method: ProjectionMethod
): [number, number] {
  if (study.modality === 'CT' && view === 'projection' && method === 'mip') return PROJECTION_WINDOW
  return study.window
}
