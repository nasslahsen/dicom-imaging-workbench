import { useEffect } from 'react'
import { useT } from '@/i18n'
import { useWorkspace } from '@/state/workspace'
import { fetchScan, warm } from './start'
import { useEngine } from './status'

/** What is being downloaded, at the bottom of the workspace. */
export default function EngineStatus() {
  const t = useT()
  const { phase, progress, scan } = useEngine()
  const study = useWorkspace((s) => s.study?.id)
  useEffect(warm, [])
  useEffect(() => {
    if (study && phase === 'ready') fetchScan(study)
  }, [study, phase])
  const loading = phase === 'starting' || (phase === 'ready' && scan !== null)
  if (!loading && phase !== 'failed') return null

  const done = phase === 'starting' ? progress : (scan?.progress ?? 0)
  const label =
    phase === 'failed'
      ? t.engine.failed
      : phase === 'starting'
        ? done < 1
          ? t.engine.downloading
          : t.engine.starting
        : done < 1
          ? t.engine.scan
          : t.engine.opening
  return (
    <div
      role="status"
      className="pointer-events-none fixed bottom-36 left-1/2 z-30 w-72 -translate-x-1/2 rounded-card border border-edge bg-surface px-4 py-3 shadow-lg"
    >
      <p className="flex justify-between gap-3 font-medium">
        {label}
        {loading && done < 1 && <span className="font-mono">{Math.round(done * 100)} %</span>}
      </p>
      {loading && (
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-edge">
          <div
            className={`h-full rounded-full bg-brand transition-[width] ${done === 1 ? 'animate-pulse' : ''}`}
            style={{ width: `${done * 100}%` }}
          />
        </div>
      )}
      {phase === 'starting' && <p className="mt-2 text-xs text-ink/65">{t.engine.once}</p>}
    </div>
  )
}
