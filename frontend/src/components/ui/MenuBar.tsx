import { useEffect, useRef, useState } from 'react'
import { Check, ChevronRight } from 'lucide-react'

export interface MenuItem {
  label: string
  shortcut?: string
  onSelect?: () => void
  /** Shows a tick; the item then behaves as a switch or a choice. */
  checked?: boolean
  disabled?: boolean
  /** Dot in front of the label. */
  color?: string
  items?: MenuItem[]
}

/** Items of a menu; `null` draws a separator. */
export interface Menu {
  label: string
  items: (MenuItem | null)[]
}

function Items({ items, onDone }: { items: (MenuItem | null)[]; onDone: () => void }) {
  const [sub, setSub] = useState<number | null>(null)
  return (
    <ul role="menu" className="menu">
      {items.map((item, i) =>
        item === null ? (
          <li key={i} role="separator" className="my-1 border-t border-ink/10" />
        ) : (
          <li key={i} role="none" className="relative" onPointerEnter={() => setSub(i)}>
            <button
              role={item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
              aria-checked={item.checked}
              aria-haspopup={item.items ? 'menu' : undefined}
              disabled={item.disabled}
              className="menu-item"
              onClick={() => {
                if (item.items) return setSub(i)
                item.onSelect?.()
                onDone()
              }}
            >
              <span className="flex w-3.5 flex-shrink-0 justify-center">
                {item.checked && <Check size={12} strokeWidth={3} />}
                {item.color && (
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
                )}
              </span>
              <span className="flex-1">{item.label}</span>
              {item.shortcut && <kbd className="pl-6 font-sans opacity-60">{item.shortcut}</kbd>}
              {item.items && <ChevronRight size={12} className="opacity-60" />}
            </button>
            {item.items && sub === i && (
              <div className="absolute -top-1 left-full z-10">
                <Items items={item.items} onDone={onDone} />
              </div>
            )}
          </li>
        )
      )}
    </ul>
  )
}

/** Application menus: click to open, then move across the bar to change menu. */
export function MenuBar({ menus }: { menus: Menu[] }) {
  const [open, setOpen] = useState<number | null>(null)
  const bar = useRef<HTMLElement>(null)

  useEffect(() => {
    if (open === null) return
    const outside = (e: PointerEvent) => {
      if (!bar.current?.contains(e.target as Node)) setOpen(null)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null)
    }
    window.addEventListener('pointerdown', outside)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('pointerdown', outside)
      window.removeEventListener('keydown', key)
    }
  }, [open])

  return (
    <nav ref={bar} className="flex items-stretch" role="menubar">
      {menus.map((menu, i) => (
        <div
          key={menu.label}
          className="relative"
          onPointerEnter={() => open !== null && setOpen(i)}
        >
          <button
            role="menuitem"
            aria-haspopup="menu"
            aria-expanded={open === i}
            onClick={() => setOpen(open === i ? null : i)}
            className={`h-6 rounded-control px-2.5 text-[13px] max-sm:px-1.5 max-sm:text-xs ${
              open === i ? 'bg-ink/15 text-ink' : 'text-ink/85 hover:bg-ink/10'
            }`}
          >
            {menu.label}
          </button>
          {open === i && (
            <div className="absolute left-0 top-full z-40 pt-1">
              <Items items={menu.items} onDone={() => setOpen(null)} />
            </div>
          )}
        </div>
      ))}
    </nav>
  )
}
