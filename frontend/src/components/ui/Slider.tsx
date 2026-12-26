import type { CSSProperties } from 'react'
import { BRAND } from '@/lib/theme'

interface SliderProps {
  value: number
  min: number
  max: number
  step?: number
  color?: string
  label?: string
  disabled?: boolean
  onChange: (value: number) => void
  className?: string
}

export function Slider({
  value,
  min,
  max,
  step = 1,
  color = BRAND,
  label,
  disabled,
  onChange,
  className = '',
}: SliderProps) {
  const fill = max === min ? 0 : ((value - min) / (max - min)) * 100
  return (
    <input
      type="range"
      aria-label={label}
      disabled={disabled}
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className={`range-input ${className}`}
      style={{ '--range-fill': `${fill}%`, '--range-color': color } as CSSProperties}
    />
  )
}
