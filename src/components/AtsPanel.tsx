import { useState } from 'react'
import type { CV, Profile, SectionKind } from '../types'
import { SECTION_TITLES } from '../lib/i18n'
import { newSection } from '../lib/model'
import type { FitInfo } from './Preview'
import { getTheme } from '../themes'

type Level = 'ok' | 'warn' | 'info'

/** A proposed fix: change the CV directly, ask for a value, or open the right place in the editor. */
export interface Fix {
  label: string
  /** One-click change to the CV. */
  apply?: (cv: CV) => CV
  /** Ask for a profile field inline (with a suggested value when we have one). */
  field?: { key: keyof Profile; placeholder: string; suggestion?: string }
  /** Open this item in the editor. */
  edit?: { sectionId?: string; entryId?: string; profile?: boolean }
  /** Shorten the oldest jobs until the CV fits. */
  trim?: boolean
  /** Open "Proofread all" (AI). */
  proofread?: boolean
}

interface Check {
  level: Level
  text: string
  fixes?: Fix[]
}

const PICTO = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu
const stripPicto = (t: string) => t.replace(PICTO, '').replace(/ {2,}/g, ' ').replace(/^ +| +$/gm, '')

/** Removes emojis and pictograms from every text of the CV. */
function removePictograms(cv: CV): CV {
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return stripPicto(v)
    if (Array.isArray(v)) return v.map(walk)
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'id' ? x : walk(x)]))
    return v
  }
  return { ...cv, profile: walk(cv.profile) as Profile, sections: walk(cv.sections) as CV['sections'] }
}

/** Shows the first hidden section of this kind, or adds a new one. */
function showOrAdd(cv: CV, kind: SectionKind): CV {
  const hidden = cv.sections.find((s) => s.kind === kind)
  if (hidden) return { ...cv, sections: cv.sections.map((s) => (s.id === hidden.id ? { ...s, hidden: false } : s)) }
  const s = newSection(kind)
  s.title = SECTION_TITLES[cv.settings.language ?? 'en'][kind]
  return { ...cv, sections: [...cv.sections, s] }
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

/** Checks that help the CV survive applicant tracking systems (ATS), each with a proposed fix. */
export function atsChecks(cv: CV, fit: FitInfo | null): Check[] {
  const out: Check[] = []
  const p = cv.profile
  const visible = cv.sections.filter((s) => !s.hidden)
  const lang = cv.settings.language ?? 'en'
  const titles = SECTION_TITLES[lang]
  const sidebar = getTheme(cv.settings.theme).layout === 'sidebar'
  const exp = visible.find((s) => s.kind === 'experience')
  const currentJob = exp?.entries.find((e) => !e.hidden && e.current) ?? exp?.entries.find((e) => !e.hidden)

  out.push({
    level: 'ok',
    text: sidebar
      ? 'Real selectable text, no images, tables or text boxes. Each column is exported as one block, never interleaved.'
      : 'Single-column layout in reading order, real selectable text, no images, tables or text boxes.',
  })

  const ask = (key: keyof Profile, placeholder: string, suggestion?: string): Fix[] => [
    { label: 'Add', field: { key, placeholder, suggestion } },
  ]
  if (!p.name.trim()) out.push({ level: 'warn', text: 'Add your full name.', fixes: ask('name', 'Firstname Lastname') })
  if (!p.email.trim())
    out.push({ level: 'warn', text: 'Add an email address: ATS use it to create your candidate record.', fixes: ask('email', 'name@example.com') })
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email.trim()))
    out.push({
      level: 'warn',
      text: `"${p.email}" does not look like a valid email address.`,
      fixes: ask('email', 'name@example.com', p.email.trim().replace(/\s+/g, '')),
    })
  if (!p.phone.trim()) out.push({ level: 'warn', text: 'Add a phone number.', fixes: ask('phone', '+1 555 123 4567') })
  if (!p.location.trim())
    out.push({ level: 'info', text: 'Add a location (city, country): many searches filter by location.', fixes: ask('location', 'City, Country') })
  if (!p.headline.trim())
    out.push({
      level: 'info',
      text: 'Add a headline with your target job title: it is matched against job titles.',
      fixes: ask('headline', 'Senior Software Engineer', currentJob?.title),
    })

  // Several skills sections are skill groups ("Data", "Cloud and DevOps"): ATS read them as skills.
  const skillGroups = visible.filter((s) => s.kind === 'skills').length > 1
  for (const s of visible) {
    if (s.kind === 'custom' || (s.kind === 'skills' && skillGroups)) continue
    if (!STANDARD_HEADINGS.has(s.title.trim().toLowerCase()))
      out.push({
        level: 'warn',
        text: `Heading "${s.title}" is non-standard. ATS look for headings like "${titles[s.kind]}".`,
        fixes: [
          {
            label: `Rename to "${titles[s.kind]}"`,
            apply: (c) => ({ ...c, sections: c.sections.map((x) => (x.id === s.id ? { ...x, title: titles[s.kind] } : x)) }),
          },
        ],
      })
  }

  const kinds = new Set(visible.map((s) => s.kind))
  const missing = (kind: SectionKind, level: Level, text: string) => {
    if (kinds.has(kind)) return
    const hidden = cv.sections.some((s) => s.kind === kind)
    out.push({ level, text, fixes: [{ label: hidden ? `Show ${titles[kind]}` : `Add ${titles[kind]}`, apply: (c) => showOrAdd(c, kind) }] })
  }
  missing('experience', 'warn', 'No visible Experience section.')
  missing('education', 'info', 'No visible Education section.')
  missing('skills', 'warn', 'No visible Skills section: skills are the main keywords ATS match on.')

  for (const s of visible.filter((s) => s.layout === 'entries' && s.kind === 'experience')) {
    for (const e of s.entries.filter((e) => !e.hidden)) {
      const edit = { label: 'Edit this job', edit: { sectionId: s.id, entryId: e.id } }
      if (!e.start)
        out.push({ level: 'warn', text: `"${e.title || e.organization}" has no start date: ATS compute experience from dates.`, fixes: [edit] })
      if (!e.title || !e.organization)
        out.push({
          level: 'warn',
          text: `"${e.title || e.organization || 'An experience item'}" is missing its ${e.title ? 'company' : 'job title'}.`,
          fixes: [edit],
        })
    }
  }

  const allText = JSON.stringify(visible) + p.headline + p.name
  if (/\p{Extended_Pictographic}/u.test(allText))
    out.push({
      level: 'warn',
      text: 'Emojis or pictograms found: ATS often turn them into garbage characters.',
      fixes: [{ label: 'Remove them', apply: removePictograms }],
    })

  if (fit?.overflow) {
    const fixes: Fix[] = [{ label: 'Shorten oldest jobs', trim: true }]
    if (cv.settings.maxPages < 4)
      fixes.push({
        label: `Allow ${cv.settings.maxPages + 1} pages`,
        apply: (c) => ({ ...c, settings: { ...c.settings, maxPages: c.settings.maxPages + 1 } }),
      })
    out.push({ level: 'warn', text: 'Content does not fit the page limit.', fixes })
  }

  if (sidebar)
    out.push({
      level: 'info',
      text: 'Two-column style: modern ATS read it well (left column, then right). For very old systems or forms that ask for a plain CV, a single-column style is the safest.',
      fixes: [{ label: 'Switch to single column', apply: (c) => ({ ...c, settings: { ...c.settings, theme: 'classic' } }) }],
    })
  out.push({
    level: 'info',
    text: 'Spelling, grammar or tense mistakes can stop keywords from matching and put recruiters off.',
    fixes: [{ label: 'Proofread all', proofread: true }],
  })
  out.push({
    level: 'info',
    text: 'Tip: reuse the exact words from the job ad (job title, skills, tools) where they truly apply to you.',
  })
  return out
}

interface PanelProps {
  cv: CV
  fit: FitInfo | null
  update: (fn: (cv: CV) => CV) => void
  onEdit: (target: NonNullable<Fix['edit']>) => void
  onTrim: () => void
  onProofread?: () => void
}

export function AtsPanel({ cv, fit, update, onEdit, onTrim, onProofread }: PanelProps) {
  const checks = atsChecks(cv, fit)
  const warnings = checks.filter((c) => c.level === 'warn').length
  const oneClick = checks.flatMap((c) => (c.level === 'warn' ? (c.fixes ?? []) : [])).filter((f) => f.apply && !f.label.startsWith('Allow'))
  return (
    <div className="ats">
      <p className="ats-score">
        {warnings === 0 ? '✓ No ATS issues found.' : `${warnings} thing${warnings > 1 ? 's' : ''} to fix for screening software.`}
        {oneClick.length > 1 && (
          <button type="button" className="chip ats-fixall" onClick={() => update((c) => oneClick.reduce((acc, f) => f.apply!(acc), c))}>
            Apply {oneClick.length} quick fixes
          </button>
        )}
      </p>
      <ul>
        {checks.map((c, i) => (
          <li key={i} className={`ats-${c.level}`}>
            <span className="ats-icon">{c.level === 'ok' ? '✓' : c.level === 'warn' ? '!' : 'i'}</span>
            <div className="ats-body">
              <div>{c.text}</div>
              {c.fixes && (
                <div className="ats-fixes">
                  {c.fixes.filter((f) => !f.proofread || onProofread).map((f) =>
                    f.field ? (
                      <FieldFix key={f.label} fix={f} onSave={(v) => update((x) => ({ ...x, profile: { ...x.profile, [f.field!.key]: v } }))} />
                    ) : (
                      <button
                        key={f.label}
                        type="button"
                        className="chip"
                        onClick={() => (f.apply ? update(f.apply) : f.edit ? onEdit(f.edit) : f.trim ? onTrim() : onProofread?.())}
                      >
                        {f.label}
                      </button>
                    ),
                  )}
                </div>
              )}
            </div>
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

function FieldFix({ fix, onSave }: { fix: Fix; onSave: (v: string) => void }) {
  const [value, setValue] = useState(fix.field!.suggestion ?? '')
  const save = () => value.trim() && onSave(value.trim())
  return (
    <form
      className="ats-field"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <input value={value} placeholder={fix.field!.placeholder} onChange={(e) => setValue(e.target.value)} />
      <button type="submit" className="chip" disabled={!value.trim()}>
        {fix.field!.suggestion ? 'Use this' : 'Add'}
      </button>
    </form>
  )
}
