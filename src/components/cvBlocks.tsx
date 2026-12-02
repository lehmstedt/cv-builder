import type { ReactNode } from 'react'
import type { CV, Entry, Section, SectionKind } from '../types'
import { descriptionLines, formatRange } from '../lib/model'

type Lang = 'en' | 'fr'

export type Area = 'header' | 'side' | 'main'

export interface CvBlock {
  key: string
  keepWithNext: boolean
  /** Where the block goes in a two-column (sidebar) layout. Single-column layouts ignore it. */
  area: Area
  /** Editor target when the block is clicked in the preview. */
  target?: { sectionId?: string; entryId?: string; profile?: boolean }
  node: ReactNode
}

export type DocLayout = 'single' | 'sidebar'

/** Sections that go to the sidebar in the two-column layout. */
const SIDE_KINDS: SectionKind[] = ['summary', 'skills', 'education', 'languages', 'certifications', 'courses']

const EARLIER: Record<Lang, string> = { en: 'Earlier experience', fr: 'Expériences antérieures' }
const CONTACT: Record<Lang, string> = { en: 'Contact', fr: 'Coordonnées' }

/**
 * Flattens the CV into small, unbreakable blocks in reading order. Pages are
 * built from these blocks both on screen and in the PDF, so what you see is
 * exactly what gets exported. Long job descriptions are split line by line so
 * a page break never leaves a big empty gap.
 */
export function buildBlocks(cv: CV, layout: DocLayout = 'single'): CvBlock[] {
  const lang = cv.settings.language ?? 'en'
  const sidebar = layout === 'sidebar'
  const blocks: CvBlock[] = [headerBlock(cv, !sidebar)]
  if (sidebar) blocks.push(...contactBlocks(cv, lang))
  for (const s of cv.sections) {
    if (s.hidden) continue
    const area: Area = sidebar && SIDE_KINDS.includes(s.kind) ? 'side' : 'main'
    const content = sectionBlocks(s, lang, sidebar, area)
    if (content.length === 0) continue
    blocks.push({
      key: `${s.id}:title`,
      keepWithNext: true,
      area,
      target: { sectionId: s.id },
      node: <h2 className="cv-h2">{s.title}</h2>,
    })
    blocks.push(...content)
  }
  return blocks
}

function contactItems(cv: CV) {
  const p = cv.profile
  return [p.location, p.email, p.phone, p.linkedin, p.website].filter(Boolean)
}

function headerBlock(cv: CV, withContact: boolean): CvBlock {
  const p = cv.profile
  const contact = withContact ? contactItems(cv) : []
  return {
    key: 'header',
    keepWithNext: false,
    area: 'header',
    target: { profile: true },
    node: (
      <header className="cv-header">
        <h1 className="cv-name">{p.name || 'Your Name'}</h1>
        {p.headline && <div className="cv-headline">{p.headline}</div>}
        {contact.length > 0 && (
          <div className="cv-contact">
            {contact.map((c, i) => (
              <span key={i}>
                {i > 0 && <span className="cv-sep"> | </span>}
                {c}
              </span>
            ))}
          </div>
        )}
      </header>
    ),
  }
}

function contactBlocks(cv: CV, lang: Lang): CvBlock[] {
  const items = contactItems(cv)
  if (!items.length) return []
  return [
    { key: 'contact:title', keepWithNext: true, area: 'side', target: { profile: true }, node: <h2 className="cv-h2">{CONTACT[lang]}</h2> },
    {
      key: 'contact',
      keepWithNext: false,
      area: 'side',
      target: { profile: true },
      node: (
        <div className="cv-contact-list">
          {items.map((c, i) => (
            <p key={i}>{c}</p>
          ))}
        </div>
      ),
    },
  ]
}

function sectionBlocks(s: Section, lang: Lang, sidebar: boolean, area: Area): CvBlock[] {
  const target = { sectionId: s.id }
  if (s.layout === 'text') {
    return descriptionLines(s.text).map((l, i) => ({
      key: `${s.id}:t${i}`,
      keepWithNext: false,
      area,
      target,
      node: <Line bullet={l.bullet} text={l.text} />,
    }))
  }
  if (s.layout === 'tags') {
    const tags = s.tags.filter((t) => !t.hidden && t.name.trim())
    if (!tags.length) return []
    const sep = area === 'side' ? (s.kind === 'languages' ? null : ', ') : ' · '
    return [
      {
        key: `${s.id}:tags`,
        keepWithNext: false,
        area,
        target,
        node:
          sep === null ? (
            <div className="cv-tags cv-tags-list">
              {tags.map((t) => (
                <p key={t.id} className="cv-tag">
                  {t.name}
                  {t.detail && <span className="cv-tag-detail"> ({t.detail})</span>}
                </p>
              ))}
            </div>
          ) : (
            <p className="cv-tags">
              {tags.map((t, i) => (
                <span key={t.id} className="cv-tag">
                  {t.name}
                  {t.detail && <span className="cv-tag-detail"> ({t.detail})</span>}
                  {i < tags.length - 1 && <span className="cv-sep">{sep}</span>}
                </span>
              ))}
            </p>
          ),
      },
    ]
  }

  const out: CvBlock[] = []
  const visible = s.entries.filter((e) => !e.hidden)

  if (area === 'side') {
    // Compact sidebar entries: organisation, then title and dates.
    for (const e of visible) {
      const range = formatRange(e, lang)
      out.push({
        key: `${e.id}:side`,
        keepWithNext: false,
        area,
        target: { sectionId: s.id, entryId: e.id },
        node: (
          <div className="cv-entry cv-entry-side">
            <p className="cv-entry-org-strong">{e.organization || e.title}</p>
            <p>{[e.organization ? e.title : '', range].filter(Boolean).join(', ')}</p>
            {e.description && <p className="cv-entry-side-desc">{e.description.replace(/\n/g, ' ')}</p>}
          </div>
        ),
      })
    }
    return out
  }

  const full = visible.filter((e) => !e.compact)
  const compact = visible.filter((e) => e.compact)
  // Consecutive roles at the same company are grouped under one company line.
  const groups: Entry[][] = []
  for (const e of full) {
    const last = groups[groups.length - 1]
    if (last && e.organization.trim() && last[0].organization.trim().toLowerCase() === e.organization.trim().toLowerCase())
      last.push(e)
    else groups.push([e])
  }
  const stackedAlways = sidebar

  for (const g of groups) {
    const stacked = g.length > 1 || (stackedAlways && !!g[0].organization)
    g.forEach((e, k) => {
      const lines = descriptionLines(e.description)
      const t = { sectionId: s.id, entryId: e.id }
      out.push({
        key: `${e.id}:head`,
        keepWithNext: false,
        area,
        target: t,
        node: (
          <div className={`cv-entry ${stacked && k > 0 ? 'cv-entry-next-role' : ''}`}>
            {stacked && k === 0 && <CompanyHead e={e} />}
            {stacked ? <RoleHead e={e} lang={lang} /> : <EntryHead e={e} lang={lang} />}
            {lines[0] && <Line bullet={lines[0].bullet} text={lines[0].text} intro />}
          </div>
        ),
      })
      lines.slice(1).forEach((l, i) =>
        out.push({
          key: `${e.id}:l${i}`,
          keepWithNext: false,
          area,
          target: t,
          node: <Line bullet={l.bullet} text={l.text} />,
        }),
      )
    })
  }

  if (compact.length) {
    out.push({
      key: `${s.id}:earlier`,
      keepWithNext: true,
      area,
      target: { sectionId: s.id },
      node: <h2 className="cv-h2 cv-h2-earlier">{s.kind === 'experience' ? EARLIER[lang] : s.title}</h2>,
    })
    for (const e of compact) {
      const range = formatRange(e, lang)
      const desc = descriptionLines(e.description)
        .map((l) => l.text.replace(/[.;]?$/, '.'))
        .join(' ')
      out.push({
        key: `${e.id}:compact`,
        keepWithNext: false,
        area,
        target: { sectionId: s.id, entryId: e.id },
        node: (
          <p className="cv-compact">
            {e.organization && <b>{e.organization}</b>}
            {e.organization && e.title && <span className="cv-sep"> · </span>}
            {e.title && <i>{e.title}</i>}
            {range && <span className="cv-compact-date"> ({range})</span>}
            {desc && <span>. {desc}</span>}
          </p>
        ),
      })
    }
  }
  return out
}

function EntryHead({ e, lang }: { e: Entry; lang: Lang }) {
  const range = formatRange(e, lang)
  const main = e.title || e.organization
  const sub = e.title ? e.organization : ''
  return (
    <div className="cv-entry-head">
      <div className="cv-entry-what">
        <span className="cv-entry-title">{main}</span>
        {sub && (
          <>
            <span className="cv-sep">, </span>
            <span className="cv-entry-org">{sub}</span>
          </>
        )}
        {e.location && (
          <>
            <span className="cv-sep">, </span>
            <span className="cv-entry-loc">{e.location}</span>
          </>
        )}
      </div>
      {range && <div className="cv-entry-date">{range}</div>}
    </div>
  )
}

/** "Company · City" line above one or more roles. */
function CompanyHead({ e }: { e: Entry }) {
  const city = e.location.split(',')[0].trim()
  return (
    <div className="cv-company">
      <span className="cv-company-name">{e.organization}</span>
      {city && (
        <>
          <span className="cv-sep"> · </span>
          <span className="cv-entry-loc">{city}</span>
        </>
      )}
    </div>
  )
}

function RoleHead({ e, lang }: { e: Entry; lang: Lang }) {
  const range = formatRange(e, lang)
  return (
    <div className="cv-role">
      <span className="cv-role-title">{e.title}</span>
      {range && <span className="cv-role-date"> ({range})</span>}
    </div>
  )
}

const LABEL_RE = /^([^:\s][^:]{0,24}):\s+(.+)$/

function Line({ bullet, text, intro }: { bullet: boolean; text: string; intro?: boolean }) {
  if (bullet)
    return (
      <div className="cv-bullet">
        <span className="cv-bullet-mark">•</span>
        <span>{text}</span>
      </div>
    )
  // "Stack: React, .NET" → bold label
  const m = text.match(LABEL_RE)
  if (m && m[1].split(/\s+/).length <= 3)
    return (
      <p className="cv-p cv-labeled">
        <b>{m[1]}:</b> {m[2]}
      </p>
    )
  return <p className={`cv-p ${intro ? 'cv-intro' : ''}`}>{text}</p>
}
