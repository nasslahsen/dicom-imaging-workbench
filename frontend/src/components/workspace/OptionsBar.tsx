import {
  Circle,
  Contrast,
  FlipHorizontal2,
  FlipVertical2,
  Maximize,
  RotateCw,
  Square,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from 'lucide-react'
import type { Study } from '@/api/types'
import { NumberField } from '@/components/ui/NumberField'
import { useT } from '@/i18n'
import { TOOLS } from '@/lib/commands'
import { useViewer } from '@/state/viewer'
import { useWorkspace } from '@/state/workspace'

const bound = (v: number, max: number) => Math.min(max, Math.max(0, v))

const Divider = () => <span className="h-5 w-px flex-shrink-0 bg-ink/15" />

/** Settings of the active tool, then the actions on the image. */
export function OptionsBar({ study }: { study: Study }) {
  const t = useT()
  const { level, width, setWindow, view } = useWorkspace()
  const viewer = useViewer()
  const slice = view === 'slice'
  const tool = slice ? viewer.tool : 'window'
  const Icon = TOOLS.find(([id]) => id === tool)?.[1]
  const names = t.workspace.viewer
  const s = t.workspace.selection
  const [lo, hi] = study.value_range

  const action = (Glyph: LucideIcon, title: string, onClick: () => void, active?: boolean) => (
    <button
      key={title}
      title={title}
      aria-label={title}
      aria-pressed={active}
      onClick={onClick}
      className={`icon-button h-7 w-7 ${active ? 'bg-ink/15 text-ink' : ''}`}
    >
      <Glyph size={15} />
    </button>
  )

  return (
    <div className="flex h-10 flex-shrink-0 items-center gap-3 overflow-x-auto border-b border-edge bg-surface px-3">
      {Icon && <Icon size={17} strokeWidth={1.8} className="flex-shrink-0 text-ink" />}
      <span className="whitespace-nowrap text-xs font-semibold">{t.workspace.toolNames[tool]}</span>
      <Divider />
      {tool === 'window' && (
        <>
          <NumberField
            label={t.workspace.level}
            value={level}
            onChange={(v) => setWindow(v, width)}
          />
          <NumberField
            label={t.workspace.width}
            value={width}
            onChange={(v) => setWindow(level, v)}
          />
          <button className="btn-field" onClick={() => setWindow((lo + hi) / 2, hi - lo)}>
            {t.workspace.auto}
          </button>
          <button className="btn-field" onClick={() => setWindow(...study.window)}>
            {t.workspace.reset}
          </button>
        </>
      )}
      {(tool === 'zoom' || tool === 'hand') && (
        <>
          {action(ZoomOut, names.zoomOut, () => viewer.zoomBy(1 / 1.25))}
          {action(ZoomIn, names.zoomIn, () => viewer.zoomBy(1.25))}
          <button className="btn-field" onClick={() => viewer.zoomBy(1 / viewer.scale)}>
            100 %
          </button>
          <button className="btn-field" onClick={viewer.reset}>
            {names.fit}
          </button>
        </>
      )}
      {(tool === 'ruler' || tool === 'angle') && (
        <>
          <span className="whitespace-nowrap text-xs text-ink/60">
            {tool === 'ruler' ? names.measureHint : names.angleHint}
          </span>
          <button
            className="btn-field disabled:opacity-40"
            disabled={viewer.picked === null}
            onClick={() => viewer.picked !== null && viewer.removeMeasurement(viewer.picked)}
          >
            {t.common.delete}
          </button>
          <button
            className="btn-field disabled:opacity-40"
            disabled={!viewer.measurements.some((m) => m.study === study.id)}
            onClick={() => viewer.clearMeasurements(study.id)}
          >
            {names.clearMeasurements}
          </button>
        </>
      )}
      {(tool === 'marquee' || tool === 'lasso' || tool === 'grow') && (
        <>
          {tool === 'marquee' && (
            <div className="flex gap-0.5">
              {action(
                Square,
                s.rectangle,
                () => viewer.setMarquee('rectangle'),
                viewer.marquee === 'rectangle'
              )}
              {action(
                Circle,
                s.ellipse,
                () => viewer.setMarquee('ellipse'),
                viewer.marquee === 'ellipse'
              )}
            </div>
          )}
          {tool === 'grow' && (
            <NumberField
              label={s.tolerance}
              value={viewer.tolerance * 100}
              onChange={(v) => viewer.setSelectionOptions({ tolerance: bound(v, 100) / 100 })}
            />
          )}
          <NumberField
            label={s.feather}
            value={viewer.feather}
            onChange={(v) => viewer.setSelectionOptions({ feather: bound(v, 50) })}
          />
          {viewer.selection ? (
            <>
              <button className="btn-field" onClick={viewer.invertSelection}>
                {s.inverse}
              </button>
              <button className="btn-field" onClick={() => viewer.select(null)}>
                {s.deselect}
              </button>
            </>
          ) : (
            <span className="whitespace-nowrap text-xs text-ink/60">{s.hints[tool]}</span>
          )}
        </>
      )}
      {slice && (
        <div className="ml-auto flex items-center gap-0.5">
          {action(RotateCw, names.rotate, viewer.rotate)}
          {action(FlipHorizontal2, names.flipH, () => viewer.flip('flipH'), viewer.flipH)}
          {action(FlipVertical2, names.flipV, () => viewer.flip('flipV'), viewer.flipV)}
          {action(Contrast, names.invert, viewer.toggleInvert, viewer.invert)}
          {action(Maximize, names.resetView, viewer.reset)}
        </div>
      )}
    </div>
  )
}
