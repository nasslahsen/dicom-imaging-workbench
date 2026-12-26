import { Link } from 'react-router-dom'
import { LanguageToggle } from '@/components/LanguageToggle'
import { Logo } from '@/components/Logo'
import { useT } from '@/i18n'

/** Header of the home page. */
export function TopBar() {
  const t = useT()
  return (
    <header className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-2 px-4 sm:px-10">
      <Link to="/" aria-label={t.nav.home}>
        <Logo iconSize="h-8" textSize="min-[380px]:whitespace-nowrap text-[15px] sm:text-xl" />
      </Link>
      <div className="flex items-center gap-1 sm:gap-3">
        <a
          href="https://github.com/nasslahsen/dicom-imaging-workbench"
          className="hidden px-2 text-sm font-semibold hover:text-brand sm:block"
        >
          GitHub
        </a>
        <LanguageToggle />
        <Link
          to="/workspace"
          className="btn-primary min-[380px]:whitespace-nowrap rounded-full px-3 text-[13px] sm:px-5 sm:text-sm"
        >
          {t.home.launch}
        </Link>
      </div>
    </header>
  )
}
