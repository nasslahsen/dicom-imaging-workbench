import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Image,
  Plus,
  Redo2,
  Trash2,
  Undo2,
} from 'lucide-react'
import { urls } from '@/api/client'
import type { AlgorithmSpec, Study } from '@/api/types'
import { Slider } from '@/components/ui/Slider'
import { TabGroup } from '@/components/ui/TabGroup'
import { MaskIcon } from '@/components/workspace/MaskIcon'
import { label, useT } from '@/i18n'
import { categoryStyle } from '@/lib/categories'
import { useViewer } from '@/state/viewer'
import { useWorkspace } from '@/state/workspace'

/** The processing chain as a layer stack: last step on top, the untouched slice at the bottom. */
export function LayersPanel({ study, algorithms }: { study: Study; algorithms: AlgorithmSpec[] }) {
  const t = useT()
  const s = useWorkspace()
  const { layers, active } = s
  const index = layers.findIndex((l) => l.id === active)
  const w = t.workspace
  const select = useViewer((v) => v.select)
  const layer = layers[index]
  const row = 'flex h-9 items-center border-b border-edge text-[13px]'
  const eye = 'flex h-full w-8 flex-shrink-0 items-center justify-center border-r border-edge'

  const tool = (Icon: typeof Plus, title: string, onClick: () => void, disabled = false) => (
    <button
      key={title}
      className="icon-button h-6 w-7"
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon size={14} />
    </button>
  )

  return (
    <TabGroup
      className="flex-shrink-0 lg:h-[250px]"
      tabs={[
        {
          id: 'layers',
          label: w.chain,
          content: (
            <div className="-mx-3 -mt-3">
              <div
                className={`sticky -top-3 z-10 flex h-9 items-center gap-3 border-b border-edge bg-surface px-3 text-xs ${layer ? '' : 'opacity-40'}`}
              >
                <span className="text-ink/70">{w.opacity}</span>
                <Slider
                  label={w.opacity}
                  value={Math.round((layer?.opacity ?? 1) * 100)}
                  min={0}
                  max={100}
                  disabled={!layer}
                  onChange={(v) => layer && s.setOpacity(layer.id, v / 100)}
                />
                <span className="w-10 whitespace-nowrap text-right font-mono">
                  {Math.round((layer?.opacity ?? 1) * 100)} %
                </span>
              </div>
              <ol className="flex flex-col-reverse">
                <li className={`${row} ${active === null ? 'bg-ink/10' : ''}`}>
                  <span className={`${eye} text-ink/70`}>
                    <Eye size={14} />
                  </span>
                  <button
                    onClick={() => s.selectLayer(null)}
                    className="flex h-full min-w-0 flex-1 items-center gap-2.5 px-2 text-left"
                  >
                    <span className="h-6 w-6 flex-shrink-0 overflow-hidden bg-black">
                      <img
                        src={urls.slice(study.id, s.slice, {
                          level: s.level,
                          width: s.width,
                          colormap: s.colormap,
                        })}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    </span>
                    <span className="truncate">{w.original}</span>
                    <Image size={13} className="ml-auto text-ink/50" />
                  </button>
                </li>
                {layers.map((l, i) => {
                  const style = categoryStyle(
                    algorithms.find((a) => a.id === l.algorithm)?.category
                  )
                  const Icon = style?.icon
                  return (
                    <li
                      key={l.id}
                      className={`${row} ${l.id === active ? 'bg-brand-soft' : ''} ${l.visible ? '' : 'text-ink/45'}`}
                    >
                      <button
                        className={`${eye} hover:text-ink`}
                        onClick={() => s.toggleLayer(l.id)}
                        aria-pressed={l.visible}
                        aria-label={l.visible ? w.hideStep : w.showStep}
                        title={l.visible ? w.hideStep : w.showStep}
                      >
                        {l.visible ? <Eye size={14} /> : <EyeOff size={14} />}
                      </button>
                      <button
                        onClick={() => s.selectLayer(l.id)}
                        aria-current={l.id === active || undefined}
                        className="flex h-full min-w-0 flex-1 items-center gap-2.5 px-2 text-left"
                      >
                        <span
                          className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-sm"
                          style={{ backgroundColor: style?.deep, color: style?.color }}
                        >
                          {Icon && <Icon size={13} />}
                        </span>
                        <span className="truncate font-medium">
                          {i + 1}. {label(t.algorithms, l.algorithm)}
                        </span>
                      </button>
                      {l.opacity < 1 && (
                        <span className="px-1.5 font-mono text-[11px] text-ink/60">
                          {Math.round(l.opacity * 100)} %
                        </span>
                      )}
                      {l.selection && (
                        <button
                          className="mr-2 flex-shrink-0"
                          title={w.selection.loadMask}
                          aria-label={w.selection.loadMask}
                          onClick={() => select(l.selection)}
                        >
                          <MaskIcon mask={l.selection} />
                        </button>
                      )}
                    </li>
                  )
                })}
              </ol>
            </div>
          ),
        },
      ]}
      footer={
        <>
          {tool(Undo2, w.undo, s.undo, s.past.length === 0)}
          {tool(Redo2, w.redo, s.redo, s.future.length === 0)}
          <span className="flex-1" />
          {tool(
            ChevronUp,
            w.moveUp,
            () => active && s.moveLayer(active, 1),
            index < 0 || index === layers.length - 1
          )}
          {tool(ChevronDown, w.moveDown, () => active && s.moveLayer(active, -1), index < 1)}
          {tool(Plus, w.newStep, () => s.selectLayer(null), active === null)}
          {tool(Trash2, w.removeStep, () => active && s.removeLayer(active), index < 0)}
        </>
      }
    />
  )
}
