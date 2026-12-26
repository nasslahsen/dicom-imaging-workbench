import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '@/api/client'
import type { AlgorithmSpec, ChainStep, ProcessResult, Study } from '@/api/types'
import { useViewer } from '@/state/viewer'
import { useWorkspace } from '@/state/workspace'

/** Returns `value` once it has stopped changing for `ms` milliseconds. */
export function useDebounced<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const id = window.setTimeout(() => setSettled(value), ms)
    return () => window.clearTimeout(id)
  }, [value, ms])
  return settled
}

let algorithmsPromise: Promise<AlgorithmSpec[]> | null = null

/** The algorithm catalogue, fetched once per page load. */
export function useAlgorithms(): AlgorithmSpec[] {
  const [algorithms, setAlgorithms] = useState<AlgorithmSpec[]>([])
  useEffect(() => {
    algorithmsPromise ??= api.algorithms()
    algorithmsPromise.then(setAlgorithms).catch(() => {
      algorithmsPromise = null
    })
  }, [])
  return algorithms
}

export function useStudies() {
  const [studies, setStudies] = useState<Study[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const refresh = useCallback(() => {
    api
      .studies()
      .then((s) => {
        setStudies(s)
        setError(null)
      })
      .catch((e: Error) => setError(e.message))
  }, [])
  useEffect(refresh, [refresh])
  return { studies, error, refresh }
}

interface Processing {
  /** Steps of the visible layers, in order. */
  chain: ChainStep[]
  result: ProcessResult | null
  busy: boolean
  error: string | null
}

/**
 * Re-runs the visible layers on the current slice whenever the slice, the layers, their
 * parameters or the display change. Requests are debounced and stale ones aborted,
 * so dragging a slider never queues work on the server.
 */
export function useProcessing(): Processing {
  const { study, slice, layers, level, width, colormap } = useWorkspace()
  const chain = useMemo(
    () =>
      layers
        .filter((l) => l.visible)
        .map(({ algorithm, params, opacity, selection }) => ({
          algorithm,
          params,
          opacity,
          selection,
        })),
    [layers]
  )
  const request = useDebounced(
    useMemo(
      () => ({ study, slice, chain, level, width, colormap }),
      [study, slice, chain, level, width, colormap]
    ),
    120
  )
  const [state, setState] = useState<Omit<Processing, 'chain'>>({
    result: null,
    busy: false,
    error: null,
  })

  useEffect(() => {
    if (!request.study || request.chain.length === 0) {
      setState({ result: null, busy: false, error: null })
      return
    }
    const controller = new AbortController()
    setState((s) => ({ ...s, busy: true }))
    const { level: l, width: w, colormap: c } = request
    api
      .process(
        request.study.id,
        request.slice,
        request.chain,
        { level: l, width: w, colormap: c },
        controller.signal
      )
      .then((result) => setState({ result, busy: false, error: null }))
      .catch((e: Error) => {
        if (e.name !== 'AbortError') setState({ result: null, busy: false, error: e.message })
      })
    return () => controller.abort()
  }, [request])

  return { chain, ...state }
}

/** Keeps the outline and statistics of the selection up to date with the slice. */
export function useRegion() {
  const study = useWorkspace((s) => s.study)
  const slice = useWorkspace((s) => s.slice)
  const { selection, setRegion } = useViewer()
  useEffect(() => {
    if (!study || !selection) return
    const controller = new AbortController()
    const id = window.setTimeout(() => {
      api
        .region(study.id, slice, selection, controller.signal)
        .then(setRegion)
        .catch((e: Error) => e.name !== 'AbortError' && setRegion(null))
    }, 40)
    return () => {
      window.clearTimeout(id)
      controller.abort()
    }
  }, [study, slice, selection, setRegion])
}
