import { Languages } from 'lucide-react'
import { useLanguage, useT } from '@/i18n'

export function LanguageToggle() {
  const t = useT()
  const { language, setLanguage } = useLanguage()
  return (
    <button
      onClick={() => setLanguage(language === 'fr' ? 'en' : 'fr')}
      className="inline-flex items-center gap-1.5 rounded-control px-2 py-1 text-[13px] font-medium text-ink/70 transition hover:bg-ink/10 hover:text-ink"
      title={t.language.switchTo}
      aria-label={t.language.switchTo}
    >
      <Languages size={13} />
      {language === 'fr' ? 'EN' : 'FR'}
    </button>
  )
}
