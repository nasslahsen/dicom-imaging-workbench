import type { AlgorithmSpec } from '@/api/types'
import { Slider } from '@/components/ui/Slider'
import { label, useT } from '@/i18n'
import { categoryStyle } from '@/lib/categories'
import { formatParam } from '@/lib/params'
import { useViewer } from '@/state/viewer'
import { useWorkspace } from '@/state/workspace'

/** Parameters of the selected layer. */
export function PropertiesPanel({ algorithms }: { algorithms: AlgorithmSpec[] }) {
  const t = useT()
  const { layers, active, setParams, setMask, selectLayer } = useWorkspace()
  const { selection, select } = useViewer()
  const s = t.workspace.selection
  const layer = layers.find((l) => l.id === active)
  const spec = algorithms.find((a) => a.id === layer?.algorithm)
  if (!layer || !spec) return <p className="hint">{t.workspace.noLayer}</p>
  const style = categoryStyle(spec.category)
  const Icon = style?.icon
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        {Icon && <Icon size={16} style={{ color: style.color }} />}
        <span className="text-[13px] font-semibold">{label(t.algorithms, spec.id)}</span>
        <span
          className="ml-auto text-xs text-ink/60"
          title={spec.library ? t.workspace.libraryHint : t.workspace.handwrittenHint}
        >
          {spec.library ? t.workspace.library : t.workspace.handwritten}
        </span>
      </div>
      {spec.params.map((p) => {
        const name = label(t.params, `${spec.id}.${p.key}`, label(t.params, p.key))
        const value = layer.params[p.key] ?? p.default
        return (
          <label key={p.key} className="block">
            <span className="field-label">
              {name}
              <span className="value whitespace-nowrap" style={{ color: style?.color }}>
                {formatParam(value, p)}
              </span>
            </span>
            <Slider
              label={name}
              value={value}
              min={p.min}
              max={p.max}
              step={p.step}
              color={style?.color}
              onChange={(v) => setParams(layer.id, { ...layer.params, [p.key]: v })}
            />
          </label>
        )
      })}
      {(layer.selection || selection) && (
        <div className="flex items-center gap-1.5 border-t border-edge pt-3">
          <span className="mr-auto text-xs text-ink/70">{s.mask}</span>
          {selection && (
            <button
              className="btn-field"
              onClick={() => {
                setMask(layer.id, selection)
                select(null)
              }}
            >
              {s.maskFromSelection}
            </button>
          )}
          {layer.selection && (
            <>
              <button className="btn-field" onClick={() => select(layer.selection)}>
                {s.loadMask}
              </button>
              <button className="btn-field" onClick={() => setMask(layer.id, null)}>
                {s.removeMask}
              </button>
            </>
          )}
        </div>
      )}
      <button className="btn-field w-full" onClick={() => selectLayer(null)}>
        {t.workspace.addStep}
      </button>
    </div>
  )
}
