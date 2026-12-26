import { useEffect, useState } from 'react'
import { api } from '@/api/client'
import type { Category, ProcessResult } from '@/api/types'
import { SHOWCASE } from '@/lib/showcase'

const cache = new Map<Category, Promise<ProcessResult>>()

function load(category: Category): Promise<ProcessResult> {
  const known = cache.get(category)
  if (known) return known
  const { study, slice, display, step } = SHOWCASE[category]
  const request = api.process(study, slice, [step], { ...display, colormap: 'gray' })
  cache.set(category, request)
  request.catch(() => cache.delete(category))
  return request
}

/** The showcase result of a family, computed once per page load. */
export function useShowcase(category: Category): ProcessResult | null {
  const [loaded, setLoaded] = useState<{ category: Category; result: ProcessResult } | null>(null)
  useEffect(() => {
    let current = true
    load(category)
      .then((result) => current && setLoaded({ category, result }))
      .catch(() => undefined)
    return () => {
      current = false
    }
  }, [category])
  return loaded?.category === category ? loaded.result : null
}
