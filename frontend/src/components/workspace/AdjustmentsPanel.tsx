import { useState } from 'react'
import type { AlgorithmSpec, Category } from '@/api/types'
import { label, useT } from '@/i18n'
import { CATEGORIES, categoryStyle } from '@/lib/categories'
import { defaultParams } from '@/lib/params'
import { useViewer } from '@/state/viewer'
import { useWorkspace } from '@/state/workspace'

interface AdjustmentsPanelProps {
  algorithms: AlgorithmSpec[]
  /** Category opened first, e.g. from a link on the home page. */
  initialCategory?: Category | null
}

/** Algorithm families as coloured tiles, then the methods of the open one. */
export function AdjustmentsPanel({ algorithms, initialCategory }: AdjustmentsPanelProps) {
  const t = useT()
  const { layers, active, applyAlgorithm, removeLayer } = useWorkspace()
  const layer = layers.find((l) => l.id === active)
  const activeCategory = algorithms.find((a) => a.id === layer?.algorithm)?.category
  const [chosen, setChosen] = useState<Category>(activeCategory ?? initialCategory ?? 'filtering')
  // Selecting a layer opens its family.
  const [followed, setFollowed] = useState(activeCategory)
  if (followed !== activeCategory) {
    setFollowed(activeCategory)
    if (activeCategory) setChosen(activeCategory)
  }
  const current = categoryStyle(chosen)

  return (
    <>
      <div className="grid grid-cols-8 gap-1">
        {CATEGORIES.map(({ id, icon: Icon, color, deep }) => (
          <button
            key={id}
            onClick={() => setChosen(id)}
            aria-expanded={chosen === id}
            aria-label={t.categories[id].name}
            title={`${t.categories[id].name}: ${t.categories[id].desc}`}
            className="flex aspect-square items-center justify-center rounded-control transition-colors"
            style={
              chosen === id
                ? { backgroundColor: color, color: '#141416' }
                : { backgroundColor: deep, color }
            }
          >
            <Icon size={17} />
          </button>
        ))}
      </div>
      <h3 className="mb-1.5 mt-3 text-[13px] font-semibold" style={{ color: current?.color }}>
        {t.categories[chosen].name}
      </h3>
      <div className="flex flex-wrap gap-1">
        {algorithms
          .filter((a) => a.category === chosen)
          .map((a) => {
            const on = layer?.algorithm === a.id
            return (
              <button
                key={a.id}
                onClick={() =>
                  on && !useViewer.getState().selection
                    ? removeLayer(layer.id)
                    : applyAlgorithm({ algorithm: a.id, params: defaultParams(a) })
                }
                aria-pressed={on}
                className={`chip ${on ? 'font-semibold text-black' : 'chip-idle'}`}
                style={on ? { backgroundColor: current?.color, borderColor: current?.color } : {}}
              >
                {label(t.algorithms, a.id)}
              </button>
            )
          })}
      </div>
    </>
  )
}
