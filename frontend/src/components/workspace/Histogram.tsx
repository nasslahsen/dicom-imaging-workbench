import { useT } from '@/i18n'
import { MEASURE } from '@/lib/theme'

/** Display histogram before and after processing, on a square-root scale. */
export function Histogram({
  before,
  after,
  marker,
  color,
}: {
  before: number[]
  after: number[] | null
  marker: number | null
  color: string
}) {
  const t = useT()
  const W = 256
  const H = 80
  const peak = Math.max(...before, ...(after ?? []), 1e-9)
  const path = (bins: number[]) =>
    bins
      .map(
        (v, i) =>
          `${i === 0 ? 'M' : 'L'}${((i + 0.5) / bins.length) * W},${H - Math.sqrt(v / peak) * (H - 4)}`
      )
      .join(' ')
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="well h-20 w-full" preserveAspectRatio="none">
        <path
          d={`${path(before)} L${W},${H} L0,${H} Z`}
          className="fill-ink/15 stroke-ink/40"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
        {after && (
          <path
            d={path(after)}
            fill="none"
            stroke={color}
            strokeWidth={1.5}
            vectorEffect="non-scaling-stroke"
          />
        )}
        {marker !== null && (
          <line
            x1={marker * W}
            x2={marker * W}
            y1={0}
            y2={H}
            stroke={MEASURE}
            strokeWidth={1.5}
            strokeDasharray="3 2"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>
      <figcaption className="mt-1 flex flex-wrap gap-3 text-[11px] text-ink/60">
        <span>▬ {t.workspace.results.before}</span>
        {after && <span style={{ color }}>▬ {t.workspace.results.after}</span>}
        {marker !== null && <span className="text-measure">┆ {t.workspace.results.threshold}</span>}
        <span className="ml-auto">√ count</span>
      </figcaption>
    </figure>
  )
}
