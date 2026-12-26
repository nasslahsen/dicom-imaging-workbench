import { useState } from 'react'
import type { Category, ProcessResult, Quality, Study } from '@/api/types'
import { Modal } from '@/components/ui/Modal'
import { Histogram } from '@/components/workspace/Histogram'
import { label, useT } from '@/i18n'
import { categoryColor } from '@/lib/categories'

const pct = (v: number) => `${(v * 100).toFixed(v < 0.1 ? 2 : 1)} %`

function formatExtra(key: string, value: number, study: Study, units: string | undefined): string {
  switch (key) {
    case 'threshold':
      return units === 'raw'
        ? `${value.toFixed(0)} ${study.modality === 'CT' ? 'HU' : ''}`.trim()
        : value.toFixed(3)
    case 'area_mm2':
      return value > 1000 ? `${(value / 100).toFixed(1)} cm²` : `${value.toFixed(0)} mm²`
    case 'coefficient_ratio':
      return `${value.toFixed(1)} : 1`
    case 'area_fraction':
    case 'edge_fraction':
    case 'energy_kept':
    case 'kept_fraction':
      return pct(value)
    default:
      return String(value)
  }
}

function QualityValue({ q }: { q: Quality }) {
  const t = useT()
  return (
    <div className="grid grid-cols-2 gap-2">
      <div className="well px-2.5 py-1.5">
        <p className="text-[11px] text-ink/60">{t.workspace.results.psnr}</p>
        <p className="font-mono text-base font-semibold tabular-nums text-ink">
          {q.psnr === null ? '∞' : q.psnr.toFixed(1)}{' '}
          <span className="text-xs font-normal text-ink/60">dB</span>
        </p>
      </div>
      <div className="well px-2.5 py-1.5">
        <p className="text-[11px] text-ink/60">{t.workspace.results.ssim}</p>
        <p className="font-mono text-base font-semibold tabular-nums text-ink">
          {q.ssim.toFixed(3)}
        </p>
      </div>
    </div>
  )
}

function Kernel({ values }: { values: number[][] }) {
  const flat = values.flat()
  const max = Math.max(...flat.map(Math.abs), 1e-12)
  const n = values.length
  return (
    <svg viewBox={`0 0 ${n} ${n}`} className="h-24 w-24 rounded" shapeRendering="crispEdges">
      {values.map((row, y) =>
        row.map((v, x) => (
          <rect
            key={`${x}-${y}`}
            x={x}
            y={y}
            width={1}
            height={1}
            className="fill-ink"
            fillOpacity={0.08 + 0.92 * (Math.abs(v) / max)}
          />
        ))
      )}
    </svg>
  )
}

function SingularValues({
  values,
  rank,
  color,
}: {
  values: number[]
  rank: number
  color: string
}) {
  const W = 256
  const H = 60
  const x = (i: number) => (i / (values.length - 1)) * W
  // Log scale: σ/σ₁ = 1 at the top, 10⁻⁴ at the bottom.
  const y = (v: number) => 2 + (-Math.log10(Math.max(v, 1e-4)) / 4) * (H - 4)
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="well h-16 w-full" preserveAspectRatio="none">
      <path
        d={d}
        fill="none"
        className="stroke-ink/60"
        strokeWidth={1.5}
        vectorEffect="non-scaling-stroke"
      />
      {rank <= values.length && (
        <line
          x1={x(rank - 1)}
          x2={x(rank - 1)}
          y1={0}
          y2={H}
          stroke={color}
          strokeWidth={1.5}
          vectorEffect="non-scaling-stroke"
        />
      )}
    </svg>
  )
}

/** Measurements of the processed slice against the original. */
export function Results({
  study,
  result,
  category,
}: {
  study: Study
  result: ProcessResult
  category: Category | undefined
}) {
  const t = useT()
  const [zoomed, setZoomed] = useState<{ name: string; image: string } | null>(null)
  const color = categoryColor(category)
  const { extras } = result
  const scalar = Object.entries(extras).filter(
    (e): e is [string, number] => typeof e[1] === 'number' && e[0] in t.workspace.extras
  )

  return (
    <div className="mt-4 border-t border-edge pt-3">
      <div className="space-y-3">
        {result.quality ? (
          <>
            <p className="text-[11px] text-ink/60">{t.workspace.results.quality}</p>
            <QualityValue q={result.quality} />
          </>
        ) : (
          <p className="text-[12px] text-ink/60">{t.workspace.results.notComparable}</p>
        )}

        {result.trace.length > 1 && (
          <table className="w-full text-[12px]">
            <caption className="mb-1 text-left text-[11px] text-ink/60">
              {t.workspace.results.perStep}
            </caption>
            <tbody>
              {result.trace.map((s, i) => (
                <tr key={i} className="border-t border-ink/5">
                  <td className="py-1 pr-2 text-ink/80">
                    {i + 1}. {label(t.algorithms, s.algorithm)}
                  </td>
                  <td className="py-1 text-right font-mono text-ink/70">
                    {s.quality
                      ? `${s.quality.psnr === null ? '∞' : s.quality.psnr.toFixed(1)} dB · ${s.quality.ssim.toFixed(3)}`
                      : 'n/a'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {scalar.length > 0 && (
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-[12px]">
            {scalar.map(([key, value]) => (
              <div key={key} className="contents">
                <dt className="text-ink/60">{label(t.workspace.extras, key)}</dt>
                <dd className="text-right font-mono text-ink">
                  {formatExtra(key, value, study, extras.threshold_units as string | undefined)}
                </dd>
              </div>
            ))}
          </dl>
        )}

        <div>
          <p className="mb-1 text-[11px] text-ink/60">{t.workspace.results.histogram}</p>
          <Histogram {...result.histogram} color={color} />
        </div>

        {Array.isArray(extras.singular_values) && (
          <div>
            <p className="mb-1 text-[11px] text-ink/60">{t.workspace.results.singularValues}</p>
            <SingularValues
              values={extras.singular_values as number[]}
              rank={Number(extras.rank)}
              color={color}
            />
          </div>
        )}

        {Array.isArray(extras.kernel) && (
          <div className="flex items-center gap-3">
            <Kernel values={extras.kernel as number[][]} />
            <p className="text-[11px] text-ink/60">{t.workspace.results.kernel}</p>
          </div>
        )}

        {result.steps.length > 0 && (
          <div>
            <p className="mb-1 text-[11px] text-ink/60">{t.workspace.results.steps}</p>
            <div className="grid grid-cols-3 gap-1.5">
              {result.steps.map((s) => (
                <button key={s.name} onClick={() => setZoomed(s)} className="group text-left">
                  <img
                    src={s.image}
                    alt=""
                    className="aspect-square w-full rounded bg-black object-contain"
                  />
                  <span className="mt-0.5 block text-[10px] leading-tight text-ink/60 group-hover:text-ink">
                    {label(t.workspace.stepNames, s.name)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
      {zoomed && (
        <Modal
          title={label(t.workspace.stepNames, zoomed.name)}
          onClose={() => setZoomed(null)}
          wide
        >
          <img src={zoomed.image} alt="" className="mx-auto max-h-[75vh] bg-black" />
        </Modal>
      )}
    </div>
  )
}
