import type { Selection } from '@/api/types'
import { useViewer } from '@/state/viewer'

export type Draft = Pick<Selection, 'shape' | 'points'>

const line = (points: [number, number][], w: number, h: number) =>
  points.map(([x, y], i) => `${i ? 'L' : 'M'}${x * w},${y * h}`).join('')

function draftPath({ shape, points }: Draft, w: number, h: number): string {
  if (shape === 'lasso' || points.length < 2) return line(points, w, h)
  const [[x0, y0], [x1, y1]] = points
  if (shape === 'rectangle') {
    return `${line(
      [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
      ],
      w,
      h
    )}Z`
  }
  const [rx, ry] = [(Math.abs(x1 - x0) / 2) * w, (Math.abs(y1 - y0) / 2) * h]
  const [left, right, y] = [Math.min(x0, x1) * w, Math.max(x0, x1) * w, ((y0 + y1) / 2) * h]
  return `M${left},${y}A${rx},${ry} 0 1 1 ${right},${y}A${rx},${ry} 0 1 1 ${left},${y}Z`
}

/** Moving dashes around the selection, or around the shape being drawn. */
export function SelectionOverlay({
  draft,
  width,
  height,
}: {
  draft: Draft | null
  width: number
  height: number
}) {
  const { selection, region } = useViewer()
  const d = draft
    ? draftPath(draft, width, height)
    : selection && region
      ? region.outlines.map((o) => `${line(o, width, height)}Z`).join('')
      : ''
  if (!d) return null
  return (
    <g fill="none" strokeWidth={1.25} className="pointer-events-none" data-testid="selection">
      <path d={d} stroke="black" vectorEffect="non-scaling-stroke" />
      <path d={d} stroke="white" vectorEffect="non-scaling-stroke" className="marching-ants" />
    </g>
  )
}
