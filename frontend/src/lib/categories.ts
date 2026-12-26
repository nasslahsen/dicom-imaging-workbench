import {
  Activity,
  Box,
  Layers,
  Minimize2,
  ScanLine,
  Shapes,
  SlidersHorizontal,
  Waves,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import type { Category } from '@/api/types'

interface CategoryStyle {
  id: Category
  /** Bright accent on the dark editor: icons, sliders, active chips with dark text. */
  color: string
  /** Dark tint of the accent, behind its icon. */
  deep: string
  /** Full-colour surface, light to dark, for white text at its darker end. */
  gradient: string
  icon: LucideIcon
}

const gradient = (from: string, to: string) => `linear-gradient(155deg, ${from} 0%, ${to} 88%)`

/** Category order: a typical processing pipeline. */
export const CATEGORIES: CategoryStyle[] = [
  {
    id: 'noise',
    color: '#FF6F6B',
    deep: '#4A1520',
    gradient: gradient('#FF7A5C', '#C4123F'),
    icon: Zap,
  },
  {
    id: 'filtering',
    color: '#45D477',
    deep: '#0C3B24',
    gradient: gradient('#3ED06B', '#067A4B'),
    icon: SlidersHorizontal,
  },
  {
    id: 'frequency',
    color: '#FF9A3D',
    deep: '#4A2306',
    gradient: gradient('#FFA52B', '#D3400A'),
    icon: Waves,
  },
  {
    id: 'contrast',
    color: '#FF6BB5',
    deep: '#4A1036',
    gradient: gradient('#FF5AA8', '#B3107A'),
    icon: Activity,
  },
  {
    id: 'threshold',
    color: '#45B5FF',
    deep: '#062F4F',
    gradient: gradient('#35B7FF', '#1450D8'),
    icon: Layers,
  },
  {
    id: 'edges',
    color: '#FFCB3D',
    deep: '#443103',
    gradient: gradient('#FFC72B', '#CC5F00'),
    icon: ScanLine,
  },
  {
    id: 'morphology',
    color: '#2FD9C6',
    deep: '#063C3C',
    gradient: gradient('#25D6C2', '#04708A'),
    icon: Shapes,
  },
  {
    id: 'compression',
    color: '#C58BFF',
    deep: '#33145C',
    gradient: gradient('#C27BFF', '#6A1FD0'),
    icon: Minimize2,
  },
]

export const VOLUME = { color: '#9D95FF', deep: '#25206B', icon: Box }
export const VOLUME_COLOR = VOLUME.color

export const categoryStyle = (category: Category | undefined) =>
  CATEGORIES.find((c) => c.id === category)

export const categoryColor = (category: Category | undefined): string =>
  categoryStyle(category)?.color ?? '#A0A0A8'
