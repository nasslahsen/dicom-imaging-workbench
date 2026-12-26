import { useT } from '@/i18n'
import { TOOLS } from '@/lib/commands'
import { useViewer } from '@/state/viewer'

/** What dragging on the slice does. */
export function ToolStrip() {
  const t = useT()
  const { tool, setTool } = useViewer()
  return (
    <div
      role="toolbar"
      aria-label={t.workspace.toolbar}
      className="flex flex-shrink-0 gap-0.5 border-edge bg-surface p-1 lg:w-10 lg:flex-col lg:border-r"
    >
      {TOOLS.map(([id, Icon, key]) => (
        <button
          key={id}
          aria-label={t.workspace.toolNames[id]}
          aria-pressed={tool === id}
          title={`${t.workspace.toolNames[id]} (${key})`}
          onClick={() => setTool(id)}
          className={`icon-button h-8 w-8 ${tool === id ? 'icon-button-active' : ''}`}
        >
          <Icon size={17} strokeWidth={1.8} />
        </button>
      ))}
    </div>
  )
}
