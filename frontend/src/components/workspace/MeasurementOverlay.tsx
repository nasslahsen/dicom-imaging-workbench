import type { PointerEvent } from 'react'
import { measured } from '@/lib/measure'
import { MEASURE } from '@/lib/theme'
import type { Measurement, Transform } from '@/state/viewer'

type Point = [number, number]

interface MeasurementOverlayProps {
  measurements: Measurement[]
  picked: number | null
  /** Screen pixels per image pixel. */
  scale: number
  mmPerPixel: number
  transform: Transform
  /** Handles can be dragged with the measuring tools. */
  editable: boolean
  onGrab: (e: PointerEvent, id: number, point: number) => void
}

/** Lengths and angles over the image, with their values kept upright. */
export function MeasurementOverlay({
  measurements,
  picked,
  scale,
  mmPerPixel,
  transform,
  editable,
  onGrab,
}: MeasurementOverlayProps) {
  const px = 1 / Math.max(scale, 1e-3)
  const { rotation, flipH, flipV } = transform
  return (
    <g data-testid="measurements" className={editable ? undefined : 'pointer-events-none'}>
      {measurements.map((m) => {
        const text = measured(m, mmPerPixel)
        const [x, y]: Point =
          m.kind === 'angle'
            ? m.points[1]
            : [(m.points[0][0] + m.points[1][0]) / 2, (m.points[0][1] + m.points[1][1]) / 2]
        const path = m.points.map((p) => p.join(',')).join(' ')
        const active = m.id === picked
        return (
          <g key={m.id}>
            {[
              ['black', 4, 0.55],
              [MEASURE, active ? 2.5 : 1.75, 1],
            ].map(([stroke, width, opacity]) => (
              <polyline
                key={stroke}
                points={path}
                fill="none"
                stroke={stroke as string}
                strokeWidth={width}
                strokeOpacity={opacity}
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {m.points.map((p, i) => (
              <g key={i} onPointerDown={(e) => editable && onGrab(e, m.id, i)}>
                <circle cx={p[0]} cy={p[1]} r={10 * px} fill="transparent" />
                <circle
                  cx={p[0]}
                  cy={p[1]}
                  r={(active ? 4 : 3) * px}
                  fill={active ? 'white' : MEASURE}
                  stroke={MEASURE}
                  strokeWidth={1.5}
                  vectorEffect="non-scaling-stroke"
                  className={editable ? 'cursor-move' : undefined}
                />
              </g>
            ))}
            {text && (
              <g
                className="pointer-events-none"
                transform={`translate(${x} ${y}) scale(${flipH ? -px : px} ${flipV ? -px : px}) rotate(${-rotation})`}
              >
                <text
                  x={12}
                  y={-10}
                  fill={MEASURE}
                  stroke="black"
                  strokeWidth={3}
                  strokeOpacity={0.75}
                  paintOrder="stroke"
                  className="font-mono text-[13px] font-semibold"
                >
                  {text}
                </text>
              </g>
            )}
          </g>
        )
      })}
    </g>
  )
}
