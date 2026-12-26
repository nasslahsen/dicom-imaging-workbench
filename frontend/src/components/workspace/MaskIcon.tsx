import { WandSparkles } from 'lucide-react'
import type { Selection } from '@/api/types'

/** Miniature of a layer mask: white where the layer acts. */
export function MaskIcon({ mask }: { mask: Selection }) {
  const [inside, outside] = mask.inverted ? ['black', 'white'] : ['white', 'black']
  if (mask.shape === 'grow') {
    return (
      <span
        className="flex h-6 w-6 items-center justify-center border border-ink/40"
        style={{ background: outside, color: inside }}
      >
        <WandSparkles size={12} />
      </span>
    )
  }
  const [[x0, y0], [x1, y1] = [0, 0]] = mask.points
  return (
    <svg
      viewBox="0 0 1 1"
      preserveAspectRatio="none"
      className="h-6 w-6 border border-ink/40"
      style={{ background: outside }}
    >
      {mask.shape === 'lasso' ? (
        <polygon points={mask.points.join(' ')} fill={inside} />
      ) : mask.shape === 'ellipse' ? (
        <ellipse
          cx={(x0 + x1) / 2}
          cy={(y0 + y1) / 2}
          rx={Math.abs(x1 - x0) / 2}
          ry={Math.abs(y1 - y0) / 2}
          fill={inside}
        />
      ) : (
        <rect
          x={Math.min(x0, x1)}
          y={Math.min(y0, y1)}
          width={Math.abs(x1 - x0)}
          height={Math.abs(y1 - y0)}
          fill={inside}
        />
      )}
    </svg>
  )
}
