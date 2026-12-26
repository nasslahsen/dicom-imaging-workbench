import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { urls } from '@/api/client'
import { ProductWindow } from '@/components/home/ProductWindow'
import { Logo } from '@/components/Logo'
import { TopBar } from '@/components/TopBar'
import { useAlgorithms } from '@/hooks/data'
import { useShowcase } from '@/hooks/useShowcase'
import { label, useT } from '@/i18n'
import { CATEGORIES } from '@/lib/categories'
import { SHOWCASE } from '@/lib/showcase'

const PAGE = 'mx-auto max-w-[1440px] px-4 sm:px-10'

/** Colour field behind the product window. */
const SPECTRUM = [
  'radial-gradient(60% 90% at 0% 0%, #ff7a3d 0%, transparent 70%)',
  'radial-gradient(55% 90% at 38% 0%, #ff3d8b 0%, transparent 72%)',
  'radial-gradient(60% 100% at 100% 0%, #18b7ff 0%, transparent 68%)',
  'radial-gradient(60% 90% at 100% 100%, #12cfae 0%, transparent 62%)',
  'radial-gradient(70% 90% at 0% 100%, #ffb52b 0%, transparent 60%)',
  'linear-gradient(#7a35f0, #5a2be0)',
].join(',')

function Hero() {
  const t = useT()
  return (
    <section className={`${PAGE} pt-8 sm:pt-12`}>
      <div className="items-end justify-between gap-12 lg:flex">
        <h1 className="animate-rise whitespace-pre-line text-[clamp(2.6rem,5.2vw,5.4rem)] font-extrabold leading-[0.96] tracking-[-0.035em]">
          {t.home.title}
        </h1>
        <div className="mt-6 max-w-md animate-rise [animation-delay:80ms] lg:mt-0 lg:pb-2">
          <p className="text-lg leading-snug text-ink/75">{t.home.subtitle}</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link to="/workspace?study=mr-brain-7t" className="btn-primary btn-lg">
              {t.home.tryBrain}
            </Link>
            <Link to="/workspace?study=ct-chest" className="btn-secondary btn-lg">
              {t.home.tryChest}
            </Link>
          </div>
        </div>
      </div>
      <figure className="mt-10">
        <div
          className="rounded-[28px] p-3 sm:px-14 sm:py-12 lg:px-24"
          style={{ background: SPECTRUM }}
        >
          <ProductWindow />
        </div>
        <figcaption className="mt-4 text-center text-[15px] text-ink/65">
          {t.home.previewCaption}
        </figcaption>
      </figure>
    </section>
  )
}

/** The scan shown for each body region: slice and window that present it best. */
const SCANS: [id: string, slice: number, level: number, width: number][] = [
  ['mr-brain-7t', 135, 1150, 1700],
  ['mr-brain-t2', 96, 300, 600],
  ['mr-spine', 8, 180, 330],
  ['ct-chest', 58, 40, 400],
  ['ct-abdomen', 92, 45, 315],
  ['mr-hips', 17, 480, 960],
  ['ct-heart', 80, 150, 800],
  ['xr-knee', 0, 1720, 3440],
  ['xr-shoulder', 0, 1853, 3707],
  ['xr-skull', 0, 31500, 34000],
  ['mr-brain-detail', 18, 1150, 1700],
]

function Library() {
  const t = useT()
  return (
    <section className={`${PAGE} pt-24`}>
      <div className="items-end justify-between gap-12 lg:flex">
        <h2 className="max-w-2xl text-4xl font-extrabold leading-none tracking-[-0.03em] sm:text-6xl">
          {t.home.libraryTitle}
        </h2>
        <p className="mt-4 max-w-md text-lg leading-snug text-ink/70">{t.home.librarySubtitle}</p>
      </div>
      <div className="mt-9 grid grid-cols-2 gap-3 md:grid-cols-4">
        {SCANS.map(([id, slice, level, width], i) => (
          <Link
            key={id}
            to={`/workspace?study=${id}`}
            className={`group relative overflow-hidden rounded-[20px] bg-black text-white ${
              i === 0 ? 'col-span-2 row-span-2' : ''
            } aspect-square`}
          >
            <img
              src={urls.slice(id, slice, { level, width, colormap: 'gray' })}
              alt=""
              className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-5 pb-4 pt-14 text-lg font-bold leading-tight">
              {label(t.workspace.sampleTitles, id)}
            </span>
          </Link>
        ))}
        <Link
          to="/workspace?study=ct-body&view=projection"
          className="group relative col-span-2 aspect-[2/1] overflow-hidden rounded-[20px] bg-black text-white md:aspect-auto"
        >
          <img
            src={urls.projection('ct-body', 'coronal', 'mip', {
              level: 500,
              width: 1500,
              colormap: 'bone',
            })}
            alt=""
            className="absolute inset-0 h-full w-full object-cover object-[50%_22%] transition-transform duration-500 group-hover:scale-105"
          />
          <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-5 pb-4 pt-14 text-lg font-bold leading-tight">
            {label(t.workspace.sampleTitles, 'ct-body')}
          </span>
        </Link>
      </div>
    </section>
  )
}

/** A family as a full-colour print of its own result: dark areas take the colour of the tile. */
function FamilyTile({ category }: { category: (typeof CATEGORIES)[number] }) {
  const t = useT()
  const { id, gradient, icon: Icon } = category
  const result = useShowcase(id)
  return (
    <Link
      to={`/workspace?study=${SHOWCASE[id].study}&category=${id}`}
      className="group relative isolate flex aspect-[4/5] flex-col justify-between overflow-hidden sm:max-lg:aspect-[5/4] rounded-[20px] p-6 text-white"
      style={{ background: gradient }}
    >
      {result && (
        <img
          src={result.image}
          alt=""
          className="absolute inset-0 -z-10 h-full w-full scale-110 object-cover opacity-90 mix-blend-screen grayscale transition-transform duration-500 group-hover:scale-[1.18]"
        />
      )}
      <span
        aria-hidden
        className="absolute inset-0 -z-10"
        style={{ background: gradient, maskImage: 'linear-gradient(transparent 45%, black 82%)' }}
      />
      <Icon size={30} strokeWidth={2.2} />
      <span>
        <span className="flex items-center justify-between text-[26px] font-bold leading-tight tracking-tight">
          {t.categories[id].name}
          <ArrowRight
            size={22}
            className="flex-shrink-0 transition-transform group-hover:translate-x-1"
          />
        </span>
        <span className="mt-1 block text-[15px] leading-snug">{t.categories[id].desc}</span>
      </span>
    </Link>
  )
}

function Families() {
  const t = useT()
  const algorithms = useAlgorithms()
  return (
    <section className={`${PAGE} pt-24`}>
      <h2 className="text-4xl font-extrabold tracking-[-0.03em] sm:text-6xl">
        {t.home.featuresTitle}
      </h2>
      <p className="mt-3 text-lg text-ink/70">
        {algorithms.length || 32} {t.home.featuresSubtitle}
      </p>
      <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {CATEGORIES.map((c) => (
          <FamilyTile key={c.id} category={c} />
        ))}
      </div>
    </section>
  )
}

/** Pictures of the 3-D view, written by scripts/renders.mjs. */
const RENDERS = ['mr-brain-7t', 'ct-heart', 'ct-chest', 'ct-legs']

function VolumeSection() {
  const t = useT()
  return (
    <section className={`${PAGE} pt-24`}>
      <div className="theme-editor overflow-hidden rounded-[28px] bg-viewer text-ink">
        <div className="items-end justify-between gap-12 p-8 sm:p-12 lg:flex">
          <h2 className="max-w-2xl text-4xl font-extrabold leading-none tracking-[-0.03em] sm:text-6xl">
            {t.home.volumeTitle}
          </h2>
          <div className="mt-5 max-w-md lg:mt-0">
            <p className="text-lg leading-snug text-ink/75">{t.home.volumeDesc}</p>
            <Link
              to="/workspace?study=mr-brain-7t&view=surface"
              className="btn-primary btn-lg mt-5"
            >
              {t.home.openCategory}
            </Link>
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4">
          {RENDERS.map((id) => (
            <Link
              key={id}
              to={`/workspace?study=${id}&view=surface`}
              className="group overflow-hidden pb-7"
            >
              <img
                src={`/renders/${id}.webp`}
                alt=""
                className="aspect-[4/5] w-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <span className="mt-1 block px-4 text-center text-lg font-bold">
                {label(t.workspace.sampleTitles, id)}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  )
}

function Principles() {
  const t = useT()
  return (
    <section className={`${PAGE} grid gap-10 pt-24 md:grid-cols-3`}>
      {(['measured', 'written', 'local'] as const).map((key) => (
        <div key={key}>
          <h3 className="text-2xl font-bold tracking-tight">{t.home.principles[key].title}</h3>
          <p className="mt-2 max-w-[42ch] text-[17px] leading-relaxed text-ink/70">
            {t.home.principles[key].desc}
          </p>
        </div>
      ))}
    </section>
  )
}

export default function Home() {
  const t = useT()
  return (
    <div className="min-h-screen overflow-x-hidden">
      <TopBar />
      <main>
        <Hero />
        <VolumeSection />
        <Library />
        <Families />
        <Principles />
      </main>
      <footer
        className={`${PAGE} mt-24 flex flex-col gap-4 py-10 text-sm text-ink/65 sm:flex-row sm:items-center sm:justify-between`}
      >
        <div className="flex items-center gap-3">
          <Logo iconSize="h-6" textSize="text-base" />
          <span>
            {t.home.author} <span className="font-semibold text-ink">Oumayma Nasslahsen</span>,{' '}
            {t.home.supervisor} <span className="font-semibold text-ink">Pr. Abdelilah Jilbab</span>
          </span>
        </div>
        <p className="sm:text-right">
          {t.home.dataCredit} {t.home.license}.
        </p>
      </footer>
    </div>
  )
}
