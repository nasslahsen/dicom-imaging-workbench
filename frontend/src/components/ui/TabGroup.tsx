import { useState, type ReactNode } from 'react'

export interface Tab {
  id: string
  label: string
  content: ReactNode
  /** Colour of the label, for panels tied to a tool family. */
  color?: string
}

interface TabGroupProps {
  tabs: Tab[]
  /** Controls on the right of the tab strip. */
  action?: ReactNode
  /** Buttons under the content, outside its scroll area. */
  footer?: ReactNode
  className?: string
}

/** A docked panel group: tabs on a darker strip, one panel visible at a time. */
export function TabGroup({ tabs, action, footer, className = '' }: TabGroupProps) {
  const [chosen, setChosen] = useState(tabs[0]?.id)
  const current = tabs.find((tab) => tab.id === chosen) ?? tabs[0]
  if (!current) return null
  return (
    <section className={`flex min-h-0 flex-col border-b border-edge bg-surface ${className}`}>
      <header className="flex h-8 flex-shrink-0 items-stretch bg-strip" role="tablist">
        {tabs.map((tab) => {
          const active = tab.id === current.id
          return (
            <button
              key={tab.id}
              role="tab"
              aria-selected={active}
              onClick={() => setChosen(tab.id)}
              className={`max-w-[180px] truncate border-r border-edge px-3 text-xs font-semibold ${
                active ? 'bg-surface text-ink' : 'text-ink/60 hover:text-ink'
              }`}
              style={active && tab.color ? { color: tab.color } : undefined}
            >
              {tab.label}
            </button>
          )
        })}
        <div className="ml-auto flex items-center gap-0.5 pr-1.5">{action}</div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">{current.content}</div>
      {footer && (
        <footer className="flex h-8 flex-shrink-0 items-center justify-end gap-0.5 border-t border-edge px-1.5">
          {footer}
        </footer>
      )}
    </section>
  )
}
