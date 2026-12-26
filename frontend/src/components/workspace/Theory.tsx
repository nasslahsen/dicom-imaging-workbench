import { Tex } from '@/components/ui/Tex'
import { label, useLanguage, useT } from '@/i18n'
import { FORMULAS, type TheoryId } from '@/theory/formulas'
import { theoryEn } from '@/theory/en'
import { theoryFr } from '@/theory/fr'

/** Equations and pitfalls of an algorithm or of a volume view. */
export function Theory({ id, color }: { id: TheoryId | undefined; color: string }) {
  const t = useT()
  const language = useLanguage((s) => s.language)
  if (!id) return <p className="hint">{t.workspace.noLayer}</p>
  const text = (language === 'fr' ? theoryFr : theoryEn)[id]
  const title = label(
    t.algorithms,
    id,
    label(
      t.workspace.projection,
      id,
      label(t.workspace.scene.modes, id, label(t.workspace.views, id))
    )
  )
  return (
    <>
      <h3 className="mb-2 text-[13px] font-semibold" style={{ color }}>
        {title}
      </h3>
      <div className="well mb-3 space-y-1 px-2 py-1.5 text-sm">
        {FORMULAS[id].map((f) => (
          <Tex key={f}>{f}</Tex>
        ))}
      </div>
      <dl className="space-y-2 text-[13px] leading-relaxed text-ink/80">
        <dt className="font-semibold text-ink">{t.workspace.what}</dt>
        <dd>{text.what}</dd>
        <dt className="font-semibold text-ink">{t.workspace.when}</dt>
        <dd>{text.when}</dd>
        <dt className="font-semibold text-ink">{t.workspace.caveat}</dt>
        <dd>{text.caveat}</dd>
      </dl>
    </>
  )
}
