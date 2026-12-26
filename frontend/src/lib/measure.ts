import type { Measurement } from '@/state/viewer'

/** Length in mm, or angle in degrees at the second of three points. */
export function measured({ kind, points }: Pick<Measurement, 'kind' | 'points'>, mm: number) {
  const [a, b, c] = points
  if (kind === 'ruler') return `${(Math.hypot(b[0] - a[0], b[1] - a[1]) * mm).toFixed(1)} mm`
  if (!c) return ''
  const [u, v] = [a, c].map((p) => Math.atan2(p[1] - b[1], p[0] - b[0]))
  const turn = Math.abs(((u - v) * 180) / Math.PI)
  return `${Math.min(turn, 360 - turn).toFixed(1)}°`
}
