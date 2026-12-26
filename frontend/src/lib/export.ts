import { urls } from '@/api/client'
import type { ProcessResult, Study } from '@/api/types'
import { useWorkspace } from '@/state/workspace'

/** Downloads the slice in front: the result of the layers when there are any, else the slice. */
export function exportSlice(study: Study, result: ProcessResult | null) {
  const { slice, level, width, colormap } = useWorkspace.getState()
  const processed = result?.slice === slice ? result.image : null
  const a = document.createElement('a')
  a.href = processed ?? urls.slice(study.id, slice, { level, width, colormap })
  a.download = `${study.id}-slice-${slice + 1}${processed ? '-processed' : ''}.png`
  a.click()
}

/** Downloads the 3-D view as it is on the screen. */
export function exportScene(study: Study) {
  const canvas = document.querySelector<HTMLCanvasElement>('[data-testid=stage] canvas')
  if (!canvas) return
  const a = document.createElement('a')
  a.href = canvas.toDataURL('image/png')
  a.download = `${study.id}-3d.png`
  a.click()
}
