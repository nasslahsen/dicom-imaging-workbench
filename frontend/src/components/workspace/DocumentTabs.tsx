import { X } from 'lucide-react'
import type { Study } from '@/api/types'
import { label, modalityName, useStudyTitle, useT } from '@/i18n'
import { VIEWS } from '@/lib/commands'
import { useViewer } from '@/state/viewer'
import { useWorkspace } from '@/state/workspace'

interface DocumentTabsProps {
  onOpen: (study: Study) => void
  onClose: (study: Study) => void
}

/** One tab per open series, and the ways of looking at the one in front. */
export function DocumentTabs({ onOpen, onClose }: DocumentTabsProps) {
  const t = useT()
  const title = useStudyTitle()
  const { tabs, study, view, setView } = useWorkspace()
  const scale = useViewer((s) => s.scale)
  return (
    <div className="flex h-8 flex-shrink-0 items-stretch border-b border-edge bg-strip">
      <div className="flex min-w-0 flex-1 items-stretch overflow-hidden" role="tablist">
        {tabs.map((s) => {
          const active = s.id === study?.id
          return (
            <div
              key={s.id}
              className={`group flex min-w-0 items-center gap-1 border-r border-edge pl-1.5 pr-3 ${
                active ? 'flex-shrink-0 bg-surface text-ink' : 'text-ink/60 hover:text-ink'
              }`}
            >
              <button
                onClick={() => onClose(s)}
                aria-label={`${t.common.close}: ${title(s)}`}
                className="flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-sm opacity-60 hover:bg-ink/15 hover:opacity-100"
              >
                <X size={11} />
              </button>
              <button
                role="tab"
                aria-selected={active}
                onClick={() => onOpen(s)}
                className="truncate text-xs font-medium"
              >
                {title(s)}
                {active && view === 'slice' && ` @ ${Math.round(scale * 100)}%`} (
                {modalityName(s.modality)})
              </button>
            </div>
          )
        })}
      </div>
      <div className="flex flex-shrink-0 items-center gap-0.5 px-1.5">
        {(study?.volumetric === false ? [] : VIEWS).map(([v, Icon]) => (
          <button
            key={v}
            onClick={() => setView(v)}
            aria-pressed={view === v}
            className={`flex h-6 items-center gap-1.5 whitespace-nowrap rounded-control px-2 text-xs font-medium ${
              view === v ? 'bg-brand text-white' : 'text-ink/70 hover:bg-ink/10 hover:text-ink'
            }`}
          >
            <Icon size={13} className="max-sm:hidden" />
            {label(t.workspace.views, v)}
          </button>
        ))}
      </div>
    </div>
  )
}
