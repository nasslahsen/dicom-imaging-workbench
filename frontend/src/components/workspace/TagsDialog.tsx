import { useEffect, useMemo, useState } from 'react'
import { EyeOff } from 'lucide-react'
import { api } from '@/api/client'
import type { DicomTag } from '@/api/types'
import { Modal } from '@/components/ui/Modal'
import { useT } from '@/i18n'

/** Header of the first file of a series. The server blanks identifying values. */
export function TagsDialog({ studyId, onClose }: { studyId: string; onClose: () => void }) {
  const t = useT()
  const [tags, setTags] = useState<DicomTag[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  useEffect(() => {
    api
      .tags(studyId)
      .then(setTags)
      .catch((e: Error) => setError(e.message))
  }, [studyId])

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (tags ?? []).filter(
      (tag) => !q || `${tag.tag} ${tag.keyword} ${tag.value}`.toLowerCase().includes(q)
    )
  }, [tags, search])

  return (
    <Modal title={t.workspace.tagsTitle} onClose={onClose} wide>
      <input
        autoFocus
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={t.workspace.tagsSearch}
        className="input mb-3"
      />
      {error && <p className="text-sm text-red-400">{error}</p>}
      {!tags && !error && <p className="text-sm text-ink/60">{t.common.loading}</p>}
      <ul className="divide-y divide-ink/[0.06] text-[12px]">
        {shown.map((tag) => (
          <li
            key={tag.tag}
            className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 py-1.5 sm:grid-cols-[96px_minmax(0,220px)_32px_1fr]"
          >
            <span className="order-2 font-mono text-ink/60 sm:order-1">{tag.tag}</span>
            <span className="order-1 truncate font-medium text-ink sm:order-2">
              {tag.keyword || t.workspace.tagsUnknown}
            </span>
            <span className="hidden font-mono text-ink/60 sm:order-3 sm:block">{tag.vr}</span>
            <span className="order-3 col-span-2 break-all font-mono text-ink/75 sm:order-4 sm:col-span-1">
              {tag.hidden ? (
                <span className="inline-flex items-center gap-1 font-sans italic text-ink/60">
                  <EyeOff size={12} /> {t.workspace.tagsHidden}
                </span>
              ) : (
                tag.value
              )}
            </span>
          </li>
        ))}
      </ul>
    </Modal>
  )
}
