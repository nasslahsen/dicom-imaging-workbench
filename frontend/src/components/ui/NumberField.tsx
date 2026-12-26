import { useEffect, useState } from 'react'

interface NumberFieldProps {
  label: string
  value: number
  onChange: (value: number) => void
}

/** Compact numeric field, applied on Enter or when it loses the focus. */
export function NumberField({ label, value, onChange }: NumberFieldProps) {
  const shown = String(Math.round(value))
  const [text, setText] = useState(shown)
  useEffect(() => setText(shown), [shown])
  const apply = () => {
    const next = Number(text)
    if (text.trim() && Number.isFinite(next)) onChange(next)
    else setText(shown)
  }
  return (
    <label className="flex items-center gap-1.5 text-xs text-ink/70">
      {label}
      <input
        value={text}
        inputMode="numeric"
        onChange={(e) => setText(e.target.value)}
        onBlur={apply}
        onKeyDown={(e) => {
          if (e.key === 'Enter') apply()
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault()
            onChange(Math.round(value) + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1))
          }
        }}
        className="h-6 w-14 rounded-control border border-ink/15 bg-paper px-1.5 font-mono text-xs tabular-nums text-ink outline-none focus:border-brand"
      />
    </label>
  )
}
