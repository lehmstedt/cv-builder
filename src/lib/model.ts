import type { CV, Entry, Section, SectionKind, SectionLayout, Tag } from '../types'

let counter = 0
export function uid(prefix = 'id'): string {
  counter += 1
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

/** Stable id derived from content, so a re-import of the same LinkedIn data maps onto the same items. */
export function stableId(prefix: string, ...parts: string[]): string {
  const s = parts.map((p) => p.trim().toLowerCase()).join('|')
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return `${prefix}_${(h >>> 0).toString(36)}`
}

export const SECTION_DEFAULTS: Record<SectionKind, { title: string; layout: SectionLayout }> = {
  summary: { title: 'Summary', layout: 'text' },
  experience: { title: 'Experience', layout: 'entries' },
  education: { title: 'Education', layout: 'entries' },
  skills: { title: 'Skills', layout: 'tags' },
  languages: { title: 'Languages', layout: 'tags' },
  certifications: { title: 'Certifications', layout: 'entries' },
  projects: { title: 'Projects', layout: 'entries' },
  volunteering: { title: 'Volunteering', layout: 'entries' },
  honors: { title: 'Honors & Awards', layout: 'entries' },
  publications: { title: 'Publications', layout: 'entries' },
  courses: { title: 'Courses', layout: 'tags' },
  custom: { title: 'New section', layout: 'entries' },
}

/** Default order: what recruiters read first goes first. */
export const SECTION_ORDER: SectionKind[] = [
  'summary',
  'experience',
  'education',
  'skills',
  'languages',
  'certifications',
  'projects',
  'publications',
  'honors',
  'volunteering',
  'courses',
  'custom',
]

export function newSection(kind: SectionKind, id?: string): Section {
  const d = SECTION_DEFAULTS[kind]
  return { id: id ?? uid('sec'), kind, title: d.title, layout: d.layout, hidden: false, text: '', entries: [], tags: [] }
}

export function newEntry(partial: Partial<Entry> = {}): Entry {
  return {
    id: uid('ent'),
    title: '',
    organization: '',
    location: '',
    start: '',
    end: '',
    current: false,
    description: '',
    url: '',
    hidden: false,
    ...partial,
  }
}

export function newTag(partial: Partial<Tag> = {}): Tag {
  return { id: uid('tag'), name: '', detail: '', hidden: false, ...partial }
}

const BULLET_RE = /^\s*(?:[-*•▪◦·–—►✓✔]|\d+[.)])\s+/

/** Splits a description into display lines; bullet markers are stripped and flagged. */
export function descriptionLines(text: string): { bullet: boolean; text: string }[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .map((l) => (BULLET_RE.test(l) ? { bullet: true, text: l.replace(BULLET_RE, '') } : { bullet: false, text: l }))
}

/**
 * Light, deterministic clean-up of imported text: normalises whitespace,
 * bullet markers and removes blank-line padding that wastes space.
 */
export function tidyText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t ]+/g, ' ')
    .split('\n')
    .map((l) => l.trim())
    .map((l) => (BULLET_RE.test(l) ? `- ${l.replace(BULLET_RE, '')}` : l))
    .join('\n')
    .replace(/\n{2,}/g, '\n')
    .trim()
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/** Parses LinkedIn-style dates ("Jan 2020", "2020", "2020-01", "01/2020") to a sortable number. */
export function dateValue(d: string): number {
  const s = d.trim().toLowerCase()
  if (!s) return 0
  const year = s.match(/(19|20)\d{2}/)
  if (!year) return 0
  let month = 0
  const named = MONTHS.findIndex((m) => s.includes(m))
  if (named >= 0) month = named + 1
  else {
    const num = s.match(/(?:^|[-/.])(\d{1,2})(?:[-/.]|$)/)
    if (num) month = Math.min(12, parseInt(num[1], 10))
  }
  return parseInt(year[0], 10) * 100 + month
}

export function formatRange(e: Pick<Entry, 'start' | 'end' | 'current'>, lang: 'en' | 'fr' = 'en'): string {
  const end = e.current ? (lang === 'fr' ? 'Aujourd’hui' : 'Present') : e.end
  if (e.start && end) return e.start === end ? e.start : `${e.start} – ${end}`
  return e.start || end || ''
}

export function cloneCV(cv: CV): CV {
  return JSON.parse(JSON.stringify(cv)) as CV
}

export function findSection(cv: CV, kind: SectionKind): Section | undefined {
  return cv.sections.find((s) => s.kind === kind)
}
