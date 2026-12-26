import { Link, useNavigate } from 'react-router-dom'
import type { AlgorithmSpec } from '@/api/types'
import { LanguageToggle } from '@/components/LanguageToggle'
import { Logo } from '@/components/Logo'
import { MenuBar, type Menu } from '@/components/ui/MenuBar'
import { label, useT } from '@/i18n'
import { CATEGORIES } from '@/lib/categories'
import { TOOLS, VIEWS } from '@/lib/commands'
import { defaultParams } from '@/lib/params'
import { useViewer } from '@/state/viewer'
import { useWorkspace } from '@/state/workspace'

const MAC = /Mac|iPhone|iPad/.test(navigator.platform)
const ctrl = (key: string) => (MAC ? `⌘${key}` : `Ctrl+${key}`)

interface AppBarProps {
  algorithms: AlgorithmSpec[]
  library: boolean
  onToggleLibrary: () => void
  openFiles: () => void
  openFolder: () => void
  exportImage: () => void
  onShowTags: () => void
  onShowHelp: () => void
  onClose: () => void
}

/** Application bar: every command of the workspace, by menu. */
export function AppBar(props: AppBarProps) {
  const t = useT()
  const m = t.workspace.menu
  const names = t.workspace.viewer
  const navigate = useNavigate()
  const w = useWorkspace()
  const v = useViewer()
  const slice = w.view === 'slice'
  const image = !w.study || !slice

  const menus: Menu[] = [
    {
      label: m.file,
      items: [
        { label: m.openFiles, shortcut: ctrl('O'), onSelect: props.openFiles },
        { label: m.openFolder, onSelect: props.openFolder },
        null,
        {
          label: m.export,
          shortcut: ctrl('E'),
          onSelect: props.exportImage,
          disabled: !w.study || !['slice', 'surface'].includes(w.view),
        },
        { label: names.tags, onSelect: props.onShowTags, disabled: !w.study },
        null,
        { label: m.closeTab, onSelect: props.onClose, disabled: !w.study },
        { label: t.nav.home, onSelect: () => navigate('/') },
      ],
    },
    {
      label: m.edit,
      items: [
        {
          label: t.workspace.undo,
          shortcut: ctrl('Z'),
          onSelect: w.undo,
          disabled: !w.past.length,
        },
        {
          label: t.workspace.redo,
          shortcut: MAC ? '⇧⌘Z' : 'Ctrl+Shift+Z',
          onSelect: w.redo,
          disabled: !w.future.length,
        },
        null,
        {
          label: t.workspace.clearChain,
          onSelect: w.clearLayers,
          disabled: !w.layers.length,
        },
      ],
    },
    {
      label: m.image,
      items: [
        { label: names.rotate, onSelect: v.rotate, disabled: image },
        {
          label: names.flipH,
          onSelect: () => v.flip('flipH'),
          checked: v.flipH,
          disabled: image,
        },
        {
          label: names.flipV,
          onSelect: () => v.flip('flipV'),
          checked: v.flipV,
          disabled: image,
        },
        {
          label: names.invert,
          shortcut: ctrl('I'),
          onSelect: v.toggleInvert,
          checked: v.invert,
          disabled: image,
        },
        null,
        {
          label: t.workspace.colormap,
          items: (['gray', 'bone', 'hot', 'viridis', 'inferno'] as const).map((id) => ({
            label: label(t.workspace.colormaps, id),
            checked: w.colormap === id,
            onSelect: () => w.setColormap(id),
          })),
        },
      ],
    },
    {
      label: m.select,
      items: [
        ...TOOLS.filter(([id]) => ['marquee', 'lasso', 'grow'].includes(id)).map(
          ([id, , shortcut]) => ({
            label: t.workspace.toolNames[id],
            shortcut,
            checked: v.tool === id,
            onSelect: () => v.setTool(id),
            disabled: image,
          })
        ),
        null,
        {
          label: t.workspace.selection.deselect,
          shortcut: ctrl('D'),
          onSelect: () => v.select(null),
          disabled: image || !v.selection,
        },
        {
          label: t.workspace.selection.inverse,
          shortcut: MAC ? '⇧⌘I' : 'Ctrl+Shift+I',
          onSelect: v.invertSelection,
          disabled: image || !v.selection,
        },
      ],
    },
    {
      label: m.filter,
      items: CATEGORIES.map(({ id, color }) => ({
        label: t.categories[id].name,
        color,
        disabled: image,
        items: props.algorithms
          .filter((a) => a.category === id)
          .map((a) => ({
            label: label(t.algorithms, a.id),
            onSelect: () => w.applyAlgorithm({ algorithm: a.id, params: defaultParams(a) }),
          })),
      })),
    },
    {
      label: m.view,
      items: [
        ...VIEWS.map(([id]) => ({
          label: label(t.workspace.views, id),
          checked: w.view === id,
          onSelect: () => w.setView(id),
          disabled: id !== 'slice' && w.study?.volumetric === false,
        })),
        null,
        {
          label: names.zoomIn,
          shortcut: ctrl('+'),
          onSelect: () => v.zoomBy(1.25),
          disabled: image,
        },
        {
          label: names.zoomOut,
          shortcut: ctrl('−'),
          onSelect: () => v.zoomBy(1 / 1.25),
          disabled: image,
        },
        { label: names.fit, shortcut: ctrl('0'), onSelect: v.reset, disabled: image },
        null,
        { label: m.rulers, checked: v.rulers, onSelect: v.toggleRulers },
        {
          label: names.play,
          shortcut: 'P',
          checked: v.playing,
          onSelect: () => v.setPlaying(!v.playing),
          disabled: image || !w.study?.volumetric,
        },
        { label: t.workspace.studies, checked: props.library, onSelect: props.onToggleLibrary },
      ],
    },
    { label: m.help, items: [{ label: t.workspace.guide.title, onSelect: props.onShowHelp }] },
  ]

  return (
    <header className="z-30 flex h-9 flex-shrink-0 items-center gap-3 border-b border-edge bg-surface px-3 max-sm:gap-1 max-sm:px-2">
      <Link to="/" aria-label={t.nav.home} title={t.nav.home}>
        <Logo iconSize="h-5" textSize="text-sm" className="max-sm:[&>span]:hidden" />
      </Link>
      <MenuBar menus={menus} />
      <span className="flex-1" />
      <span className="max-sm:hidden">
        <LanguageToggle />
      </span>
    </header>
  )
}
