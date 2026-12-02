import type { CV } from '../types'
import { SECTION_TITLES } from '../lib/i18n'
import type { FitInfo } from './Preview'
import { getTheme } from '../themes'

type Level = 'ok' | 'warn' | 'info'
interface Check {
  level: Level
  text: string
}

const STANDARD_HEADINGS = new Set(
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

/** Checks that help the CV survive applicant tracking systems (ATS) used by recruiters. */
export function atsChecks(cv: CV, fit: FitInfo | null): Check[] {
  const out: Check[] = []
  const p = cv.profile
  const visible = cv.sections.filter((s) => !s.hidden)
  const titles = SECTION_TITLES[cv.settings.language ?? 'en']

  out.push({
    level: 'ok',
    text: 'Single-column layout in reading order, real selectable text, no images, tables or text boxes.',
  })

  if (!p.name.trim()) out.push({ level: 'warn', text: 'Add your full name.' })
  if (!p.email.trim()) out.push({ level: 'warn', text: 'Add an email address: ATS use it to create your candidate record.' })
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email.trim()))
    out.push({ level: 'warn', text: `"${p.email}" does not look like a valid email address.` })
  if (!p.phone.trim()) out.push({ level: 'warn', text: 'Add a phone number.' })
  if (!p.location.trim()) out.push({ level: 'info', text: 'Add a location (city, country): many searches filter by location.' })
  if (!p.headline.trim()) out.push({ level: 'info', text: 'Add a headline with your target job title: it is matched against job titles.' })

  for (const s of visible) {
    if (!STANDARD_HEADINGS.has(s.title.trim().toLowerCase()))
      out.push({
        level: 'warn',
        text: `Heading "${s.title}" is non-standard. ATS look for headings like "${titles[s.kind]}".`,
      })
  }

  const kinds = new Set(visible.map((s) => s.kind))
  if (!kinds.has('experience')) out.push({ level: 'warn', text: 'No visible Experience section.' })
  if (!kinds.has('education')) out.push({ level: 'info', text: 'No visible Education section.' })
  if (!kinds.has('skills')) out.push({ level: 'warn', text: 'No visible Skills section: skills are the main keywords ATS match on.' })

  for (const s of visible.filter((s) => s.layout === 'entries')) {
    for (const e of s.entries.filter((e) => !e.hidden)) {
      if (s.kind === 'experience' && !e.start)
        out.push({ level: 'warn', text: `"${e.title || e.organization}" has no start date: ATS compute experience from dates.` })
      if (s.kind === 'experience' && (!e.title || !e.organization))
        out.push({ level: 'warn', text: `An experience item is missing its job title or company.` })
    }
  }

  const allText = JSON.stringify(visible) + p.headline
  if (/\p{Extended_Pictographic}/u.test(allText))
    out.push({ level: 'warn', text: 'Emojis or pictograms found: ATS often turn them into garbage characters.' })

  if (fit?.overflow)
    out.push({ level: 'warn', text: 'Content does not fit the page limit: hide or shorten some items, or allow one more page.' })

  if (getTheme(cv.settings.theme).layout === 'sidebar')
    out.push({
      level: 'info',
      text: 'Two-column style: the PDF text reads the left column first, then the right one, which modern ATS handle well. For very old systems or online forms that ask for a plain CV, a single-column style is the safest.',
    })
  out.push({
    level: 'info',
    text: 'Tip: reuse the exact words from the job ad (job title, skills, tools) where they truly apply to you.',
  })
  return out
}

export function AtsPanel({ cv, fit }: { cv: CV; fit: FitInfo | null }) {
  const checks = atsChecks(cv, fit)
  const warnings = checks.filter((c) => c.level === 'warn').length
  return (
    <div className="ats">
      <p className="ats-score">
        {warnings === 0 ? '✓ No ATS issues found.' : `${warnings} thing${warnings > 1 ? 's' : ''} to fix for screening software.`}
      </p>
      <ul>
        {checks.map((c, i) => (
          <li key={i} className={`ats-${c.level}`}>
            <span className="ats-icon">{c.level === 'ok' ? '✓' : c.level === 'warn' ? '!' : 'i'}</span>
            {c.text}
          </li>
        ))}
      </ul>
      <p className="hint">
        The exported PDF contains real text in the same order you read it, with standard fonts embedded, which is what parsers
        such as Workday, Greenhouse, Lever or Taleo read best. Also export a file name like "Firstname-Lastname-CV.pdf".
      </p>
    </div>
  )
}
