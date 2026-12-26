/** Messages between the service worker, the page and the engine worker. */

export interface ApiRequest {
  method: string
  /** Path and query, e.g. `/api/studies`. */
  target: string
  type: string
  body: ArrayBuffer | null
}

export interface ApiResponse {
  status: number
  type: string
  body: ArrayBuffer
}

/** engine.json, written by backend/scripts/make_browser.py. */
export interface EngineFiles {
  python: Record<'runtime' | 'core' | 'later', { file: string; size: number }[]>
  scans: Record<string, { parts: number[]; version: string }>
}

export type ToEngine =
  | { kind: 'start'; files: EngineFiles }
  | { kind: 'request'; id: number; request: ApiRequest }
  | { kind: 'abort'; id: number }

export type FromEngine =
  | { kind: 'response'; id: number; response: ApiResponse }
  /** Fraction done of the download of Python (`scan` absent) or of a scan. */
  | { kind: 'progress'; done: number; scan?: string }
  | { kind: 'ready' }
  | { kind: 'failed'; reason: string }
