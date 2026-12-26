import katex from 'katex'
import { useMemo } from 'react'

/** Display-mode LaTeX rendered with KaTeX. */
export function Tex({ children }: { children: string }) {
  const html = useMemo(
    () => katex.renderToString(children, { displayMode: true, throwOnError: false }),
    [children]
  )
  return <div className="overflow-x-auto text-ink" dangerouslySetInnerHTML={{ __html: html }} />
}
