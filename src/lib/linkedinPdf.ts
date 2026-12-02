import type { CV, Entry, Section, Settings } from '../types'
import { SECTION_ORDER, newSection, newTag, stableId, tidyText } from './model'
import { DEFAULT_SETTINGS } from './linkedin'

/**
 * Import of LinkedIn's "More → Save to PDF" profile export.
 *
 * That PDF has a grey left sidebar (Contact, Top Skills, Languages,
 * Certifications, Honors…) and a main column (name, headline, location,
 * Summary, Experience, Education). We read the text with its position and
 * size, split the two columns, and rebuild the sections. Works for English and
 * French profiles.
 */

export interface PdfLine {
  text: string
  /** font size in pt */
  size: number
  x: number
  /** right edge */
  right: number
  /** baseline, from the bottom of the page */
  y: number
  page: number
  column: 'side' | 'main'
}

// ---------- 1. Text extraction (browser only) ----------

export async function extractPdfLines(file: File): Promise<PdfLine[]> {
  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise
  const lines: PdfLine[] = []
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p)
    const width = page.getViewport({ scale: 1 }).width
    const content = await page.getTextContent()
    const items = content.items
      .filter((i): i is typeof i & { str: string; transform: number[]; width: number } => 'str' in i && !!i.str.trim())
      .map((i) => ({
        str: i.str,
        x: i.transform[4],
        y: i.transform[5],
        size: Math.round(Math.hypot(i.transform[2], i.transform[3]) * 10) / 10,
        w: i.width,
      }))
    lines.push(...groupLines(items, p, width))
  }
  return lines
}

interface RawItem {
  str: string
  x: number
  y: number
  size: number
  w: number
}

/** Groups positioned text items into lines, per column. Exported for tests. */
export function groupLines(items: RawItem[], page: number, pageWidth: number): PdfLine[] {
  const sideLimit = pageWidth * 0.33
  const out: PdfLine[] = []
  for (const column of ['side', 'main'] as const) {
    const col = items
      .filter((i) => (i.x < sideLimit) === (column === 'side'))
      .sort((a, b) => b.y - a.y || a.x - b.x)
    let cur: RawItem[] = []
    const flush = () => {
      if (!cur.length) return
      cur.sort((a, b) => a.x - b.x)
      let text = ''
      let end = -Infinity
      for (const it of cur) {
        if (text && it.x - end > it.size * 0.15 && !text.endsWith(' ') && !it.str.startsWith(' ')) text += ' '
        text += it.str
        end = it.x + it.w
      }
      text = text.replace(/\s+/g, ' ').trim()
      if (text) out.push({ text, size: Math.max(...cur.map((c) => c.size)), x: cur[0].x, right: end, y: cur[0].y, page, column })
      cur = []
    }
    for (const it of col) {
      if (cur.length && Math.abs(cur[0].y - it.y) > Math.max(2, it.size * 0.4)) flush()
      cur.push(it)
    }
    flush()
  }
  // sidebar first, then main column, each in reading order
  return out.sort((a, b) => (a.column === b.column ? 0 : a.column === 'side' ? -1 : 1))
}

// ---------- 2. Parsing ----------

const HEADINGS: Record<string, string[]> = {
  contact: ['contact', 'coordonnées', 'kontakt', 'contacto'],
  skills: ['top skills', 'principales compétences', 'compétences', 'skills', 'top-kenntnisse', 'aptitudes principales'],
  languages: ['languages', 'langues', 'sprachen', 'idiomas'],
  certifications: ['certifications', 'licenses & certifications', 'licences et certifications', 'zertifikate', 'certificaciones'],
  honors: ['honors-awards', 'honors & awards', 'distinctions', 'prix et distinctions', 'auszeichnungen'],
  publications: ['publications', 'veröffentlichungen', 'publicaciones'],
  patents: ['patents', 'brevets'],
  summary: ['summary', 'résumé', 'about', 'infos', 'zusammenfassung', 'extracto', 'extrait'],
  experience: ['experience', 'expérience', 'berufserfahrung', 'experiencia'],
  education: ['education', 'formation', 'ausbildung', 'educación'],
  volunteering: ['volunteer experience', 'bénévolat', 'expérience de bénévolat'],
  projects: ['projects', 'projets'],
}

function headingKind(text: string): string | null {
  const t = text.trim().toLowerCase()
  for (const [k, names] of Object.entries(HEADINGS)) if (names.includes(t)) return k
  return null
}

const MONTHS_EN = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const MONTHS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const SHORT_FR = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
const PRESENT = /^(present|présent|aujourd[’']hui|today|heute|actualidad|la actualidad)$/i

const MONTH = `(?:${[...MONTHS_EN, ...MONTHS_FR].join('|')}|[a-zé]{3,5}\\.?)`
const DATE = `(?:${MONTH}\\s+)?(?:19|20)\\d{2}`
const RANGE_RE = new RegExp(
  `^(${DATE})\\s*[-–—]\\s*(${DATE}|present|présent|aujourd[’']hui|today|heute|actualidad|la actualidad)(?:\\s*\\((.*)\\))?$`,
  'i',
)
const SINGLE_RE = new RegExp(`^(${DATE})(?:\\s*\\((.*)\\))?$`, 'i')
const DURATION_RE = /^(\d+\s+(years?|yrs?|ans?|année?s?|jahre?|años?|months?|mois|monate?|mes(es)?)\s*)+$/i
const FOOTER_RE = /^(page|seite|página)\s+\d+\s+(of|sur|von|de)\s+\d+$/i

/** "January 2020" → "Jan 2020", "janvier 2020" → "janv. 2020" (shorter, saves space). */
export function shortDate(d: string): string {
  const s = d.trim()
  if (PRESENT.test(s)) return ''
  const m = s.match(/^([^\s\d]+)\s+(\d{4})$/)
  if (!m) return s
  const name = m[1].toLowerCase()
  const en = MONTHS_EN.indexOf(name)
  if (en >= 0) return `${m[1].slice(0, 3)} ${m[2]}`
  const fr = MONTHS_FR.indexOf(name)
  if (fr >= 0) return `${SHORT_FR[fr]} ${m[2]}`
  return s
}

function bodySize(lines: PdfLine[]): number {
  const counts = new Map<number, number>()
  for (const l of lines) counts.set(l.size, (counts.get(l.size) ?? 0) + l.text.length)
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 10
}

/**
 * Joins wrapped lines back into paragraphs/bullets: a new paragraph starts at
 * a bullet marker or after a blank line (a bigger vertical gap).
 */
function joinParagraphs(lines: PdfLine[]): string {
  const out: string[] = []
  const maxRight = Math.max(0, ...lines.map((l) => l.right))
  let prev: PdfLine | null = null
  for (const l of lines) {
    const isBullet = /^[•·\-*–▪◦►✓✔]\s/.test(l.text) || /^\d+[.)]\s/.test(l.text)
    const gap = prev && prev.page === l.page ? prev.y - l.y : 0
    const blankLine = gap > l.size * 2.4
    // A wrapped line runs to the right margin; a line that stops well before it ended on purpose.
    const prevEnded = !!prev && prev.right < maxRight - prev.size * 6
    if (!out.length || isBullet || blankLine || prevEnded) out.push(l.text)
    else out[out.length - 1] += ' ' + l.text
    prev = l
  }
  // LinkedIn's PDF uses an acute accent for apostrophes (d´une) and may split it at a line break.
  return tidyText(out.join('\n').replace(/\s*´\s*/g, '’'))
}

export function cvFromLinkedInPdfLines(all: PdfLine[], settings: Settings = DEFAULT_SETTINGS): CV {
  const lines = all.filter((l) => !FOOTER_RE.test(l.text))
  const main = lines.filter((l) => l.column === 'main')
  const side = lines.filter((l) => l.column === 'side')
  const body = bodySize(main)
  const isHeading = (l: PdfLine) => l.size >= body * 1.15 && headingKind(l.text) !== null

  // Split a column into { kind -> lines } by headings.
  const split = (col: PdfLine[]) => {
    const parts: { kind: string; lines: PdfLine[] }[] = [{ kind: 'header', lines: [] }]
    for (const l of col) {
      if (isHeading(l)) parts.push({ kind: headingKind(l.text)!, lines: [] })
      else parts[parts.length - 1].lines.push(l)
    }
    return parts
  }
  const sideParts = split(side)
  const mainParts = split(main)
  const get = (parts: typeof mainParts, kind: string) => parts.filter((p) => p.kind === kind).flatMap((p) => p.lines)

  // Header: name (largest), headline lines, location (last line).
  const header = get(mainParts, 'header')
  const nameLine = header.reduce<PdfLine | null>((a, b) => (!a || b.size > a.size ? b : a), null)
  const afterName = nameLine ? header.slice(header.indexOf(nameLine) + 1) : header
  const location = afterName.length > 1 ? afterName[afterName.length - 1].text : ''
  const headline = (afterName.length > 1 ? afterName.slice(0, -1) : afterName).map((l) => l.text).join(' ')

  // Contact (sidebar). Entries end with "(LinkedIn)", "(Mobile)", "(Personal)"... and may wrap.
  const contactText = get(sideParts, 'contact')
    .map((l) => l.text)
    .reduce<string[]>((acc, t) => {
      const prev = acc[acc.length - 1]
      const completeEmail = /@[^@\s]+\.[a-z]{2,}$/i.test(prev ?? '')
      if (prev !== undefined && !/\)$/.test(prev) && !completeEmail) acc[acc.length - 1] = prev + t
      else acc.push(t)
      return acc
    }, [])
  const email = contactText.find((t) => /@/.test(t))?.replace(/\s*\(.*\)$/, '') ?? ''
  const linkedin = contactText.find((t) => /linkedin\.com/i.test(t))?.replace(/\s*\(.*\)$/, '').replace(/^https?:\/\/(www\.)?/, '') ?? ''
  const phone =
    contactText.find((t) => /\((mobile|home|work|portable|domicile|travail|mobil)\)/i.test(t) || /^\+?[\d\s().-]{7,}$/.test(t))?.replace(/\s*\(.*\)$/, '') ?? ''
  const website =
    contactText.find((t) => !/linkedin\.com/i.test(t) && /\((personal|company|portfolio|blog|other|personnel|entreprise|autre|rss)\)/i.test(t))?.replace(/\s*\(.*\)$/, '') ?? ''

  const sections: Section[] = []
  const push = (s: Section) => {
    if (s.text || s.entries.length || s.tags.length) sections.push(s)
  }

  const summary = newSection('summary', 'sec_summary')
  summary.text = joinParagraphs(get(mainParts, 'summary'))
  push(summary)

  const exp = newSection('experience', 'sec_experience')
  exp.entries = parseExperience(get(mainParts, 'experience'))
  push(exp)

  const vol = newSection('volunteering', 'sec_volunteering')
  vol.entries = parseExperience(get(mainParts, 'volunteering'), 'vol')
  push(vol)

  const edu = newSection('education', 'sec_education')
  edu.entries = parseEducation(get(mainParts, 'education'))
  push(edu)

  const skills = newSection('skills', 'sec_skills')
  skills.tags = get(sideParts, 'skills').map((l) => newTag({ id: stableId('skill', l.text), name: l.text }))
  push(skills)

  const langs = newSection('languages', 'sec_languages')
  langs.tags = get(sideParts, 'languages').map((l) => {
    const m = l.text.match(/^(.*?)\s*\((.*)\)$/)
    const name = m ? m[1] : l.text
    const detail = m ? m[2].replace(/ or bilingual$| ou bilingue$/i, '').replace(/ proficiency$/i, '') : ''
    return newTag({ id: stableId('lang', name), name, detail })
  })
  push(langs)

  const simpleEntries = (kind: string, prefix: string): Entry[] =>
    [...get(sideParts, kind), ...get(mainParts, kind)].map((l) => ({
      id: stableId(prefix, l.text),
      title: l.text,
      organization: '',
      location: '',
      start: '',
      end: '',
      current: false,
      description: '',
      url: '',
      hidden: false,
    }))
  const certs = newSection('certifications', 'sec_certifications')
  certs.entries = simpleEntries('certifications', 'cert')
  push(certs)
  const honors = newSection('honors', 'sec_honors')
  honors.entries = simpleEntries('honors', 'hon')
  push(honors)
  const pubs = newSection('publications', 'sec_publications')
  pubs.entries = simpleEntries('publications', 'pub')
  push(pubs)

  sections.sort((a, b) => SECTION_ORDER.indexOf(a.kind) - SECTION_ORDER.indexOf(b.kind))
  return {
    profile: { name: nameLine?.text ?? '', headline, email, phone, location, website, linkedin },
    sections,
    settings,
  }
}

function parseExperience(lines: PdfLine[], prefix = 'exp'): Entry[] {
  const body = bodySize(lines)
  const dateIdx = lines.map((l, i) => (RANGE_RE.test(l.text) || SINGLE_RE.test(l.text) ? i : -1)).filter((i) => i > 0)
  if (!dateIdx.length) return []
  const entries: Entry[] = []
  let company = ''
  // First line of the "header" of each entry (company or title), to know where the previous description ends.
  const starts: number[] = []
  const heads: { company: string; title: string; dateLine: number }[] = []
  for (const d of dateIdx) {
    const titleSize = lines[d - 1].size
    let t = d - 1
    // Wrapped titles: only when titles are visibly larger than body text.
    while (t - 1 >= 0 && titleSize > body + 0.2 && Math.abs(lines[t - 1].size - titleSize) < 0.15 && d - t < 3 && !starts.includes(t - 1))
      t--
    const title = lines
      .slice(t, d)
      .map((l) => l.text)
      .join(' ')
    let start = t
    let c = t - 1
    if (c >= 0 && DURATION_RE.test(lines[c].text)) c--
    if (c >= 0 && lines[c].size > Math.max(body, titleSize) + 0.2 && !RANGE_RE.test(lines[c].text)) {
      company = lines[c].text
      start = c
    } else if (c >= 0 && DURATION_RE.test(lines[c + 1]?.text ?? '')) {
      company = lines[c].text
      start = c
    }
    starts.push(start)
    heads.push({ company, title, dateLine: d })
  }
  heads.forEach((h, k) => {
    const m = lines[h.dateLine].text.match(RANGE_RE) ?? lines[h.dateLine].text.match(SINGLE_RE)!
    const isRange = RANGE_RE.test(lines[h.dateLine].text)
    const endRaw = isRange ? m[2] : ''
    let i = h.dateLine + 1
    const stop = k + 1 < heads.length ? starts[k + 1] : lines.length
    // The location, when present, sits right under the dates, closer than description lines.
    let location = ''
    const dateLine = lines[h.dateLine]
    const next = lines[i]
    if (
      next &&
      i < stop &&
      next.page === dateLine.page &&
      dateLine.y - next.y < next.size * 1.6 &&
      next.text.length < 80 &&
      !/[.!?:;]$/.test(next.text)
    ) {
      location = next.text
      i++
    }
    entries.push({
      id: stableId(prefix, h.title, h.company, shortDate(m[1])),
      title: h.title,
      organization: h.company,
      location,
      start: shortDate(m[1]),
      end: isRange ? shortDate(endRaw) : '',
      current: isRange && PRESENT.test(endRaw.trim()),
      description: joinParagraphs(lines.slice(i, stop)),
      url: '',
      hidden: false,
    })
  })
  return entries
}

function parseEducation(lines: PdfLine[]): Entry[] {
  const body = Math.min(...lines.map((l) => l.size))
  // Each school: a larger "school" line, then "Degree, Field · (2010 - 2015)" possibly wrapped.
  const entries: Entry[] = []
  let cur: { school: string; rest: string[] } | null = null
  const flush = () => {
    if (!cur) return
    const text = cur.rest.join(' ').trim()
    const m = text.match(/^(.*?)\s*·?\s*\(([^()]*)\)\s*$/)
    const degree = (m ? m[1] : text).replace(/\s*·\s*$/, '').trim()
    const dates = m ? m[2].split(/\s*[-–—]\s*/) : []
    entries.push({
      id: stableId('edu', degree, cur.school, shortDate(dates[0] ?? '')),
      title: degree,
      organization: cur.school,
      location: '',
      start: shortDate(dates[0] ?? ''),
      end: shortDate(dates[1] ?? ''),
      current: false,
      description: '',
      url: '',
      hidden: false,
    })
    cur = null
  }
  for (const l of lines) {
    if (l.size > body + 0.2 || !cur) {
      flush()
      cur = { school: l.text, rest: [] }
    } else cur.rest.push(l.text)
  }
  flush()
  return entries
}

/** Plain text of the PDF (sidebar first, labelled), for the AI-based reader. */
export function pdfLinesToText(lines: PdfLine[]): string {
  const side = lines.filter((l) => l.column === 'side').map((l) => l.text)
  const main = lines.filter((l) => l.column === 'main' && !FOOTER_RE.test(l.text)).map((l) => l.text)
  return `[Left sidebar]\n${side.join('\n')}\n\n[Main column]\n${main.join('\n')}`
}
