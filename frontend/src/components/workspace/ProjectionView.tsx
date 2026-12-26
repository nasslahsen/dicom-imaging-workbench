import { useEffect } from 'react'
import { urls } from '@/api/client'
import type { Plane, ProjectionMethod, Study } from '@/api/types'
import { Slider } from '@/components/ui/Slider'
import { fitSize, useElementSize } from '@/hooks/useElementSize'
import { label, useT } from '@/i18n'
import { VOLUME_COLOR } from '@/lib/categories'
import { PLANE_AXES, bodyShape, bodySpacing, type Triple } from '@/lib/geometry'
import { useWorkspace } from '@/state/workspace'

export function ProjectionView({ study }: { study: Study }) {
  const t = useT()
  const { projection, setProjection, cursor, setCursor, level, width, colormap } = useWorkspace()
  const { plane, method, slabMm } = projection
  const [ref, [cw, ch]] = useElementSize<HTMLDivElement>()
  const { fixed: axis, across, down } = PLANE_AXES[plane]
  const n = bodyShape(study)
  const mm = bodySpacing(study)
  const [w, h] = fitSize(cw, ch, (n[across] * mm[across]) / (n[down] * mm[down]))
  const depthMm = n[axis] * mm[axis]
  const slab = slabMm === null ? undefined : { center: cursor[axis], mm: slabMm }

  useEffect(() => {
    const el = ref.current
    if (!el || slabMm === null) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const next = [...useWorkspace.getState().cursor] as Triple
      next[axis] += Math.sign(e.deltaY)
      setCursor(next)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [ref, axis, slabMm, setCursor])

  const choice = (active: boolean) =>
    `chip ${active ? 'border-transparent font-semibold text-black' : 'chip-idle'}`

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-10 flex-wrap items-center gap-x-5 gap-y-1.5 border-b border-edge bg-surface px-3 py-1.5 text-xs">
        <div className="flex items-center gap-1.5">
          <span className="text-ink/60">{t.workspace.projection.method}</span>
          {(['mip', 'minip', 'mean'] as ProjectionMethod[]).map((m) => (
            <button
              key={m}
              className={choice(m === method)}
              style={m === method ? { backgroundColor: VOLUME_COLOR } : {}}
              onClick={() => setProjection({ method: m })}
            >
              {t.workspace.projection[m]}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-ink/60">{t.workspace.projection.plane}</span>
          {(['axial', 'coronal', 'sagittal'] as Plane[]).map((p) => (
            <button
              key={p}
              className={choice(p === plane)}
              style={p === plane ? { backgroundColor: VOLUME_COLOR } : {}}
              onClick={() => setProjection({ plane: p })}
            >
              {label(t.workspace.planes, p)}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button
            className={choice(slabMm === null)}
            style={slabMm === null ? { backgroundColor: VOLUME_COLOR } : {}}
            onClick={() => setProjection({ slabMm: null })}
          >
            {t.workspace.projection.fullVolume}
          </button>
          <button
            className={choice(slabMm !== null)}
            style={slabMm !== null ? { backgroundColor: VOLUME_COLOR } : {}}
            onClick={() => setProjection({ slabMm: slabMm ?? 20 })}
          >
            {t.workspace.projection.slab}
          </button>
          {slabMm !== null && (
            <label className="flex w-full items-center gap-2 sm:w-56">
              <Slider
                label={t.workspace.projection.slabMm}
                value={slabMm}
                min={Math.max(1, Math.ceil(mm[axis]))}
                max={Math.max(2, Math.floor(depthMm))}
                step={1}
                color={VOLUME_COLOR}
                onChange={(v) => setProjection({ slabMm: v })}
              />
              <span className="whitespace-nowrap font-mono text-ink/70">{slabMm} mm</span>
            </label>
          )}
        </div>
      </div>
      {slabMm !== null && (
        <p className="hint border-b border-edge bg-surface px-3 pb-1.5">
          {t.workspace.projection.centred} ({cursor[axis] + 1} / {n[axis]})
        </p>
      )}
      <div
        ref={ref}
        className="viewer flex aspect-square min-h-0 w-full items-center justify-center lg:aspect-auto lg:flex-1"
      >
        <img
          src={urls.projection(study.id, plane, method, { level, width, colormap }, slab)}
          alt={`${method} ${plane}`}
          style={{ width: w, height: h }}
          draggable={false}
        />
      </div>
    </div>
  )
}
