/** Steps a ruler may use between labels, in mm. */
const STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500]
const THICKNESS = 18

interface RulerProps {
  vertical?: boolean
  /** Length of the ruler, in screen pixels. */
  length: number
  /** Position of the zero, at the edge of the image. */
  origin: number
  pxPerMm: number
}

/** Edge ruler in millimetres, following the zoom and the position of the image. */
export function Ruler({ vertical = false, length, origin, pxPerMm }: RulerProps) {
  const step = STEPS.find((s) => s * pxPerMm >= 48) ?? 1000
  const minor = step / 5
  const ticks: number[] = []
  if (pxPerMm > 0) {
    const last = (length - origin) / pxPerMm
    for (let k = Math.ceil(-origin / pxPerMm / minor); k * minor <= last; k++) ticks.push(k)
  }
  return (
    <svg
      aria-hidden="true"
      width={vertical ? THICKNESS : length}
      height={vertical ? length : THICKNESS}
      className="block bg-surface text-ink/45"
    >
      {ticks.map((k) => {
        const p = Math.round(origin + k * minor * pxPerMm) + 0.5
        const major = k % 5 === 0
        const from = major ? 0 : THICKNESS - 5
        const text = String(Math.round(k * minor))
        return (
          <g key={k}>
            {vertical ? (
              <line x1={from} x2={THICKNESS} y1={p} y2={p} stroke="currentColor" />
            ) : (
              <line x1={p} x2={p} y1={from} y2={THICKNESS} stroke="currentColor" />
            )}
            {major && (
              <text
                x={vertical ? 0 : p + 3}
                y={vertical ? 0 : 9}
                transform={vertical ? `translate(9 ${p + 3}) rotate(90)` : undefined}
                className="fill-ink/70 font-mono text-[9px]"
              >
                {text}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}
