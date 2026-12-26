import { useLayoutEffect, useRef, useState } from 'react'

/** A ref and the live content-box size of the element it is attached to. */
export function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [size, setSize] = useState<[number, number]>([0, 0])
  useLayoutEffect(() => {
    if (!ref.current) return
    const observer = new ResizeObserver(([entry]) =>
      setSize([entry.contentRect.width, entry.contentRect.height])
    )
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])
  return [ref, size] as const
}

/** Largest (width, height) with the given aspect ratio that fits in (cw, ch). */
export function fitSize(cw: number, ch: number, aspect: number): [number, number] {
  if (!cw || !ch || !aspect) return [0, 0]
  return cw / ch > aspect ? [ch * aspect, ch] : [cw, cw / aspect]
}
