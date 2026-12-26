import type { Colormap, Study } from '@/api/types'
import { Slider } from '@/components/ui/Slider'
import { label, useT } from '@/i18n'
import { CT_PRESETS } from '@/lib/windows'
import { useWorkspace } from '@/state/workspace'

const COLORMAPS: [Colormap, string][] = [
  ['gray', 'linear-gradient(to right,#000,#fff)'],
  ['bone', 'linear-gradient(to right,#000,#545474,#a9c8c8,#fff)'],
  ['hot', 'linear-gradient(to right,#000,#f00,#ff0,#fff)'],
  ['viridis', 'linear-gradient(to right,#440154,#3b518b,#21908d,#5cc863,#fde725)'],
  ['inferno', 'linear-gradient(to right,#000004,#55106d,#ba3655,#f98c0a,#fcffa4)'],
]

export function DisplayPanel({ study }: { study: Study }) {
  const t = useT()
  const { level, width, colormap, setWindow, setColormap } = useWorkspace()
  const [lo, hi] = study.value_range
  const span = Math.max(hi - lo, 1)
  const presets = study.modality === 'CT' ? CT_PRESETS : []

  return (
    <>
      {(
        [
          [
            t.workspace.level,
            level,
            lo - span / 2,
            hi + span / 2,
            (v: number) => setWindow(v, width),
          ],
          [t.workspace.width, width, 1, span * 2, (v: number) => setWindow(level, v)],
        ] as const
      ).map(([name, value, min, max, onChange]) => (
        <label key={name} className="mb-1.5 block">
          <span className="field-label">
            {name}
            <span className="value text-ink">{Math.round(value)}</span>
          </span>
          <Slider label={name} value={value} min={min} max={max} step={1} onChange={onChange} />
        </label>
      ))}

      {presets.length > 0 && (
        <div className="mb-3 mt-2 grid grid-cols-3 gap-1">
          {presets.map(([key, l, w]) => {
            const active = Math.abs(l - level) < 1 && Math.abs(w - width) < 1
            return (
              <button
                key={key}
                onClick={() => setWindow(l, w)}
                title={`L ${l} / W ${w}`}
                className={`chip justify-center ${active ? 'border-brand bg-brand text-white' : 'chip-idle'}`}
              >
                {label(t.workspace.presets, key)}
              </button>
            )
          })}
        </div>
      )}

      <p className="mb-1.5 text-xs text-ink/60">{t.workspace.colormap}</p>
      <div className="flex gap-1.5" role="radiogroup" aria-label={t.workspace.colormap}>
        {COLORMAPS.map(([id, gradient]) => (
          <button
            key={id}
            role="radio"
            aria-checked={colormap === id}
            title={label(t.workspace.colormaps, id)}
            onClick={() => setColormap(id)}
            className={`h-6 flex-1 rounded-md transition ${colormap === id ? 'ring-2 ring-brand ring-offset-2 ring-offset-surface' : 'opacity-80 hover:opacity-100'}`}
            style={{ background: gradient }}
          />
        ))}
      </div>
    </>
  )
}
