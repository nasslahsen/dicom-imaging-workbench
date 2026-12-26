import { useEffect, useRef } from 'react'
import { FilePlus2, FolderPlus, Trash2 } from 'lucide-react'
import { urls } from '@/api/client'
import type { Study } from '@/api/types'
import { TabGroup } from '@/components/ui/TabGroup'
import { modalityName, useStudyTitle, useT } from '@/i18n'

interface LibraryPanelProps {
  studies: Study[]
  activeId: string | undefined
  uploading: boolean
  onOpen: (study: Study) => void
  onAddFiles: () => void
  onAddFolder: () => void
  onDelete: (study: Study) => void
}

function Card({
  study,
  active,
  onOpen,
  onDelete,
}: {
  study: Study
  active: boolean
  onOpen: () => void
  onDelete?: () => void
}) {
  const t = useT()
  const title = useStudyTitle()(study)
  const [level, width] = study.window
  const card = useRef<HTMLLIElement>(null)
  useEffect(() => {
    // On narrow screens the library sits below the image: scrolling to the open scan there
    // would push the image itself off the page.
    if (active && matchMedia('(min-width: 1024px)').matches)
      card.current?.scrollIntoView({ block: 'nearest' })
  }, [active])
  return (
    <li ref={card} className="group relative min-w-0">
      <button
        onClick={onOpen}
        aria-current={active || undefined}
        title={`${title} · ${study.shape[0]} ${study.volumetric ? t.workspace.slices : t.workspace.images} · ${study.shape[2]}×${study.shape[1]}`}
        className="block w-full text-left"
      >
        <span
          className={`relative block aspect-square overflow-hidden rounded-control bg-black ring-1 transition ${
            active ? 'ring-2 ring-brand' : 'ring-ink/10 group-hover:ring-ink/40'
          }`}
        >
          <img
            src={urls.slice(study.id, study.volumetric ? Math.floor(study.shape[0] / 2) : 0, {
              level,
              width,
              colormap: 'gray',
            })}
            alt=""
            className="h-full w-full object-cover"
            draggable={false}
          />
          <span
            className={`absolute left-1 top-1 rounded-sm px-1 text-[10px] font-bold leading-4 text-black ${
              study.modality === 'CT'
                ? 'bg-[#FFB03D]'
                : study.volumetric
                  ? 'bg-[#45D4E8]'
                  : 'bg-[#B79CFF]'
            }`}
          >
            {modalityName(study.modality)}
          </span>
        </span>
        <span
          className={`mt-1 line-clamp-2 text-xs leading-tight ${active ? 'font-semibold text-ink' : 'text-ink/75'}`}
        >
          {title}
        </span>
      </button>
      {onDelete && (
        <button
          onClick={onDelete}
          className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-control bg-black/70 text-white opacity-0 hover:text-red-400 focus-visible:opacity-100 group-hover:opacity-100 max-lg:opacity-100"
          aria-label={t.common.delete}
          title={t.common.delete}
        >
          <Trash2 size={12} />
        </button>
      )}
    </li>
  )
}

/** The bundled scans and the uploads, as a contact sheet. */
export function LibraryPanel({
  studies,
  activeId,
  uploading,
  onOpen,
  onAddFiles,
  onAddFolder,
  onDelete,
}: LibraryPanelProps) {
  const t = useT()
  const samples = studies.filter((s) => s.source === 'sample')
  const uploads = studies.filter((s) => s.source === 'upload')
  const grid = 'grid grid-cols-2 gap-x-2 gap-y-2.5 max-lg:grid-cols-4'
  return (
    <TabGroup
      className="h-full"
      tabs={[
        {
          id: 'library',
          label: t.workspace.studies,
          content: (
            <>
              <ul className={grid}>
                {samples.map((s) => (
                  <Card key={s.id} study={s} active={s.id === activeId} onOpen={() => onOpen(s)} />
                ))}
              </ul>
              <p className="mb-2 mt-5 text-xs font-semibold text-ink/80">{t.workspace.uploads}</p>
              {uploads.length > 0 && (
                <ul className={grid}>
                  {uploads.map((s) => (
                    <Card
                      key={s.id}
                      study={s}
                      active={s.id === activeId}
                      onOpen={() => onOpen(s)}
                      onDelete={() => onDelete(s)}
                    />
                  ))}
                </ul>
              )}
              <p className="hint">{uploading ? t.workspace.uploading : t.workspace.dropHint}</p>
            </>
          ),
        },
      ]}
      footer={
        <>
          <button
            className="icon-button h-6 w-7"
            disabled={uploading}
            onClick={onAddFiles}
            aria-label={t.workspace.uploadFiles}
            title={t.workspace.uploadFiles}
          >
            <FilePlus2 size={15} />
          </button>
          <button
            className="icon-button h-6 w-7"
            disabled={uploading}
            onClick={onAddFolder}
            aria-label={t.workspace.uploadFolder}
            title={t.workspace.uploadFolder}
          >
            <FolderPlus size={15} />
          </button>
        </>
      }
    />
  )
}
