import type { ProcessResult, Study } from '@/api/types'
import { useT } from '@/i18n'
import { useViewer } from '@/state/viewer'
import { useWorkspace } from '@/state/workspace'

export function StatusBar({ study, result }: { study: Study; result: ProcessResult | null }) {
  const t = useT()
  const view = useWorkspace((s) => s.view)
  const scale = useViewer((s) => s.scale)
  const [, rows, cols] = study.shape
  const [ds, dr, dc] = study.spacing
  const { attribution } = study
  return (
    <footer className="flex h-6 flex-shrink-0 items-center gap-4 overflow-hidden whitespace-nowrap border-t border-edge bg-surface px-3 font-mono text-[11px] text-ink/65">
      {view === 'slice' && (
        <span className="w-10 text-ink">{(scale * 100).toFixed(scale < 1 ? 1 : 0)}%</span>
      )}
      <span>
        {cols} × {rows} px
      </span>
      <span>
        {dc.toFixed(2)} × {dr.toFixed(2)}
        {study.volumetric && ` × ${ds.toFixed(1)}`} mm
      </span>
      {result && view === 'slice' && (
        <span>
          {t.workspace.results.elapsed} {Math.round(result.elapsed_ms)} ms
        </span>
      )}
      {attribution && (
        <span className="ml-auto truncate font-sans text-xs">
          {attribution.collection.toUpperCase().replace(/_/g, '-')} · {attribution.license} ·{' '}
          <a
            className="underline underline-offset-2 hover:text-ink"
            href={attribution.doi}
            target="_blank"
            rel="noreferrer"
          >
            {t.workspace.sourceLink}
          </a>
        </span>
      )}
    </footer>
  )
}
