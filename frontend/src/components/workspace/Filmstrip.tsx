import { useEffect } from 'react'
import { Pause, Play } from 'lucide-react'
import { urls } from '@/api/client'
import type { Study } from '@/api/types'
import { Slider } from '@/components/ui/Slider'
import { useT } from '@/i18n'
import { useViewer } from '@/state/viewer'
import { useWorkspace } from '@/state/workspace'

const THUMBNAILS = 14
/** Slices per second when playing. */
const RATE = 14

/** Steps through the slices, each one loaded before it is shown. */
function usePlayback(study: Study) {
  const { playing, setPlaying } = useViewer()
  useEffect(() => {
    if (!playing) return
    let stopped = false
    let timer = 0
    const step = async () => {
      const started = performance.now()
      const { slice, setSlice, level, width, colormap } = useWorkspace.getState()
      const next = (slice + 1) % study.shape[0]
      const image = new Image()
      image.src = urls.slice(study.id, next, { level, width, colormap })
      await image.decode().catch(() => {})
      if (stopped) return
      setSlice(next)
      timer = window.setTimeout(step, Math.max(0, 1000 / RATE - (performance.now() - started)))
    }
    step()
    return () => {
      stopped = true
      window.clearTimeout(timer)
    }
  }, [playing, study])
  // Another view or series starts still.
  useEffect(() => () => setPlaying(false), [study.id, setPlaying])
  return { playing, toggle: () => setPlaying(!playing) }
}

/** Slices of the series as a filmstrip, with the slider for fine steps. */
export function Filmstrip({ study }: { study: Study }) {
  const t = useT()
  const { slice, setSlice } = useWorkspace()
  const { playing, toggle } = usePlayback(study)
  const n = study.shape[0]
  const count = Math.min(THUMBNAILS, n)
  const indices = Array.from({ length: count }, (_, i) => Math.floor(((i + 0.5) * n) / count))
  const nearest = indices.reduce((a, b) => (Math.abs(b - slice) < Math.abs(a - slice) ? b : a))
  // The series window keeps the thumbnails unchanged while the viewer's window is tuned.
  const [level, width] = study.window
  return (
    <div className="flex-shrink-0 border-t border-edge bg-surface px-2 pb-1 pt-2">
      <div className="hidden gap-1 sm:flex">
        {indices.map((i) => (
          <button
            key={i}
            onClick={() => setSlice(i)}
            aria-label={`${t.workspace.sliceLabel} ${i + 1}`}
            className={`h-14 min-w-0 ${n > 5 ? 'flex-1' : 'w-20'} overflow-hidden rounded-sm bg-black transition ${
              i === nearest ? 'ring-2 ring-brand' : 'opacity-60 hover:opacity-100'
            }`}
          >
            <img
              src={urls.slice(study.id, i, { level, width, colormap: 'gray' })}
              alt=""
              className="h-full w-full object-cover"
              draggable={false}
            />
          </button>
        ))}
      </div>
      <div className="flex h-7 items-center gap-2 font-mono text-[11px] tabular-nums">
        {study.volumetric && (
          <button
            onClick={toggle}
            aria-pressed={playing}
            aria-label={t.workspace.viewer.play}
            title={`${t.workspace.viewer.play} (P)`}
            className="icon-button h-6 w-6"
          >
            {playing ? (
              <Pause size={13} fill="currentColor" />
            ) : (
              <Play size={13} fill="currentColor" />
            )}
          </button>
        )}
        <span className="w-8 text-right font-semibold text-ink">{slice + 1}</span>
        <Slider
          label={t.workspace.sliceLabel}
          value={slice}
          min={0}
          max={n - 1}
          onChange={setSlice}
          className="flex-1"
        />
        <span className="w-8 text-ink/60">{n}</span>
      </div>
    </div>
  )
}
