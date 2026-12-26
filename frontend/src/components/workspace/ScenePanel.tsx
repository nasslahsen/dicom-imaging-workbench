import type { Study } from '@/api/types'
import { Slider } from '@/components/ui/Slider'
import { label, useT } from '@/i18n'
import { VOLUME_COLOR } from '@/lib/categories'
import { renderPresets } from '@/lib/transfer'
import { useWorkspace, type Scene } from '@/state/workspace'

/** Settings of the 3-D view. */
export function ScenePanel({ study }: { study: Study }) {
  const t = useT()
  const s = t.workspace.scene
  const { scene, setScene, resetScene } = useWorkspace()
  const [lo, hi] = study.value_range

  const row = (
    name: string,
    value: number,
    range: [min: number, max: number, step: number],
    shown: string,
    onChange: (v: number) => void
  ) => (
    <label key={name} className="mb-1.5 block">
      <span className="field-label">
        {name}
        <span className="value text-ink">{shown}</span>
      </span>
      <Slider
        label={name}
        value={value}
        min={range[0]}
        max={range[1]}
        step={range[2]}
        color={VOLUME_COLOR}
        onChange={onChange}
      />
    </label>
  )

  if (scene.mode === 'surface') {
    return (
      <>
        {row(
          s.level,
          scene.level,
          [Math.ceil(lo + 1), Math.floor(hi - 1), 1],
          `${Math.round(scene.level)}${study.modality === 'CT' ? ' HU' : ''}`,
          (level) => setScene({ level })
        )}
        {study.modality === 'CT' && <p className="hint">{s.boneHint}</p>}
      </>
    )
  }
  const cut = (axis: 0 | 1 | 2) => (v: number) => {
    const next = [...scene.cut] as Scene['cut']
    next[axis] = v
    setScene({ cut: next })
  }
  return (
    <>
      <div className="mb-3 grid grid-cols-2 gap-1.5" role="radiogroup" aria-label={s.preset}>
        {renderPresets(study).map(({ id, swatch }) => (
          <button
            key={id}
            role="radio"
            aria-checked={scene.preset === id}
            onClick={() => setScene({ preset: id, shift: 0 })}
            className={`flex items-center gap-2 rounded-control border p-1 pr-2 text-left text-xs font-medium ${
              scene.preset === id
                ? 'border-ink/60 bg-ink/10 text-ink'
                : 'border-ink/[0.12] text-ink/75 hover:border-ink/40 hover:text-ink'
            }`}
          >
            <span className="h-6 w-6 flex-shrink-0 rounded-sm" style={{ background: swatch }} />
            {label(s.presets, id)}
          </button>
        ))}
      </div>
      {row(
        s.shift,
        scene.shift,
        [-0.15, 0.15, 0.005],
        study.modality === 'CT'
          ? `${scene.shift < 0 ? '−' : '+'}${Math.abs(Math.round(scene.shift * 2500))} HU`
          : `${scene.shift < 0 ? '−' : '+'}${Math.abs(Math.round(scene.shift * 100))} %`,
        (shift) => setScene({ shift })
      )}
      {row(s.density, scene.density, [0.1, 3, 0.05], `${Math.round(scene.density * 100)} %`, (d) =>
        setScene({ density: d })
      )}
      <p className="mb-1.5 mt-3 text-xs font-semibold text-ink">{s.cut}</p>
      {([0, 1, 2] as const).map((axis) =>
        row(
          s.cuts[axis],
          scene.cut[axis],
          [0, 0.95, 0.01],
          `${Math.round(scene.cut[axis] * 100)} %`,
          cut(axis)
        )
      )}
      <button className="btn-field mt-1" onClick={resetScene}>
        {t.workspace.reset}
      </button>
    </>
  )
}
