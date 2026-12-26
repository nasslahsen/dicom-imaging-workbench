import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Eye, Hand, Ruler, SunMedium, ZoomIn } from 'lucide-react'
import { urls } from '@/api/client'
import type { Category } from '@/api/types'
import { Histogram } from '@/components/workspace/Histogram'
import { useShowcase } from '@/hooks/useShowcase'
import { label, useT } from '@/i18n'
import { CATEGORIES, categoryColor, categoryStyle } from '@/lib/categories'
import { SHOWCASE } from '@/lib/showcase'

/** Real before and after of the chosen family, with a handle to compare them. */
function Comparison({ category, after }: { category: Category; after: string | undefined }) {
  const t = useT()
  const { study, slice, display, step } = SHOWCASE[category]
  const [split, setSplit] = useState(0.5)
  const box = useRef<HTMLDivElement>(null)
  const move = (clientX: number) => {
    const r = box.current?.getBoundingClientRect()
    if (r) setSplit(Math.min(1, Math.max(0, (clientX - r.left) / r.width)))
  }
  return (
    <div
      ref={box}
      className="viewer aspect-square w-full cursor-ew-resize touch-none select-none md:aspect-auto md:h-full lg:aspect-square lg:h-auto"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        move(e.clientX)
      }}
      onPointerMove={(e) => e.buttons && move(e.clientX)}
    >
      <img
        src={urls.slice(study, slice, { ...display, colormap: 'gray' })}
        alt={t.workspace.viewer.before}
        className="absolute inset-0 h-full w-full object-contain"
        draggable={false}
      />
      {after && (
        <img
          src={after}
          alt={t.workspace.viewer.after}
          className="absolute inset-0 h-full w-full bg-viewer object-contain"
          style={{ clipPath: `inset(0 0 0 ${split * 100}%)` }}
          draggable={false}
        />
      )}
      <div
        className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white"
        style={{ left: `${split * 100}%` }}
      >
        <span
          className="absolute left-1/2 top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white"
          style={{ backgroundColor: categoryColor(category) }}
        />
      </div>
      <span className="viewer-tag absolute bottom-3 left-3">{t.workspace.original}</span>
      <span className="viewer-tag absolute bottom-3 right-3">
        {label(t.algorithms, step.algorithm)}
      </span>
    </div>
  )
}

/** A working miniature of the editor: choosing a family runs one of its algorithms. */
export function ProductWindow() {
  const t = useT()
  const [category, setCategory] = useState<Category>('edges')
  const result = useShowcase(category)
  const { study, step } = SHOWCASE[category]
  const style = categoryStyle(category)
  const quality = result?.quality

  return (
    <div className="theme-editor overflow-hidden rounded-xl bg-surface text-ink shadow-lg ring-1 ring-white/10">
      <div className="flex h-9 items-stretch border-b border-edge bg-strip text-[13px]">
        <span className="flex items-center border-r border-edge bg-surface px-4 font-medium">
          {label(t.workspace.sampleTitles, study)}
        </span>
      </div>
      <div className="flex">
        <div
          className="hidden flex-col gap-1 border-r border-edge p-1.5 md:flex"
          aria-hidden="true"
        >
          {[SunMedium, Hand, Ruler, ZoomIn].map((Icon, i) => (
            <span
              key={i}
              className={`flex h-9 w-9 items-center justify-center rounded-control ${i ? 'text-ink/60' : 'bg-brand text-white'}`}
            >
              <Icon size={16} />
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1 bg-viewer">
          <div className="mx-auto h-full max-w-[560px]">
            <Comparison category={category} after={result?.image} />
          </div>
        </div>
        <div className="hidden w-[260px] flex-shrink-0 flex-col border-l border-edge md:flex lg:w-[300px]">
          <div className="grid grid-cols-4 gap-1 border-b border-edge p-4">
            {CATEGORIES.map(({ id, icon: Icon, color, deep }) => (
              <button
                key={id}
                onClick={() => setCategory(id)}
                aria-pressed={id === category}
                aria-label={t.categories[id].name}
                title={t.categories[id].name}
                className="flex aspect-square items-center justify-center rounded-control transition-colors"
                style={
                  id === category
                    ? { backgroundColor: color, color: '#141416' }
                    : { backgroundColor: deep, color }
                }
              >
                <Icon size={22} />
              </button>
            ))}
          </div>
          <div className="flex-1 space-y-4 p-4">
            <div>
              <p className="text-lg font-semibold">{t.categories[category].name}</p>
              <p className="text-[13px] leading-snug text-ink/65">{t.categories[category].desc}</p>
            </div>
            {result && <Histogram {...result.histogram} color={categoryColor(category)} />}
            {quality && (
              <dl className="grid grid-cols-2 gap-2">
                {[
                  ['PSNR', `${quality.psnr?.toFixed(1) ?? '∞'} dB`],
                  ['SSIM', quality.ssim.toFixed(3)],
                ].map(([name, value]) => (
                  <div key={name} className="well px-3 py-2">
                    <dt className="text-xs text-ink/60">{name}</dt>
                    <dd className="font-mono text-lg font-semibold">{value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
          <ul className="border-t border-edge text-[13px]">
            {[
              [label(t.algorithms, step.algorithm), style?.deep, style?.color],
              [t.workspace.original, '#000', '#aaa'],
            ].map(([name, deep, color], i) => (
              <li
                key={name}
                className={`flex h-9 items-center border-b border-edge ${i ? '' : 'bg-brand-soft'}`}
              >
                <span className="flex h-full w-9 items-center justify-center border-r border-edge text-ink/70">
                  <Eye size={14} />
                </span>
                <span
                  className="mx-2.5 h-5 w-5 rounded-sm border"
                  style={{ backgroundColor: deep, borderColor: color }}
                />
                {name}
              </li>
            ))}
          </ul>
          <Link to={`/workspace?study=${study}&category=${category}`} className="btn-primary m-4">
            {t.home.openCategory}
            <ArrowRight size={15} />
          </Link>
        </div>
      </div>
    </div>
  )
}
