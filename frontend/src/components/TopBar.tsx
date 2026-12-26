import { Link } from 'react-router-dom'
import { LanguageToggle } from '@/components/LanguageToggle'
import { Logo } from '@/components/Logo'
import { useT } from '@/i18n'

/** Header of the home page. */
export function TopBar() {
  const t = useT()
  return (
    <header className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-4 sm:px-10">
      <Link to="/" aria-label={t.nav.home}>
        <Logo iconSize="h-8" textSize="text-xl" />
      </Link>
      <div className="flex items-center gap-3">
        <LanguageToggle />
        <Link to="/workspace" className="btn-primary rounded-full px-5">
          {t.home.launch}
        </Link>
      </div>
    </header>
  )
}
