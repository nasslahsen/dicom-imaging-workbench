import { useT } from '@/i18n'

const SOURCE = 'https://github.com/nasslahsen/dicom-imaging-workbench'

/** Shown instead of an empty page when the version without a server cannot start. */
export function StartFailed() {
  const t = useT()
  return (
    <main
      role="alert"
      className="mx-auto flex min-h-screen max-w-xl flex-col items-start justify-center gap-5 px-6"
    >
      <h1 className="text-3xl font-semibold text-ink">{t.engine.blockedTitle}</h1>
      <p className="text-lg text-ink/70">{t.engine.blocked}</p>
      <div className="flex flex-wrap gap-3">
        <button className="btn-primary btn-lg" onClick={() => location.reload()}>
          {t.common.retry}
        </button>
        <a className="btn-secondary btn-lg" href={SOURCE}>
          {t.nav.source}
        </a>
      </div>
    </main>
  )
}
