import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Study } from '@/api/types'
import { en, type Messages } from './en'
import { fr } from './fr'

type Language = 'en' | 'fr'

const MESSAGES: Record<Language, Messages> = { en, fr }

/** French when the browser prefers it, English otherwise. */
function detectLanguage(): Language {
  const preferred =
    typeof navigator === 'undefined' ? [] : (navigator.languages ?? [navigator.language])
  return preferred.some((l) => l?.toLowerCase().startsWith('fr')) ? 'fr' : 'en'
}

interface LanguageState {
  language: Language
  setLanguage: (language: Language) => void
}

export const useLanguage = create<LanguageState>()(
  persist((set) => ({ language: detectLanguage(), setLanguage: (language) => set({ language }) }), {
    name: 'language',
  })
)

/** Name of a series in the interface: a translated title for the bundled scans. */
export function useStudyTitle() {
  const t = useT()
  return (study: Study) =>
    study.source === 'sample'
      ? label(t.workspace.sampleTitles, study.id)
      : study.description || study.body_part || study.id
}

/** Radiographs carry the code of their detector (CR, DX); readers know them as X-rays. */
export const modalityName = (modality: string) =>
  ['CR', 'DX', 'RF', 'XA'].includes(modality) ? 'XR' : modality

export function useT(): Messages {
  return MESSAGES[useLanguage((s) => s.language)]
}

/** Look up a label in a string map, falling back to `fallback` (default: the key itself). */
export function label(map: object, key: string, fallback: string = key): string {
  const value = (map as Record<string, unknown>)[key]
  return typeof value === 'string' ? value : fallback
}
