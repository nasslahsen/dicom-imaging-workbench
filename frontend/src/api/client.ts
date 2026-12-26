import type {
  AlgorithmSpec,
  ChainStep,
  DicomTag,
  Display,
  Plane,
  ProcessResult,
  ProjectionMethod,
  Region,
  Selection,
  Study,
} from './types'

class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message)
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, init)
  if (!res.ok) {
    let detail = res.statusText
    try {
      const body = (await res.json()) as { detail?: unknown }
      if (typeof body.detail === 'string') detail = body.detail
    } catch {
      /* not JSON */
    }
    throw new ApiError(res.status, detail)
  }
  return (res.status === 204 ? undefined : res.json()) as Promise<T>
}

const query = (params: Record<string, string | number | undefined | null>) =>
  new URLSearchParams(
    Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null)
      .map(([k, v]) => [k, String(v)])
  ).toString()

const displayQuery = (d: Display) =>
  query({
    level: Math.round(d.level * 10) / 10,
    width: Math.round(d.width * 10) / 10,
    colormap: d.colormap,
  })

export const api = {
  studies: () => request<Study[]>('/studies'),
  study: (id: string) => request<Study>(`/studies/${id}`),
  tags: (id: string) => request<DicomTag[]>(`/studies/${id}/tags`),
  algorithms: () => request<AlgorithmSpec[]>('/algorithms'),
  remove: (id: string) => request<void>(`/studies/${id}`, { method: 'DELETE' }),

  upload(files: File[]) {
    const form = new FormData()
    files.forEach((f) => form.append('files', f))
    return request<{ studies: Study[]; skipped: string[] }>('/studies', {
      method: 'POST',
      body: form,
    })
  },

  process(id: string, slice: number, chain: ChainStep[], display: Display, signal?: AbortSignal) {
    return request<ProcessResult>(`/studies/${id}/slices/${slice}/process`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chain, ...display }),
      signal,
    })
  },

  region(id: string, slice: number, selection: Selection, signal?: AbortSignal) {
    return request<Region>(`/studies/${id}/slices/${slice}/region`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(selection),
      signal,
    })
  },

  /** Voxels for ray casting (see `volume_texture` in service.py). */
  async volume(id: string, part: 'all' | 'brain', signal?: AbortSignal) {
    const res = await fetch(`/api/studies/${id}/volume?${query({ part })}`, { signal })
    if (!res.ok) throw new ApiError(res.status, res.statusText)
    const buffer = await res.arrayBuffer()
    return {
      shape: [...new Uint32Array(buffer, 0, 3)] as [number, number, number],
      spacing: [...new Float32Array(buffer, 12, 3)] as [number, number, number],
      voxels: new Uint16Array(buffer, 24),
    }
  },

  async surface(id: string, level: number, signal?: AbortSignal) {
    const res = await fetch(`/api/studies/${id}/surface?${query({ level })}`, { signal })
    if (!res.ok) throw new ApiError(res.status, res.statusText)
    const buffer = await res.arrayBuffer()
    const [nVerts, nFaces] = new Uint32Array(buffer, 0, 2)
    return {
      positions: new Float32Array(buffer, 8, nVerts * 3),
      indices: new Uint32Array(buffer, 8 + nVerts * 12, nFaces * 3),
    }
  },
}

export const urls = {
  slice: (id: string, index: number, d: Display) =>
    `/api/studies/${id}/slices/${index}.png?${displayQuery(d)}`,
  plane: (id: string, plane: Plane, index: number, d: Display) =>
    `/api/studies/${id}/planes/${plane}/${index}.png?${displayQuery(d)}`,
  projection: (
    id: string,
    plane: Plane,
    method: ProjectionMethod,
    d: Display,
    slab?: { center: number; mm: number }
  ) =>
    `/api/studies/${id}/projections/${plane}.png?${displayQuery(d)}&${query({
      method,
      center: slab?.center,
      slab_mm: slab?.mm,
    })}`,
}
