import { create } from 'zustand'
import type { Region, Selection } from '@/api/types'

export type Tool = 'window' | 'hand' | 'zoom' | 'ruler' | 'angle' | 'marquee' | 'lasso' | 'grow'

export interface Transform {
  zoom: number
  pan: [number, number]
  rotation: number
  flipH: boolean
  flipV: boolean
  invert: boolean
}

/** A length or an angle drawn on one image; points are in image pixels. */
export interface Measurement {
  id: number
  study: string
  slice: number
  kind: 'ruler' | 'angle'
  points: [number, number][]
}

let nextMeasurement = 1

export const IDENTITY: Transform = {
  zoom: 1,
  pan: [0, 0],
  rotation: 0,
  flipH: false,
  flipV: false,
  invert: false,
}

const [MIN_ZOOM, MAX_ZOOM] = [0.25, 12]

type SelectionOptions = Pick<Selection, 'tolerance' | 'feather'>

interface ViewerState extends Transform, SelectionOptions {
  tool: Tool
  rulers: boolean
  measurements: Measurement[]
  /** Measurement that Delete removes. */
  picked: number | null
  /** Whether the slices are being played. */
  playing: boolean
  marquee: 'rectangle' | 'ellipse'
  selection: Selection | null
  /** Outline and statistics of the selection on the current slice. */
  region: Region | null
  /** Screen pixels per image pixel, set by the viewer. */
  scale: number
  setTool: (tool: Tool) => void
  zoomBy: (factor: number) => void
  setPan: (pan: [number, number]) => void
  rotate: () => void
  flip: (axis: 'flipH' | 'flipV') => void
  toggleInvert: () => void
  toggleRulers: () => void
  /** Adds a measurement and returns its id. */
  addMeasurement: (m: Omit<Measurement, 'id'>) => number
  movePoint: (id: number, index: number, point: [number, number]) => void
  addPoint: (id: number, point: [number, number]) => void
  pick: (id: number | null) => void
  /** Removes one measurement, or all those of a series. */
  removeMeasurement: (id: number) => void
  clearMeasurements: (study: string) => void
  setPlaying: (playing: boolean) => void
  setScale: (scale: number) => void
  setMarquee: (marquee: 'rectangle' | 'ellipse') => void
  select: (selection: Selection | null) => void
  /** Draws a new selection with the current tolerance and feather. */
  draw: (shape: Selection['shape'], points: Selection['points']) => void
  setSelectionOptions: (patch: Partial<SelectionOptions>) => void
  invertSelection: () => void
  setRegion: (region: Region | null) => void
  reset: () => void
}

/** Active tool and view transform of the slice viewer, shared by the menus and the toolbars. */
export const useViewer = create<ViewerState>()((set) => ({
  ...IDENTITY,
  tool: 'window',
  rulers: true,
  measurements: [],
  picked: null,
  playing: false,
  marquee: 'rectangle',
  tolerance: 0.1,
  feather: 0,
  selection: null,
  region: null,
  scale: 1,
  setTool: (tool) => set({ tool }),
  zoomBy: (factor) =>
    set(({ zoom, pan }) => {
      const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom * factor))
      const k = next / zoom
      return { zoom: next, pan: [pan[0] * k, pan[1] * k] }
    }),
  setPan: (pan) => set({ pan }),
  rotate: () => set((s) => ({ rotation: (s.rotation + 90) % 360 })),
  flip: (axis) => set((s) => ({ [axis]: !s[axis] })),
  toggleInvert: () => set((s) => ({ invert: !s.invert })),
  toggleRulers: () => set((s) => ({ rulers: !s.rulers })),
  addMeasurement: (m) => {
    const id = nextMeasurement++
    set((s) => ({ measurements: [...s.measurements, { ...m, id }], picked: id }))
    return id
  },
  movePoint: (id, index, point) =>
    set((s) => ({
      measurements: s.measurements.map((m) =>
        m.id === id ? { ...m, points: m.points.map((p, i) => (i === index ? point : p)) } : m
      ),
    })),
  addPoint: (id, point) =>
    set((s) => ({
      measurements: s.measurements.map((m) =>
        m.id === id ? { ...m, points: [...m.points, point] } : m
      ),
    })),
  pick: (picked) => set({ picked }),
  removeMeasurement: (id) =>
    set((s) => ({ measurements: s.measurements.filter((m) => m.id !== id), picked: null })),
  clearMeasurements: (study) =>
    set((s) => ({ measurements: s.measurements.filter((m) => m.study !== study), picked: null })),
  setPlaying: (playing) => set({ playing }),
  setScale: (scale) => set({ scale }),
  setMarquee: (marquee) => set({ marquee }),
  select: (selection) =>
    set(
      selection
        ? { selection, tolerance: selection.tolerance, feather: selection.feather }
        : { selection, region: null }
    ),
  draw: (shape, points) =>
    set(({ tolerance, feather }) => ({
      selection: { shape, points, tolerance, feather, inverted: false },
    })),
  setSelectionOptions: (patch) =>
    set(({ selection }) => ({ ...patch, selection: selection && { ...selection, ...patch } })),
  invertSelection: () =>
    set(({ selection }) => ({
      selection: selection && { ...selection, inverted: !selection.inverted },
    })),
  setRegion: (region) => set({ region }),
  reset: () => set({ ...IDENTITY }),
}))
