import {
  Box,
  BoxSelect,
  Columns3,
  Hand,
  Lasso,
  Layers,
  Ruler,
  Square,
  SunMedium,
  TriangleRight,
  WandSparkles,
  ZoomIn,
  type LucideIcon,
} from 'lucide-react'
import type { Tool } from '@/state/viewer'
import type { View } from '@/state/workspace'

/** Ways of looking at a series. */
export const VIEWS: [View, LucideIcon][] = [
  ['slice', Square],
  ['mpr', Columns3],
  ['projection', Layers],
  ['surface', Box],
]

/** Tools of the slice viewer, with their keyboard shortcut. */
export const TOOLS: [tool: Tool, icon: LucideIcon, key: string][] = [
  ['window', SunMedium, 'W'],
  ['marquee', BoxSelect, 'M'],
  ['lasso', Lasso, 'L'],
  ['grow', WandSparkles, 'G'],
  ['hand', Hand, 'H'],
  ['zoom', ZoomIn, 'Z'],
  ['ruler', Ruler, 'R'],
  ['angle', TriangleRight, 'A'],
]
