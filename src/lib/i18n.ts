import type { CV, Entry, SectionKind } from '../types'

/** Languages a CV can be written in. The app UI itself stays in English. */
export type Lang = 'en' | 'fr'

export const LANG_NAMES: Record<Lang, string> = { en: 'English', fr: 'French' }

export const SECTION_TITLES: Record<Lang, Record<SectionKind, string>> = {
  en: {
    summary: 'Summary',
    experience: 'Experience',
    education: 'Education',
    skills: 'Skills',
    languages: 'Languages',
    certifications: 'Certifications',
    projects: 'Projects',
    volunteering: 'Volunteering',
    honors: 'Honors & Awards',
    publications: 'Publications',
    courses: 'Courses',
    custom: 'New section',
  },
  fr: {
    summary: 'Profil',
    experience: 'Expérience professionnelle',
    education: 'Formation',
    skills: 'Compétences',
    languages: 'Langues',
    certifications: 'Certifications',
    projects: 'Projets',
    volunteering: 'Bénévolat',
    honors: 'Prix et distinctions',
    publications: 'Publications',
    courses: 'Cours',
    custom: 'Nouvelle section',
  },
}

export const PRESENT: Record<Lang, string> = { en: 'Present', fr: 'Aujourd’hui' }

const MONTHS: Record<Lang, string[]> = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  fr: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'],
}

// Any month spelling we may meet (full or short, English or French) → month index.
const MONTH_ALIASES: [RegExp, number][] = [
  [/^jan/, 0],
  [/^(feb|fév|fev)/, 1],
  [/^mar/, 2],
  [/^(apr|avr)/, 3],
  [/^(may|mai)/, 4],
  [/^(jun|juin)/, 5],
  [/^(jul|juil)/, 6],
  [/^(aug|aoû|aou)/, 7],
  [/^sep/, 8],
  [/^oct/, 9],
  [/^nov/, 10],
  [/^(dec|déc)/, 11],
]

/** Rewrites a date such as "févr. 2024", "February 2024" or "2024-02" in the target language. */
export function localizeDate(d: string, lang: Lang): string {
  const s = d.trim()
  const m = s.match(/^([^\d\s]+)\.?\s+((?:19|20)\d{2})$/)
  if (!m) return s
  const key = m[1].toLowerCase()
  const idx = MONTH_ALIASES.find(([re]) => re.test(key))?.[1]
  return idx === undefined ? s : `${MONTHS[lang][idx]} ${m[2]}`
}

const PROFICIENCY: [RegExp, Record<Lang, string>][] = [
  [/^(native|langue maternelle|natif|native or bilingual|bilingue)/i, { en: 'Native', fr: 'Langue maternelle' }],
  [/^(full professional|capacité professionnelle complète|courant)/i, { en: 'Full professional', fr: 'Courant' }],
  [/^(professional|professional working|capacité professionnelle)/i, { en: 'Professional', fr: 'Professionnel' }],
  [/^(limited|limited working|notions|capacité professionnelle limitée|intermédiaire)/i, { en: 'Limited working', fr: 'Intermédiaire' }],
  [/^(elementary|élémentaire|débutant)/i, { en: 'Elementary', fr: 'Notions' }],
]

const LANGUAGE_NAMES: Record<string, Record<Lang, string>> = {
  french: { en: 'French', fr: 'Français' },
  english: { en: 'English', fr: 'Anglais' },
  spanish: { en: 'Spanish', fr: 'Espagnol' },
  german: { en: 'German', fr: 'Allemand' },
  italian: { en: 'Italian', fr: 'Italien' },
  portuguese: { en: 'Portuguese', fr: 'Portugais' },
  japanese: { en: 'Japanese', fr: 'Japonais' },
  chinese: { en: 'Chinese', fr: 'Chinois' },
  mandarin: { en: 'Mandarin', fr: 'Mandarin' },
  arabic: { en: 'Arabic', fr: 'Arabe' },
  russian: { en: 'Russian', fr: 'Russe' },
  dutch: { en: 'Dutch', fr: 'Néerlandais' },
  korean: { en: 'Korean', fr: 'Coréen' },
  hindi: { en: 'Hindi', fr: 'Hindi' },
}

function localizeLanguageName(name: string, lang: Lang): string {
  const n = name.trim().toLowerCase()
  for (const v of Object.values(LANGUAGE_NAMES)) if (v.en.toLowerCase() === n || v.fr.toLowerCase() === n) return v[lang]
  return name
}

function localizeProficiency(p: string, lang: Lang): string {
  return PROFICIENCY.find(([re]) => re.test(p.trim()))?.[1][lang] ?? p
}

const ALL_TITLES = new Map<string, SectionKind>()
for (const lang of ['en', 'fr'] as Lang[])
  for (const [k, t] of Object.entries(SECTION_TITLES[lang])) ALL_TITLES.set(t.toLowerCase(), k as SectionKind)
// Common alternatives produced by imports.
for (const [t, k] of [
  ['résumé', 'summary'],
  ['expérience', 'experience'],
  ['honors & awards', 'honors'],
] as [string, SectionKind][])
  ALL_TITLES.set(t, k)

/**
 * Converts the fixed parts of a CV (section headings, dates, "Present",
 * language names and levels) to the target language. Free text is left to the
 * AI translation.
 */
export function localizeCV(cv: CV, lang: Lang): CV {
  const entry = (e: Entry): Entry => ({ ...e, start: localizeDate(e.start, lang), end: localizeDate(e.end, lang) })
  return {
    ...cv,
    settings: { ...cv.settings, language: lang },
    sections: cv.sections.map((s) => {
      const standard = ALL_TITLES.get(s.title.trim().toLowerCase()) === s.kind
      return {
        ...s,
        title: standard ? SECTION_TITLES[lang][s.kind] : s.title,
        entries: s.entries.map(entry),
        tags:
          s.kind === 'languages'
            ? s.tags.map((t) => ({ ...t, name: localizeLanguageName(t.name, lang), detail: localizeProficiency(t.detail, lang) }))
            : s.tags,
      }
    }),
  }
}

const FR_WORDS = new Set(
  'le la les des du de et à pour avec une un est sur dans en au aux ce cette ces qui que par sont été mon ma mes nous vous leur être afin également ainsi lors chez'.split(' '),
)
const EN_WORDS = new Set(
  'the and of to for with a an is on in by at from as that this these which are was were my our your their be been into while also using'.split(' '),
)

/** Rough language guess for a piece of text, by counting very common words. */
export function detectLang(text: string): Lang | null {
  const words = text.toLowerCase().match(/[a-zà-ÿ’']+/g) ?? []
  let fr = 0
  let en = 0
  for (const w of words) {
    const base = w.replace(/^(l|d|qu|j|n|s|c)['’]/, '')
    if (base !== w) fr++
    if (FR_WORDS.has(base)) fr++
    if (EN_WORDS.has(w)) en++
  }
  if (/[éèêàùçœ]/.test(text)) fr += 0.5
  if (fr + en < 2) return null
  return fr > en ? 'fr' : 'en'
}

export interface TextItem {
  id: string
  label: string
  text: string
}

/** Free-text fields of a CV that need translating, with a setter to write them back. */
export function textItems(cv: CV): TextItem[] {
  const items: TextItem[] = []
  if (cv.profile.headline.trim()) items.push({ id: 'headline', label: 'Headline', text: cv.profile.headline })
  for (const s of cv.sections) {
    if (s.text.trim()) items.push({ id: `${s.id}|text`, label: s.title, text: s.text })
    for (const e of s.entries) {
      if (e.title.trim()) items.push({ id: `${s.id}|${e.id}|title`, label: `${s.title}: title`, text: e.title })
      if (e.description.trim())
        items.push({ id: `${s.id}|${e.id}|description`, label: `${e.title || e.organization}`, text: e.description })
    }
    if (s.kind === 'skills' || s.kind === 'courses')
      for (const t of s.tags) if (t.name.trim()) items.push({ id: `${s.id}|${t.id}|tag`, label: s.title, text: t.name })
  }
  return items
}

export function applyTextItems(cv: CV, values: Record<string, string>): CV {
  const get = (id: string, fallback: string) => values[id] ?? fallback
  return {
    ...cv,
    profile: { ...cv.profile, headline: get('headline', cv.profile.headline) },
    sections: cv.sections.map((s) => ({
      ...s,
      text: get(`${s.id}|text`, s.text),
      entries: s.entries.map((e) => ({
        ...e,
        title: get(`${s.id}|${e.id}|title`, e.title),
        description: get(`${s.id}|${e.id}|description`, e.description),
      })),
      tags: s.tags.map((t) => ({ ...t, name: get(`${s.id}|${t.id}|tag`, t.name) })),
    })),
  }
}

/** Items whose text looks like it is in another language than the CV's. */
export function foreignItems(cv: CV, lang: Lang): TextItem[] {
  return textItems(cv).filter((i) => i.text.length > 25 && detectLang(i.text) && detectLang(i.text) !== lang)
}

/** The language most of the CV's text is written in. */
export function dominantLang(cv: CV): Lang {
  let fr = 0
  let en = 0
  for (const i of textItems(cv)) {
    const l = detectLang(i.text)
    if (l === 'fr') fr += i.text.length
    if (l === 'en') en += i.text.length
  }
  return fr > en ? 'fr' : 'en'
}
