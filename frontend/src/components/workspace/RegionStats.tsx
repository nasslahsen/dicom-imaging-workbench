import type { Study } from '@/api/types'
import { useT } from '@/i18n'
import { useViewer } from '@/state/viewer'

const area = (mm2: number) =>
  mm2 >= 1000 ? `${(mm2 / 100).toFixed(1)} cm²` : `${mm2.toFixed(1)} mm²`

/** Area and intensities of the selection, on the untouched slice. */
export function RegionStats({ study }: { study: Study }) {
  const t = useT().workspace.selection
  const { selection, region } = useViewer()
  if (!selection || !region) return null
  const { stats } = region
  const unit = study.modality === 'CT' ? ' HU' : ''
  const value = (v: number) => `${v.toFixed(Math.abs(v) < 100 ? 1 : 0)}${unit}`
  const rows: [string, string][] = stats
    ? [
        [t.area, area(stats.area_mm2)],
        [t.mean, value(stats.mean)],
        [t.sd, value(stats.sd)],
        [t.median, value(stats.median)],
        [t.range, `${value(stats.min)} … ${value(stats.max)}`],
        [t.pixels, stats.pixels.toLocaleString()],
      ]
    : []
  return (
    <section className="mb-4 border-b border-edge pb-3">
      <h3 className="mb-1.5 text-[13px] font-semibold text-measure">{t.title}</h3>
      {stats ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[12px]">
          {rows.map(([name, shown]) => (
            <div key={name} className="contents">
              <dt className="text-ink/60">{name}</dt>
              <dd className="text-right font-mono text-ink">{shown}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="hint">{t.empty}</p>
      )}
    </section>
  )
}
