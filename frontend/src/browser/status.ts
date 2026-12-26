import { create } from 'zustand'

interface EngineStatus {
  phase: 'idle' | 'starting' | 'ready' | 'failed'
  /** Fraction of the Python download that is done. */
  progress: number
  /** The scan being downloaded, if any. */
  scan: { id: string; progress: number } | null
  reason?: string
}

export const useEngine = create<EngineStatus>(() => ({ phase: 'idle', progress: 0, scan: null }))
