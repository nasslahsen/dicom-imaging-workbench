import { create } from 'zustand'
import type { ChainStep, Colormap, Plane, ProjectionMethod, Selection, Study } from '@/api/types'
import { SLICE_AXIS, bodyShape, type Triple } from '@/lib/geometry'
import { defaultPreset } from '@/lib/transfer'
import { defaultWindow } from '@/lib/windows'
import { useViewer } from '@/state/viewer'

export type View = 'slice' | 'mpr' | 'projection' | 'surface'

/** One processing step, as a layer over the slice. */
export interface Layer extends ChainStep {
  id: number
  visible: boolean
  opacity: number
  selection: Selection | null
}

interface Projection {
  plane: Plane
  method: ProjectionMethod
  slabMm: number | null
}

/** Settings of the 3-D view. */
export interface Scene {
  mode: 'volume' | 'surface'
  /** Transfer function of the volume rendering, and its displacement in value. */
  preset: string
  shift: number
  density: number
  /** Part cut away from the patient's right, the front and the top, 0 to 1. */
  cut: [number, number, number]
  /** Iso-value of the surface. */
  level: number
}

/** Everything that belongs to one open series, kept while another tab is in front. */
interface Document {
  slice: number
  /** Cross-hair of the linked views, on patient axes (superior, posterior, left). */
  cursor: Triple
  level: number
  width: number
  colormap: Colormap
  view: View
  /** Bottom to top: the first layer is applied first. */
  layers: Layer[]
  /** Layer whose parameters are shown, and that a click on an algorithm replaces. */
  active: number | null
  projection: Projection
  scene: Scene
}

interface History {
  past: Layer[][]
  future: Layer[][]
}

interface WorkspaceState extends Document, History {
  study: Study | null
  /** Open series, in tab order. */
  tabs: Study[]

  open: (study: Study) => void
  close: (id: string) => void
  setSlice: (slice: number) => void
  setCursor: (cursor: Triple) => void
  setWindow: (level: number, width: number) => void
  setColormap: (colormap: Colormap) => void
  setView: (view: View) => void
  setProjection: (patch: Partial<Projection>) => void
  setScene: (patch: Partial<Scene>) => void
  resetScene: () => void

  /** Puts an algorithm in the active layer, or in a new layer on top that a selection masks. */
  applyAlgorithm: (step: ChainStep) => void
  setParams: (id: number, params: Record<string, number>) => void
  setOpacity: (id: number, opacity: number) => void
  setMask: (id: number, selection: Selection | null) => void
  /** Selects a layer; `null` makes the next algorithm start a new one. */
  selectLayer: (id: number | null) => void
  toggleLayer: (id: number) => void
  moveLayer: (id: number, by: 1 | -1) => void
  removeLayer: (id: number) => void
  clearLayers: () => void
  undo: () => void
  redo: () => void
}

const HISTORY = 50
/** Changes of the same slider closer together than this make one undo step. */
const COALESCE_MS = 800

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

let nextLayer = 1
let lastEdit = { id: 0, at: 0 }
const parked = new Map<string, Document & History>()

function snapshot(s: WorkspaceState): Document & History {
  const { slice, cursor, level, width, colormap, view, layers, active } = s
  const { projection, scene, past, future } = s
  return {
    slice,
    cursor,
    level,
    width,
    colormap,
    view,
    layers,
    active,
    projection,
    scene,
    past,
    future,
  }
}

/** What hides the subject of the scan is cut away: skin on MR, ribs in front of the heart. */
function defaultCut(study: Study): Scene['cut'] {
  if (study.body_part === 'HEART') return [0, 0.42, 0]
  if (study.modality === 'CT' || defaultPreset(study) === 'brain') return [0, 0, 0]
  return [0, 0, 0.35]
}

const defaultScene = (study: Study): Scene => ({
  mode: 'volume',
  preset: defaultPreset(study),
  shift: 0,
  density: 1,
  cut: defaultCut(study),
  level: study.surface_level,
})

function fresh(study: Study): Document & History {
  const cursor = bodyShape(study).map((n) => Math.floor(n / 2)) as Triple
  return {
    slice: study.volumetric ? cursor[SLICE_AXIS[study.plane]] : 0,
    cursor,
    level: study.window[0],
    width: study.window[1],
    colormap: 'gray',
    view: 'slice',
    layers: [],
    active: null,
    projection: { plane: 'coronal', method: 'mip', slabMm: null },
    scene: defaultScene(study),
    past: [],
    future: [],
  }
}

/** Follows the default window of the new view, unless the user has chosen another window. */
function followWindow(
  state: WorkspaceState,
  next: Partial<Pick<WorkspaceState, 'view' | 'projection'>>
): Partial<WorkspaceState> {
  const { study, view, projection, level, width } = state
  if (!study) return next
  const [l, w] = defaultWindow(study, view, projection.method)
  if (l !== level || w !== width) return next
  const target = { view, projection, ...next }
  const [newLevel, newWidth] = defaultWindow(study, target.view, target.projection.method)
  return { ...next, level: newLevel, width: newWidth }
}

export const useWorkspace = create<WorkspaceState>()((set, get) => {
  /** Applies a change of the layers that can be undone. */
  const edit = (layers: Layer[], active = get().active) => {
    lastEdit = { id: 0, at: 0 }
    set({ past: [...get().past, get().layers].slice(-HISTORY), future: [], layers, active })
  }

  /** Applies one step of a slider; a whole drag is undone at once. */
  const slide = (id: number, patch: Partial<Layer>) => {
    const { layers, past } = get()
    const now = Date.now()
    const same = lastEdit.id === id && now - lastEdit.at < COALESCE_MS
    lastEdit = { id, at: now }
    set({
      past: same ? past : [...past, layers].slice(-HISTORY),
      future: [],
      layers: layers.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    })
  }

  return {
    study: null,
    tabs: [],
    slice: 0,
    cursor: [0, 0, 0],
    level: 40,
    width: 400,
    colormap: 'gray',
    view: 'slice',
    layers: [],
    active: null,
    projection: { plane: 'coronal', method: 'mip', slabMm: null },
    scene: { mode: 'volume', preset: 'bone', shift: 0, density: 1, cut: [0, 0, 0], level: 0 },
    past: [],
    future: [],

    open: (study) => {
      const state = get()
      if (state.study) parked.set(state.study.id, snapshot(state))
      const known = state.tabs.some((s) => s.id === study.id)
      set({
        study,
        tabs: known ? state.tabs : [...state.tabs, study],
        ...(parked.get(study.id) ?? fresh(study)),
      })
    },
    close: (id) => {
      const { tabs, study, open } = get()
      const index = tabs.findIndex((s) => s.id === id)
      const rest = tabs.filter((s) => s.id !== id)
      if (study?.id === id) {
        const neighbour = rest[Math.min(index, rest.length - 1)]
        if (neighbour) open(neighbour)
        else set({ study: null, layers: [], active: null, past: [], future: [] })
      }
      parked.delete(id)
      set({ tabs: rest })
    },

    setSlice: (slice) => {
      const { study, cursor } = get()
      if (!study) return
      const s = clamp(Math.round(slice), 0, study.shape[0] - 1)
      const next = [...cursor] as Triple
      next[SLICE_AXIS[study.plane]] = s
      set({ slice: s, cursor: next })
    },
    setCursor: (cursor) => {
      const { study } = get()
      if (!study) return
      const shape = bodyShape(study)
      const c = cursor.map((v, i) => clamp(Math.round(v), 0, shape[i] - 1)) as Triple
      set({ cursor: c, slice: c[SLICE_AXIS[study.plane]] })
    },
    setWindow: (level, width) => set({ level, width: Math.max(1, width) }),
    setColormap: (colormap) => set({ colormap }),
    setView: (view) => {
      if (get().study?.volumetric || view === 'slice') set(followWindow(get(), { view }))
    },
    setScene: (patch) => set({ scene: { ...get().scene, ...patch } }),
    resetScene: () => {
      const { study, scene } = get()
      if (study) set({ scene: { ...defaultScene(study), mode: scene.mode } })
    },
    setProjection: (patch) =>
      set(followWindow(get(), { projection: { ...get().projection, ...patch } })),

    applyAlgorithm: (step) => {
      const { layers, active } = get()
      const { selection, select } = useViewer.getState()
      if (!selection && layers.some((l) => l.id === active)) {
        edit(layers.map((l) => (l.id === active ? { ...l, ...step, visible: true } : l)))
      } else {
        const layer = { ...step, id: nextLayer++, visible: true, opacity: 1, selection }
        edit([...layers, layer], layer.id)
        select(null)
      }
    },
    setParams: (id, params) => slide(id, { params }),
    setOpacity: (id, opacity) => slide(id, { opacity }),
    setMask: (id, selection) =>
      edit(get().layers.map((l) => (l.id === id ? { ...l, selection } : l))),
    selectLayer: (active) => set({ active }),
    toggleLayer: (id) =>
      edit(get().layers.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l))),
    moveLayer: (id, by) => {
      const layers = [...get().layers]
      const from = layers.findIndex((l) => l.id === id)
      const to = from + by
      if (from < 0 || to < 0 || to >= layers.length) return
      ;[layers[from], layers[to]] = [layers[to], layers[from]]
      edit(layers)
    },
    removeLayer: (id) => {
      const { layers, active } = get()
      edit(
        layers.filter((l) => l.id !== id),
        active === id ? null : active
      )
    },
    clearLayers: () => get().layers.length > 0 && edit([], null),
    undo: () => {
      const { past, future, layers, active } = get()
      const previous = past[past.length - 1]
      if (!previous) return
      lastEdit = { id: 0, at: 0 }
      set({
        past: past.slice(0, -1),
        future: [layers, ...future],
        layers: previous,
        active: previous.some((l) => l.id === active)
          ? active
          : (previous[previous.length - 1]?.id ?? null),
      })
    },
    redo: () => {
      const { past, future, layers, active } = get()
      const [next, ...rest] = future
      if (!next) return
      lastEdit = { id: 0, at: 0 }
      set({
        past: [...past, layers],
        future: rest,
        layers: next,
        active: next.some((l) => l.id === active) ? active : (next[next.length - 1]?.id ?? null),
      })
    },
  }
})
