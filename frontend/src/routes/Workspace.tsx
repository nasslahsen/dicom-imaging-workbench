import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Upload } from 'lucide-react'
import { api } from '@/api/client'
import type { Category, Study } from '@/api/types'
import { TabGroup, type Tab } from '@/components/ui/TabGroup'
import { IN_BROWSER } from '@/browser'
import { AdjustmentsPanel } from '@/components/workspace/AdjustmentsPanel'
import { AppBar } from '@/components/workspace/AppBar'
import { DisplayPanel } from '@/components/workspace/DisplayPanel'
import { DocumentTabs } from '@/components/workspace/DocumentTabs'
import { Filmstrip } from '@/components/workspace/Filmstrip'
import { HelpDialog } from '@/components/workspace/HelpDialog'
import { LayersPanel } from '@/components/workspace/LayersPanel'
import { LibraryPanel } from '@/components/workspace/LibraryPanel'
import { MprView } from '@/components/workspace/MprView'
import { OptionsBar } from '@/components/workspace/OptionsBar'
import { ProjectionView } from '@/components/workspace/ProjectionView'
import { PropertiesPanel } from '@/components/workspace/PropertiesPanel'
import { RegionStats } from '@/components/workspace/RegionStats'
import { Results } from '@/components/workspace/Results'
import { ScenePanel } from '@/components/workspace/ScenePanel'
import { SliceView } from '@/components/workspace/SliceView'
import { StatusBar } from '@/components/workspace/StatusBar'
import { TagsDialog } from '@/components/workspace/TagsDialog'
import { Theory } from '@/components/workspace/Theory'
import { ToolStrip } from '@/components/workspace/ToolStrip'
import { useAlgorithms, useProcessing, useRegion, useStudies } from '@/hooks/data'
import { useShortcuts } from '@/hooks/useShortcuts'
import { useT } from '@/i18n'
import { CATEGORIES, VOLUME_COLOR, categoryColor } from '@/lib/categories'
import { VIEWS } from '@/lib/commands'
import { exportScene, exportSlice } from '@/lib/export'
import { droppedFiles } from '@/lib/files'
import { useWorkspace, type View } from '@/state/workspace'
import type { TheoryId } from '@/theory/formulas'

const EngineStatus = lazy(() => import('@/browser/EngineStatus'))
const ThreeDView = lazy(() => import('@/components/workspace/ThreeDView'))

const isView = (v: string | null): v is View => VIEWS.some(([id]) => id === v)
const isCategory = (c: string | null): c is Category => CATEGORIES.some(({ id }) => id === c)

export default function Workspace() {
  const t = useT()
  const [params, setParams] = useSearchParams()
  const { studies, error: listError, refresh } = useStudies()
  const algorithms = useAlgorithms()
  const { study, open, close, view, setView, layers, active } = useWorkspace()
  const { projection, scene } = useWorkspace()
  const { result, busy, error } = useProcessing()
  useRegion()
  const [uploading, setUploading] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [dialog, setDialog] = useState<'tags' | 'help' | null>(null)
  const [library, setLibrary] = useState(true)
  const files = useRef<HTMLInputElement>(null)
  const folder = useRef<HTMLInputElement>(null)

  // Open the study named in the URL (e.g. /workspace?study=ct-chest), or the first sample.
  const wanted = params.get('study')
  const started = useRef(false)
  // Coming from further down the home page, the workspace still opens on its image.
  useEffect(() => window.scrollTo(0, 0), [])
  useEffect(() => {
    if (!studies) return
    const front = useWorkspace.getState().study
    // The first sample opens only on arrival: closing every tab leaves the workspace empty.
    const fallback = started.current || front ? undefined : studies[0]
    const target = studies.find((s) => s.id === wanted) ?? fallback
    if (target && target.id !== front?.id) open(target)
    started.current = true
  }, [studies, wanted, open])

  // Optional deep links: ?view=mpr opens a volume view, ?category=edges opens a tool family.
  const wantedView = params.get('view')
  const wantedCategory = params.get('category')
  useEffect(() => {
    if (study?.id && isView(wantedView)) setView(wantedView)
  }, [study?.id, wantedView, setView])

  const choose = (s: Study) => {
    open(s)
    setParams({ study: s.id }, { replace: true })
    window.scrollTo(0, 0) // on narrow screens the image is above the library
  }
  const closeTab = (s: Study) => {
    close(s.id)
    const front = useWorkspace.getState().study
    setParams(front ? { study: front.id } : {}, { replace: true })
  }

  const upload = async (list: File[]) => {
    if (!list.length) return
    setUploading(true)
    setNotice(null)
    try {
      const { studies: created, skipped } = await api.upload(list)
      refresh()
      setNotice(
        [
          t.workspace.uploaded(created.length),
          skipped.length ? t.workspace.skipped(skipped.length) : '',
        ]
          .filter(Boolean)
          .join(' · ')
      )
      if (created[0]) choose(created[0])
    } catch (e) {
      setNotice(e instanceof Error ? e.message : t.common.error)
    } finally {
      setUploading(false)
    }
  }
  const pick = (input: HTMLInputElement) => {
    upload(Array.from(input.files ?? []))
    input.value = ''
  }

  const remove = async (s: Study) => {
    if (!window.confirm(t.workspace.confirmDelete)) return
    await api.remove(s.id)
    closeTab(s)
    refresh()
  }

  const actions = {
    openFiles: () => files.current?.click(),
    openFolder: () => folder.current?.click(),
    exportImage: () => {
      if (study && view === 'surface') exportScene(study)
      else if (study && view === 'slice') exportSlice(study, result)
    },
  }
  useShortcuts(actions)

  const slice = view === 'slice'
  const layer = layers.find((l) => l.id === active) ?? layers[layers.length - 1]
  const spec = algorithms.find((a) => a.id === layer?.algorithm)
  const theory: TheoryId | undefined = slice
    ? (spec?.id as TheoryId | undefined)
    : view === 'projection'
      ? projection.method
      : view === 'surface'
        ? scene.mode
        : view

  const adjust: Tab[] = [
    ...(slice
      ? [
          {
            id: 'adjust',
            label: t.workspace.tools,
            content: (
              <AdjustmentsPanel
                algorithms={algorithms}
                initialCategory={isCategory(wantedCategory) ? wantedCategory : null}
              />
            ),
          },
        ]
      : []),
    ...(study
      ? [
          {
            id: 'display',
            label: view === 'surface' ? t.workspace.scene.title : t.workspace.display,
            content:
              view === 'surface' ? <ScenePanel study={study} /> : <DisplayPanel study={study} />,
          },
        ]
      : []),
  ]
  const inspect: Tab[] = [
    ...(slice && study
      ? [
          {
            id: 'properties',
            label: t.workspace.properties,
            content: (
              <>
                <RegionStats study={study} />
                <PropertiesPanel algorithms={algorithms} />
                {result && <Results study={study} result={result} category={spec?.category} />}
              </>
            ),
          },
        ]
      : []),
    {
      id: 'theory',
      label: t.workspace.theory,
      content: <Theory id={theory} color={slice ? categoryColor(spec?.category) : VOLUME_COLOR} />,
    },
  ]

  return (
    <div
      className="theme-editor flex min-h-screen flex-col bg-canvas text-[13px] text-ink lg:h-screen lg:overflow-hidden"
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setDragging(false)}
      onDrop={async (e) => {
        e.preventDefault()
        setDragging(false)
        upload(await droppedFiles(e.dataTransfer))
      }}
    >
      <AppBar
        algorithms={algorithms}
        library={library}
        onToggleLibrary={() => setLibrary(!library)}
        onShowTags={() => setDialog('tags')}
        onShowHelp={() => setDialog('help')}
        onClose={() => study && closeTab(study)}
        {...actions}
      />
      {study && view !== 'surface' && <OptionsBar study={study} />}
      {listError && (
        <p className="border-b border-red-500/40 bg-red-950 px-4 py-1.5 text-red-200">
          {t.common.backendDown}
        </p>
      )}
      {notice && (
        <button
          onClick={() => setNotice(null)}
          className="border-b border-edge bg-brand-soft px-4 py-1.5 text-left font-medium text-ink"
        >
          {notice}
        </button>
      )}

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {slice && <ToolStrip />}
        {library && (
          <aside className="flex-shrink-0 border-edge max-lg:order-3 lg:w-[212px] lg:border-r">
            <LibraryPanel
              studies={studies ?? []}
              activeId={study?.id}
              uploading={uploading}
              onOpen={choose}
              onAddFiles={actions.openFiles}
              onAddFolder={actions.openFolder}
              onDelete={remove}
            />
          </aside>
        )}

        <main className="flex min-w-0 flex-1 flex-col">
          <DocumentTabs onOpen={choose} onClose={closeTab} />
          {study ? (
            <>
              {slice && <SliceView key={study.id} study={study} result={result} busy={busy} />}
              {view === 'mpr' && <MprView key={study.id} study={study} />}
              {view === 'projection' && <ProjectionView study={study} />}
              {view === 'surface' && (
                <Suspense fallback={<p className="hint p-3">{t.common.loading}</p>}>
                  <ThreeDView key={study.id} study={study} />
                </Suspense>
              )}
              {error && slice && <p className="bg-surface px-3 py-1.5 text-red-400">{error}</p>}
              {slice && study.shape[0] > 1 && <Filmstrip study={study} />}
              <StatusBar study={study} result={result} />
            </>
          ) : (
            <div className="flex min-h-[60vh] flex-1 flex-col items-center justify-center gap-4 text-center">
              <Upload size={30} className="text-ink/50" />
              <p className="max-w-xs text-sm text-ink/70">
                {studies ? t.workspace.viewer.noStudy : t.common.loading}
              </p>
            </div>
          )}
        </main>

        {study && (
          <aside className="flex min-h-0 flex-shrink-0 flex-col border-edge bg-surface lg:w-[312px] lg:border-l">
            <TabGroup key={`adjust-${slice}`} tabs={adjust} className="flex-shrink-0" />
            <TabGroup key={`inspect-${slice}`} tabs={inspect} className="lg:flex-1" />
            {slice && <LayersPanel study={study} algorithms={algorithms} />}
          </aside>
        )}
      </div>

      <input ref={files} type="file" multiple hidden onChange={(e) => pick(e.currentTarget)} />
      <input
        ref={folder}
        type="file"
        multiple
        hidden
        onChange={(e) => pick(e.currentTarget)}
        {...{ webkitdirectory: '', directory: '' }}
      />
      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-canvas/70 p-6 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-3 rounded-card border-2 border-dashed border-brand bg-surface px-10 py-8 shadow-lg">
            <Upload size={26} />
            <p className="text-base font-semibold">{t.workspace.dropHint}</p>
          </div>
        </div>
      )}
      {dialog === 'tags' && study && (
        <TagsDialog studyId={study.id} onClose={() => setDialog(null)} />
      )}
      {IN_BROWSER && (
        <Suspense>
          <EngineStatus />
        </Suspense>
      )}
      {dialog === 'help' && <HelpDialog onClose={() => setDialog(null)} />}
    </div>
  )
}
