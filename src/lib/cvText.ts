import type { CV, Entry, Profile, Section, Tag } from '../types'
import { newEntry, newSection, newTag } from './model'
import { PRESENT } from './i18n'

/**
 * Plain-text round trip for the CV wording. The app owns structure and style;
 * this text carries only the words, with {#id} markers so edits made in a
 * Claude chat can be pasted back onto the right items.
 */

const HEADER = `<!-- CV text from CV builder. Edit the wording freely, then paste the whole text back into the app.
Keep the {#...} markers and the "Label:" lines. Lines starting with "- " are bullets.
Order, layout and style are handled by the app. Hidden items are not included. -->`

const PROFILE_KEYS: [keyof Profile, string][] = [
  ['headline', 'Headline'],
  ['location', 'Location'],
  ['email', 'Email'],
  ['phone', 'Phone'],
  ['linkedin', 'LinkedIn'],
  ['website', 'Website'],
]
const ENTRY_KEYS: [keyof Entry, string][] = [
  ['organization', 'Organization'],
  ['location', 'Location'],
  ['start', 'Start'],
  ['end', 'End'],
  ['url', 'Link'],
]

const tagLine = (t: Tag) => `- ${t.name}${t.detail ? ` (${t.detail})` : ''}`

export function cvToText(cv: CV): string {
  const lang = cv.settings.language ?? 'en'
  const out = [HEADER, '', `# ${cv.profile.name}`]
  for (const [k, label] of PROFILE_KEYS) out.push(`${label}: ${cv.profile[k]}`)
  for (const s of cv.sections.filter((s) => !s.hidden)) {
    out.push('', `## ${s.title} {#${s.id}}`)
    if (s.layout === 'text') out.push(s.text.trim())
    else if (s.layout === 'tags') out.push(...s.tags.filter((t) => !t.hidden).map(tagLine))
    else
      for (const e of s.entries.filter((e) => !e.hidden)) {
        out.push('', `### ${e.title} {#${e.id}}`)
        for (const [k, label] of ENTRY_KEYS) {
          const v = k === 'end' && e.current ? PRESENT[lang] : String(e[k] ?? '')
          if (v || k !== 'url') out.push(`${label}: ${v}`)
        }
        if (e.description.trim()) out.push('', e.description.trim())
      }
  }
  return out.join('\n') + '\n'
}

const HEADING = /^(#{1,3})\s+(.*?)\s*(?:\{#([\w-]+)\})?\s*$/
const isPresent = (v: string) => /^(present|current|now|aujourd[’']hui|en cours|actuel)$/i.test(v.trim())

export interface TextApplyResult {
  cv: CV
  changes: number
}

/** Applies edited text back onto the CV. Items missing from the text are left as they are. */
export function applyCvText(cv: CV, raw: string): TextApplyResult {
  const text = raw
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^\s*```[a-z]*\s*$/gim, '')
    .replace(/\r/g, '')
  const lines = text.split('\n')
  if (!lines.some((l) => /^##\s/.test(l))) throw new Error('This does not look like CV text from the app: no "## Section" headings found.')

  // Split into blocks: profile (# Name) and sections (## Title {#id}) with their entries (###).
  interface EntryBlock { title: string; id?: string; lines: string[] }
  interface SectionBlock { title: string; id?: string; lines: string[]; entries: EntryBlock[] }
  let name: string | null = null
  const profileLines: string[] = []
  const sections: SectionBlock[] = []
  for (const line of lines) {
    const m = line.match(HEADING)
    if (m && m[1] === '#') name = m[2]
    else if (m && m[1] === '##') sections.push({ title: m[2], id: m[3], lines: [], entries: [] })
    else if (m && m[1] === '###' && sections.length) sections[sections.length - 1].entries.push({ title: m[2], id: m[3], lines: [] })
    else {
      const s = sections[sections.length - 1]
      if (!s) profileLines.push(line)
      else (s.entries.length ? s.entries[s.entries.length - 1].lines : s.lines).push(line)
    }
  }

  const fields = (ls: string[], keys: [string, string][]) => {
    const found: Record<string, string> = {}
    let i = 0
    while (i < ls.length && !ls[i].trim()) i++
    for (; i < ls.length; i++) {
      const m = ls[i].match(/^([\w ]+):\s*(.*)$/)
      const key = m && keys.find(([, label]) => label.toLowerCase() === m[1].trim().toLowerCase())
      if (!key) break
      found[key[0]] = m![2].trim()
    }
    return { found, rest: ls.slice(i).join('\n').trim() }
  }

  const profile = { ...cv.profile }
  if (name !== null) profile.name = name
  Object.assign(profile, fields(profileLines, PROFILE_KEYS).found)

  const byId = new Map(cv.sections.map((s) => [s.id, s]))
  const updated = new Map<string, Section>()
  const added: Section[] = []
  for (const b of sections) {
    const old = b.id ? byId.get(b.id) : undefined
    const s: Section = old ? { ...old, title: b.title || old.title } : { ...newSection('custom'), title: b.title }
    const body = b.lines.join('\n').trim()
    if (s.layout === 'text') s.text = body
    else if (s.layout === 'tags') {
      const pool = [...s.tags]
      const tags = body
        .split('\n')
        .map((l) => l.replace(/^\s*[-•*]\s*/, '').trim())
        .filter(Boolean)
        .map((l) => {
          const m = l.match(/^(.*?)\s*\(([^()]*)\)\s*$/)
          const [name, detail] = m ? [m[1], m[2]] : [l, '']
          const i = pool.findIndex((t) => !t.hidden && t.name.toLowerCase() === name.toLowerCase())
          const prev = i >= 0 ? pool.splice(i, 1)[0] : null
          return prev ? { ...prev, name, detail } : newTag({ name, detail })
        })
      s.tags = [...tags, ...pool.filter((t) => t.hidden)]
    } else {
      const entries = [...s.entries]
      for (const eb of b.entries) {
        const { found, rest } = fields(eb.lines, ENTRY_KEYS)
        const i = eb.id ? entries.findIndex((e) => e.id === eb.id) : -1
        const e: Entry = i >= 0 ? { ...entries[i] } : newEntry()
        e.title = eb.title
        Object.assign(e, found)
        if ('end' in found) {
          e.current = isPresent(found.end)
          if (e.current) e.end = ''
        }
        e.description = rest
        if (i >= 0) entries[i] = e
        else entries.push(e)
      }
      s.entries = entries
    }
    if (old) updated.set(old.id, s)
    else added.push(s)
  }

  const next: CV = { ...cv, profile, sections: [...cv.sections.map((s) => updated.get(s.id) ?? s), ...added] }
  return { cv: next, changes: countChanges(cv, next) }
}

function countChanges(a: CV, b: CV): number {
  const flat = (cv: CV) => {
    const m = new Map<string, string>()
    for (const [k, v] of Object.entries(cv.profile)) m.set(`p.${k}`, String(v))
    for (const s of cv.sections) {
      m.set(`${s.id}.title`, s.title)
      m.set(`${s.id}.text`, s.text)
      m.set(`${s.id}.tags`, JSON.stringify(s.tags.map((t) => [t.name, t.detail])))
      for (const e of s.entries) m.set(e.id, JSON.stringify({ ...e, id: undefined }))
    }
    return m
  }
  const fa = flat(a)
  const fb = flat(b)
  let n = 0
  for (const [k, v] of fb) if (fa.get(k) !== v) n++
  return n
}
