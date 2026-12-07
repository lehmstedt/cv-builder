import type { CV, Profile } from '../types'
import { SECTION_TITLES } from './i18n'

export const STANDARD_HEADINGS = new Set(
  [
    ...Object.values(SECTION_TITLES.en),
    ...Object.values(SECTION_TITLES.fr),
    'Professional Experience',
    'Work Experience',
    'Employment History',
    'Profile',
    'Professional Summary',
    'About',
    'Technical Skills',
    'Key Skills',
    'Core Competencies',
    'Awards',
    'Licenses & Certifications',
    'Expérience',
    'Expérience professionnelle',
    'Formation',
    'Compétences',
    'Langues',
    'Projets',
    'Certifications',
    'Résumé',
    'Profil',
    'Bénévolat',
    'Berufserfahrung',
    'Ausbildung',
    'Kenntnisse',
    'Sprachen',
    'Experiencia',
    'Educación',
    'Habilidades',
    'Idiomas',
  ].map((h) => h.toLowerCase()),
)

const PICTO = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu
const stripPicto = (t: string) => t.replace(PICTO, '').replace(/ {2,}/g, ' ').replace(/^ +| +$/gm, '')

/** Removes emojis and pictograms from every text of the CV. */
export function removePictograms(cv: CV): CV {
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return stripPicto(v)
    if (Array.isArray(v)) return v.map(walk)
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'id' ? x : walk(x)]))
    return v
  }
  return { ...cv, profile: walk(cv.profile) as Profile, sections: walk(cv.sections) as CV['sections'] }
}

/**
 * The fixes the app applies on its own, because it is opinionated about CV
 * structure: standard section headings (skill groups keep their names) and no
 * emojis. Returns the same object when nothing needs fixing.
 */
export function autoFixCv(cv: CV): CV {
  let next = cv
  const titles = SECTION_TITLES[cv.settings.language ?? 'en']
  const visible = cv.sections.filter((s) => !s.hidden)
  const skillGroups = visible.filter((s) => s.kind === 'skills').length > 1
  const rename = visible.filter(
    (s) => s.kind !== 'custom' && !(s.kind === 'skills' && skillGroups) && !STANDARD_HEADINGS.has(s.title.trim().toLowerCase()),
  )
  if (rename.length) {
    const ids = new Set(rename.map((s) => s.id))
    next = { ...next, sections: next.sections.map((s) => (ids.has(s.id) ? { ...s, title: titles[s.kind] } : s)) }
  }
  if (/\p{Extended_Pictographic}/u.test(JSON.stringify(next.sections) + JSON.stringify(next.profile))) next = removePictograms(next)
  return next
}
