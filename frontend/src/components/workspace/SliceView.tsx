import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { urls } from '@/api/client'
import type { ProcessResult, Study } from '@/api/types'
import { MeasurementOverlay } from '@/components/workspace/MeasurementOverlay'
import { Ruler } from '@/components/workspace/Rulers'
import { SelectionOverlay, type Draft } from '@/components/workspace/SelectionOverlay'
import { useElementSize } from '@/hooks/useElementSize'
import { useT } from '@/i18n'
import { useViewer, type Tool } from '@/state/viewer'
import { useWorkspace } from '@/state/workspace'

type Point = [number, number]

const CURSOR: Record<Tool, string> = {
  window: 'cursor-crosshair',
  hand: 'cursor-grab active:cursor-grabbing',
  zoom: 'cursor-zoom-in',
  ruler: 'cursor-crosshair',
  angle: 'cursor-crosshair',
  marquee: 'cursor-crosshair',
  lasso: 'cursor-crosshair',
  grow: 'cursor-cell',
}
/** Part of the canvas the image fills at first. */
const MARGIN = 0.96

interface SliceViewProps {
  study: Study
  result: ProcessResult | null
  busy: boolean
}

export function SliceView({ study, result, busy }: SliceViewProps) {
  const t = useT()
  const { slice, setSlice, level, width, colormap, setWindow } = useWorkspace()
  const view = useViewer()
  const { setScale, reset, select, pick, movePoint } = view
  const [containerRef, [cw, ch]] = useElementSize<HTMLDivElement>()
  const svgRef = useRef<SVGSVGElement>(null)
  const [natural, setNatural] = useState<Point>([study.shape[2], study.shape[1]])
  const [split, setSplit] = useState(0.5)
  const [draft, setDraft] = useState<Draft | null>(null)
  const drag = useRef<{
    kind: Tool | 'split' | 'handle'
    start: Point
    level: number
    width: number
    pan: Point
    /** Point of a measurement that follows the pointer. */
    handle?: { id: number; point: number }
  } | null>(null)
  /** Angle whose third point still follows the pointer. */
  const open = useRef<number | null>(null)

  useEffect(() => {
    reset()
    select(null)
    pick(null)
  }, [study.id, reset, select, pick])

  const [z, rows, cols] = study.shape
  const mmPerPixel = (study.spacing[2] * cols) / natural[0]
  const after = result && result.slice === slice ? result.image : null
  const before = urls.slice(study.id, slice, { level, width, colormap })

  // Fit the image in the container, accounting for 90° rotations.
  const quarter = view.rotation % 180 !== 0
  const [iw, ih] = natural
  const fit = (Math.min(cw / (quarter ? ih : iw), ch / (quarter ? iw : ih)) || 0) * MARGIN
  const [w, h] = [iw * fit, ih * fit]
  const scale = fit * view.zoom
  const transform = `translate(${view.pan[0]}px, ${view.pan[1]}px) rotate(${view.rotation}deg) scale(${
    view.zoom * (view.flipH ? -1 : 1)
  }, ${view.zoom * (view.flipV ? -1 : 1)})`
  const [shownW, shownH] = quarter ? [ih * scale, iw * scale] : [iw * scale, ih * scale]
  useEffect(() => {
    if (scale > 0) setScale(scale)
  }, [scale, setScale])

  const toImage = useCallback((e: { clientX: number; clientY: number }): Point => {
    const svg = svgRef.current
    const matrix = svg?.getScreenCTM()
    if (!svg || !matrix) return [0, 0]
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse())
    return [p.x, p.y]
  }, [])

  // The wheel moves through the slices; with Ctrl or ⌘ it zooms.
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      if (e.ctrlKey || e.metaKey) useViewer.getState().zoomBy(Math.exp(-e.deltaY / 400))
      else setSlice(useWorkspace.getState().slice + Math.sign(e.deltaY))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [containerRef, setSlice])

  const measurements = view.measurements.filter((m) => m.study === study.id && m.slice === slice)
  // An angle left open (another tool, another slice) is dropped.
  useEffect(() => {
    return () => {
      if (open.current !== null) useViewer.getState().removeMeasurement(open.current)
      open.current = null
    }
  }, [slice, view.tool])

  /** Position in the image as fractions of its size, kept inside it. */
  const toFraction = (e: ReactPointerEvent): Point => {
    const [x, y] = toImage(e)
    return [Math.min(1, Math.max(0, x / iw)), Math.min(1, Math.max(0, y / ih))]
  }

  const onPointerDown = (e: ReactPointerEvent, kind: Tool | 'split' = view.tool) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    e.stopPropagation()
    if (kind === 'zoom') return view.zoomBy(e.altKey ? 1 / 1.5 : 1.5)
    if (kind === 'grow') return view.draw('grow', [toFraction(e)])
    if (kind === 'marquee') setDraft({ shape: view.marquee, points: [toFraction(e)] })
    if (kind === 'lasso') setDraft({ shape: 'lasso', points: [toFraction(e)] })
    if (kind === 'angle' && open.current !== null) {
      // The third click closes the angle.
      open.current = null
      return
    }
    const start: Point = [e.clientX, e.clientY]
    drag.current = { kind, start, level, width, pan: view.pan }
    if (kind === 'ruler' || kind === 'angle') {
      const p = toImage(e)
      const id = view.addMeasurement({ study: study.id, slice, kind, points: [p, p] })
      drag.current.handle = { id, point: 1 }
    } else pick(null)
  }

  const onPointerMove = (e: ReactPointerEvent) => {
    const d = drag.current
    if (!d) {
      if (open.current !== null) movePoint(open.current, 2, toImage(e))
      return
    }
    if (d.handle) movePoint(d.handle.id, d.handle.point, toImage(e))
    else if (d.kind === 'split') setSplit(Math.min(1, Math.max(0, toImage(e)[0] / iw)))
    else if (d.kind === 'marquee' || d.kind === 'lasso') {
      const point = toFraction(e)
      setDraft(
        (s) =>
          s && {
            ...s,
            points: d.kind === 'lasso' ? [...s.points, point] : [s.points[0], point],
          }
      )
    } else {
      const dx = e.clientX - d.start[0]
      const dy = e.clientY - d.start[1]
      if (d.kind === 'hand') view.setPan([d.pan[0] + dx, d.pan[1] + dy])
      else {
        const gain = (study.value_range[1] - study.value_range[0]) / 400
        setWindow(d.level - dy * gain, d.width + dx * gain)
      }
    }
  }
  const grab = (e: ReactPointerEvent, id: number, point: number) => {
    if (open.current !== null) return
    e.stopPropagation()
    containerRef.current?.setPointerCapture(e.pointerId)
    pick(id)
    drag.current = {
      kind: 'handle',
      start: [e.clientX, e.clientY],
      level,
      width,
      pan: view.pan,
      handle: { id, point },
    }
  }

  const release = (e: ReactPointerEvent) => {
    const d = drag.current
    drag.current = null
    if (d?.handle && d.kind !== 'handle') {
      const { id } = d.handle
      const moved = Math.hypot(e.clientX - d.start[0], e.clientY - d.start[1])
      // A click without a drag draws nothing.
      if (moved < 4) view.removeMeasurement(id)
      else if (d.kind === 'angle') {
        view.addPoint(id, toImage(e))
        open.current = id
      }
    }
    if (!draft) return
    const [xs, ys] = [0, 1].map((k) => draft.points.map((p) => p[k]))
    const size = Math.max(
      (Math.max(...xs) - Math.min(...xs)) * iw,
      (Math.max(...ys) - Math.min(...ys)) * ih
    )
    // A click without a drag removes the selection.
    if (size * scale < 4 || (draft.shape === 'lasso' && draft.points.length < 3)) select(null)
    else view.draw(draft.shape, draft.points.slice(0, 2000))
    setDraft(null)
  }

  const ruler = { pxPerMm: scale / mmPerPixel }
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {view.rulers && (
        <div className="flex border-b border-edge bg-surface max-lg:hidden">
          <span className="w-[18px] flex-shrink-0 border-r border-edge" />
          <Ruler length={cw} origin={(cw - shownW) / 2 + view.pan[0]} {...ruler} />
        </div>
      )}
      <div className="flex min-h-0 flex-1">
        {view.rulers && (
          <div className="relative w-[18px] flex-shrink-0 overflow-hidden border-r border-edge bg-surface max-lg:hidden">
            <div className="absolute inset-0">
              <Ruler vertical length={ch} origin={(ch - shownH) / 2 + view.pan[1]} {...ruler} />
            </div>
          </div>
        )}
        <div
          ref={containerRef}
          className={`viewer aspect-square w-full touch-none select-none lg:aspect-auto lg:w-auto lg:flex-1 ${CURSOR[view.tool]}`}
          onPointerDown={(e) => onPointerDown(e)}
          onPointerMove={onPointerMove}
          onPointerUp={release}
          onPointerCancel={release}
        >
          <div
            className="absolute bg-black"
            style={{
              left: (cw - w) / 2,
              top: (ch - h) / 2,
              width: w,
              height: h,
              transform,
              filter: view.invert ? 'invert(1)' : undefined,
            }}
          >
            <img
              src={before}
              alt={t.workspace.viewer.before}
              className="absolute inset-0 h-full w-full"
              style={{ imageRendering: scale > 4 ? 'pixelated' : 'auto' }}
              draggable={false}
              onLoad={(e) =>
                setNatural([e.currentTarget.naturalWidth, e.currentTarget.naturalHeight])
              }
            />
            {after && (
              <img
                src={after}
                alt={t.workspace.viewer.after}
                className="absolute inset-0 h-full w-full"
                style={{
                  imageRendering: scale > 4 ? 'pixelated' : 'auto',
                  clipPath: `inset(0 0 0 ${split * 100}%)`,
                }}
                draggable={false}
              />
            )}
            <svg
              ref={svgRef}
              viewBox={`0 0 ${iw} ${ih}`}
              className="absolute inset-0 h-full w-full overflow-visible"
            >
              <SelectionOverlay draft={draft} width={iw} height={ih} />
              {after && (
                <g>
                  <line
                    x1={split * iw}
                    x2={split * iw}
                    y1={0}
                    y2={ih}
                    stroke="white"
                    strokeOpacity={0.8}
                    vectorEffect="non-scaling-stroke"
                  />
                  <circle
                    cx={split * iw}
                    cy={ih / 2}
                    r={10 / Math.max(scale, 1e-3)}
                    fill="black"
                    fillOpacity={0.55}
                    stroke="white"
                    strokeWidth={2}
                    vectorEffect="non-scaling-stroke"
                    className="cursor-ew-resize"
                    onPointerDown={(e) => onPointerDown(e, 'split')}
                    onPointerMove={onPointerMove}
                    onPointerUp={release}
                  />
                </g>
              )}
              <MeasurementOverlay
                measurements={measurements}
                picked={view.picked}
                scale={scale}
                mmPerPixel={mmPerPixel}
                transform={view}
                editable={view.tool === 'ruler' || view.tool === 'angle'}
                onGrab={grab}
              />
            </svg>
          </div>

          <div className="viewer-label absolute left-3 top-2.5">
            <p>{study.description}</p>
            <p>
              {slice + 1} / {z} · {cols}×{rows}
            </p>
          </div>
          <div className="viewer-label absolute right-3 top-2.5 text-right">
            <p>
              L {Math.round(level)} · W {Math.round(width)}
            </p>
            {view.selection && view.region?.stats && (
              <p className="text-measure">
                {view.region.stats.mean.toFixed(0)} ± {view.region.stats.sd.toFixed(0)}
                {study.modality === 'CT' && ' HU'}
              </p>
            )}
            {busy && <p className="text-white/80">{t.workspace.viewer.processing}</p>}
          </div>
          {after && (
            <>
              <span className="viewer-tag absolute bottom-3 left-3">
                {t.workspace.viewer.before}
              </span>
              <span className="viewer-tag absolute bottom-3 right-3">
                {t.workspace.viewer.after}
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
