import type { ReactNode } from 'react'
import type { CV, Entry, Section } from '../types'
import { descriptionLines, formatRange } from '../lib/model'

export interface CvBlock {
  key: string
  keepWithNext: boolean
  /** Editor target when the block is clicked in the preview. */
  target?: { sectionId?: string; entryId?: string; profile?: boolean }
  node: ReactNode
}

/**
 * Flattens the CV into small, unbreakable blocks in reading order. Pages are
 * built from these blocks both on screen and in the PDF, so what you see is
 * exactly what gets exported. Long job descriptions are split line by line so
 * a page break never leaves a big empty gap.
 */
export function buildBlocks(cv: CV): CvBlock[] {
  const blocks: CvBlock[] = [headerBlock(cv)]
  const lang = cv.settings.language ?? 'en'
  for (const s of cv.sections) {
    if (s.hidden) continue
    const content = sectionBlocks(s, lang)
    if (content.length === 0) continue
    blocks.push({
      key: `${s.id}:title`,
      keepWithNext: true,
      target: { sectionId: s.id },
      node: <h2 className="cv-h2">{s.title}</h2>,
    })
    blocks.push(...content)
  }
  return blocks
}

function headerBlock(cv: CV): CvBlock {
  const p = cv.profile
  const contact = [p.location, p.email, p.phone, p.linkedin, p.website].filter(Boolean)
  return {
    key: 'header',
    keepWithNext: false,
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

function sectionBlocks(s: Section, lang: 'en' | 'fr'): CvBlock[] {
  const target = { sectionId: s.id }
  if (s.layout === 'text') {
    return descriptionLines(s.text).map((l, i) => ({
      key: `${s.id}:t${i}`,
      keepWithNext: false,
      target,
      node: <Line bullet={l.bullet} text={l.text} />,
    }))
  }
  if (s.layout === 'tags') {
    const tags = s.tags.filter((t) => !t.hidden && t.name.trim())
    if (!tags.length) return []
    return [
      {
        key: `${s.id}:tags`,
        keepWithNext: false,
        target,
        node: (
          <p className="cv-tags">
            {tags.map((t, i) => (
              <span key={t.id} className="cv-tag">
                {t.name}
                {t.detail && <span className="cv-tag-detail"> ({t.detail})</span>}
                {i < tags.length - 1 && <span className="cv-sep"> · </span>}
              </span>
            ))}
          </p>
        ),
      },
    ]
  }
  const out: CvBlock[] = []
  for (const e of s.entries) {
    if (e.hidden) continue
    const lines = descriptionLines(e.description)
    const t = { sectionId: s.id, entryId: e.id }
    out.push({
      key: `${e.id}:head`,
      keepWithNext: false,
      target: t,
      node: (
        <div className="cv-entry">
          <EntryHead e={e} lang={lang} />
          {lines[0] && <Line bullet={lines[0].bullet} text={lines[0].text} />}
        </div>
      ),
    })
    lines.slice(1).forEach((l, i) =>
      out.push({ key: `${e.id}:l${i}`, keepWithNext: false, target: t, node: <Line bullet={l.bullet} text={l.text} /> }),
    )
  }
  return out
}

function EntryHead({ e, lang }: { e: Entry; lang: 'en' | 'fr' }) {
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

function Line({ bullet, text }: { bullet: boolean; text: string }) {
  return bullet ? (
    <div className="cv-bullet">
      <span className="cv-bullet-mark">•</span>
      <span>{text}</span>
    </div>
  ) : (
    <p className="cv-p">{text}</p>
  )
}
