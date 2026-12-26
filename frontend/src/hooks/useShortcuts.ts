import { useEffect } from 'react'
import { TOOLS } from '@/lib/commands'
import { useViewer } from '@/state/viewer'
import { useWorkspace } from '@/state/workspace'

interface Actions {
  openFiles: () => void
  exportImage: () => void
}

const SLICES: Record<string, number> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
  PageDown: 10,
  PageUp: -10,
}

/** Keyboard shortcuts of the workspace, ignored while typing or when a dialog is open. */
export function useShortcuts({ openFiles, exportImage }: Actions) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (
        target.closest('input:not([type=range]), textarea, select') ||
        document.querySelector('[role=dialog]')
      ) {
        return
      }
      // Arrow keys move a slider that has the focus.
      if (e.key in SLICES && target.closest('input')) return
      const workspace = useWorkspace.getState()
      const viewer = useViewer.getState()
      const key = e.key.toLowerCase()
      let run: (() => void) | undefined
      if (e.ctrlKey || e.metaKey) {
        if (key === 'z') run = e.shiftKey ? workspace.redo : workspace.undo
        else if (key === 'o') run = openFiles
        else if (key === 'e') run = exportImage
        else if (key === 'i') run = e.shiftKey ? viewer.invertSelection : viewer.toggleInvert
        else if (key === 'd') run = () => viewer.select(null)
        else if (key === '0') run = viewer.reset
        else if (key === '=' || key === '+') run = () => viewer.zoomBy(1.25)
        else if (key === '-') run = () => viewer.zoomBy(1 / 1.25)
      } else if (key === 'escape') {
        if (viewer.picked !== null) run = () => viewer.pick(null)
        else if (viewer.selection) run = () => viewer.select(null)
      } else if (e.key in SLICES) {
        run = () => workspace.setSlice(workspace.slice + SLICES[e.key])
      } else if (key === 'delete' || key === 'backspace') {
        const { active } = workspace
        const { picked } = viewer
        if (picked !== null) run = () => viewer.removeMeasurement(picked)
        else if (active !== null) run = () => workspace.removeLayer(active)
      } else if (key === 'p') {
        if (workspace.view === 'slice' && workspace.study?.volumetric) {
          run = () => viewer.setPlaying(!viewer.playing)
        }
      } else if (!e.altKey) {
        const tool = TOOLS.find(([, , letter]) => letter.toLowerCase() === key)
        if (tool) run = () => viewer.setTool(tool[0])
      }
      if (run) {
        e.preventDefault()
        run()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [openFiles, exportImage])
}
