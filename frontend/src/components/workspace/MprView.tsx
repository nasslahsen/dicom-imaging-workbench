import { useEffect, useRef, useState } from 'react'
import { Maximize2 } from 'lucide-react'
import { urls } from '@/api/client'
import type { Plane, Study } from '@/api/types'
import { fitSize, useElementSize } from '@/hooks/useElementSize'
import { label, useT } from '@/i18n'
import { PLANE_AXES, bodyShape, bodySpacing, type Triple } from '@/lib/geometry'
import { MEASURE } from '@/lib/theme'
import { useWorkspace } from '@/state/workspace'

const COLOR: Record<Plane, string> = { axial: MEASURE, coronal: '#45B5FF', sagittal: '#FF6BB5' }

interface PaneProps {
  study: Study
  plane: Plane
  /** The large pane of the layout; the other two offer a button to take its place. */
  main: boolean
  onEnlarge: () => void
}

function Pane({ study, plane, main, onEnlarge }: PaneProps) {
  const t = useT()
  const { cursor, setCursor, level, width, colormap } = useWorkspace()
  const [ref, [cw, ch]] = useElementSize<HTMLDivElement>()
  const box = useRef<HTMLDivElement>(null)
  const { fixed, across, down } = PLANE_AXES[plane]
  const color = COLOR[plane]
  const n = bodyShape(study)
  const mm = bodySpacing(study)
  const [w, h] = fitSize(cw, ch, (n[across] * mm[across]) / (n[down] * mm[down]))
  // Superior is up.
  const flipDown = down === 0
  const fx = (cursor[across] + 0.5) / n[across]
  const fy = flipDown ? 1 - (cursor[down] + 0.5) / n[down] : (cursor[down] + 0.5) / n[down]

  const moveTo = (e: { clientX: number; clientY: number }) => {
    const r = box.current?.getBoundingClientRect()
    if (!r) return
    const next = [...cursor] as Triple
    next[across] = ((e.clientX - r.left) / r.width) * n[across] - 0.5
    const v = (e.clientY - r.top) / r.height
    next[down] = (flipDown ? 1 - v : v) * n[down] - 0.5
    setCursor(next)
  }

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const next = [...useWorkspace.getState().cursor] as Triple
      next[fixed] += Math.sign(e.deltaY)
      setCursor(next)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [ref, fixed, setCursor])

  return (
    <div
      className={`viewer flex h-[min(92vw,420px)] min-h-0 flex-col p-2 sm:h-auto ${
        main ? 'order-first sm:row-span-2' : ''
      }`}
    >
      <div
        className="mb-1 flex min-h-6 items-center justify-between font-mono text-[11px]"
        style={{ color }}
      >
        <span>{label(t.workspace.planes, plane)}</span>
        <span className="flex items-center gap-1 text-white/50">
          {cursor[fixed] + 1} / {n[fixed]}
          {!main && (
            <button
              onClick={onEnlarge}
              className="hidden h-6 w-6 items-center justify-center rounded-md hover:bg-white/10 hover:text-white sm:inline-flex"
              aria-label={`${t.workspace.enlarge}: ${label(t.workspace.planes, plane)}`}
              title={t.workspace.enlarge}
            >
              <Maximize2 size={13} />
            </button>
          )}
        </span>
      </div>
      <div ref={ref} className="relative flex min-h-0 flex-1 items-center justify-center">
        <div
          ref={box}
          className="relative cursor-crosshair touch-none"
          style={{ width: w, height: h }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            moveTo(e)
          }}
          onPointerMove={(e) => e.buttons && moveTo(e)}
        >
          <img
            src={urls.plane(study.id, plane, cursor[fixed], { level, width, colormap })}
            alt={label(t.workspace.planes, plane)}
            className="h-full w-full"
            draggable={false}
          />
          <div
            className="pointer-events-none absolute inset-y-0 w-px opacity-70"
            style={{ left: `${fx * 100}%`, backgroundColor: color }}
          />
          <div
            className="pointer-events-none absolute inset-x-0 h-px opacity-70"
            style={{ top: `${fy * 100}%`, backgroundColor: color }}
          />
        </div>
      </div>
    </div>
  )
}

export function MprView({ study }: { study: Study }) {
  const t = useT()
  const [main, setMain] = useState<Plane>(study.plane)
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-px bg-edge sm:h-[70vh] sm:flex-none sm:grid-cols-[2fr_1fr] sm:grid-rows-2 lg:h-auto lg:flex-1">
        {(['axial', 'coronal', 'sagittal'] as const).map((p) => (
          <Pane key={p} study={study} plane={p} main={p === main} onEnlarge={() => setMain(p)} />
        ))}
      </div>
      <p className="hint border-t border-edge bg-surface px-3 py-1">{t.workspace.mprHint}</p>
    </div>
  )
}
