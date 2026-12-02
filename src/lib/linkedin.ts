import Papa from 'papaparse'
import JSZip from 'jszip'
import type { CV, Entry, Profile, Section, Settings } from '../types'
import { SECTION_ORDER, dateValue, newSection, newTag, stableId, tidyText } from './model'

/**
 * LinkedIn has no public API for reading your own full profile, so the
 * source of truth is LinkedIn's own data export ("Settings → Data privacy →
 * Get a copy of your data"). The export is a zip of CSV files; we read the
 * profile-related ones and ignore the rest (connections, messages...).
 */

type Row = Record<string, string>

/** Parses one CSV, skipping any "Notes:" preamble LinkedIn puts above the header row. */
export function parseCsv(text: string, expectedColumn: string): Row[] {
  const res = Papa.parse<string[]>(text.replace(/^﻿/, ''), { skipEmptyLines: true })
  const rows = res.data
  const want = expectedColumn.toLowerCase()
  const headerIdx = rows.findIndex((r) => r.some((c) => c.trim().toLowerCase() === want))
  if (headerIdx < 0) return []
  const header = rows[headerIdx].map((h) => h.trim().toLowerCase())
  return rows.slice(headerIdx + 1).map((r) => {
    const o: Row = {}
    header.forEach((h, i) => (o[h] = (r[i] ?? '').trim()))
    return o
  })
}

/** Finds a file by base name, case-insensitive, anywhere in the export (e.g. "Basic_LinkedInDataExport/Positions.csv"). */
function pick(files: Record<string, string>, ...names: string[]): string | undefined {
  const wanted = names.map((n) => n.toLowerCase())
  for (const [path, content] of Object.entries(files)) {
    const base = path.split('/').pop()!.toLowerCase()
    if (wanted.includes(base)) return content
  }
  return undefined
}

const g = (r: Row, ...keys: string[]) => {
  for (const k of keys) {
    const v = r[k.toLowerCase()]
    if (v) return v
  }
  return ''
}

function entry(prefix: string, e: Omit<Entry, 'id' | 'hidden' | 'url'> & { url?: string }): Entry {
  return {
    id: stableId(prefix, e.title, e.organization, e.start),
    hidden: false,
    url: e.url ?? '',
    ...e,
    description: tidyText(e.description),
  }
}

const byDateDesc = (a: Entry, b: Entry) =>
  (b.current ? 1e7 : dateValue(b.end || b.start)) - (a.current ? 1e7 : dateValue(a.end || a.start)) ||
  dateValue(b.start) - dateValue(a.start)

export const DEFAULT_SETTINGS: Settings = { theme: 'modern', accent: '#2463eb', pageSize: 'A4', maxPages: 1 }

export function cvFromLinkedInFiles(files: Record<string, string>, settings: Settings = DEFAULT_SETTINGS): CV {
  const profileRows = parseCsv(pick(files, 'Profile.csv') ?? '', 'First Name')
  const p = profileRows[0] ?? {}
  const emails = parseCsv(pick(files, 'Email Addresses.csv') ?? '', 'Email Address')
  const primaryEmail = emails.find((e) => g(e, 'Primary').toLowerCase() === 'yes') ?? emails[0]
  const phones = parseCsv(pick(files, 'PhoneNumbers.csv', 'Phone Numbers.csv') ?? '', 'Number')
  const websites = g(p, 'Websites')
    .replace(/^\[|\]$/g, '')
    .split(',')
    .map((w) => w.replace(/^[A-Z]+:/i, '').trim())
    .filter(Boolean)

  const profile: Profile = {
    name: [g(p, 'First Name'), g(p, 'Last Name')].filter(Boolean).join(' '),
    headline: g(p, 'Headline'),
    email: primaryEmail ? g(primaryEmail, 'Email Address') : '',
    phone: phones[0] ? g(phones[0], 'Number') : '',
    location: g(p, 'Geo Location', 'Location', 'Address'),
    website: websites[0] ?? '',
    linkedin: '',
  }

  const sections: Section[] = []
  const add = (s: Section) => {
    if (s.text || s.entries.length || s.tags.length) sections.push(s)
  }

  const summary = newSection('summary', 'sec_summary')
  summary.text = tidyText(g(p, 'Summary'))
  add(summary)

  const exp = newSection('experience', 'sec_experience')
  exp.entries = parseCsv(pick(files, 'Positions.csv') ?? '', 'Company Name')
    .map((r) =>
      entry('exp', {
        title: g(r, 'Title'),
        organization: g(r, 'Company Name'),
        location: g(r, 'Location'),
        start: g(r, 'Started On'),
        end: g(r, 'Finished On'),
        current: !g(r, 'Finished On'),
        description: g(r, 'Description'),
      }),
    )
    .sort(byDateDesc)
  add(exp)

  const edu = newSection('education', 'sec_education')
  edu.entries = parseCsv(pick(files, 'Education.csv') ?? '', 'School Name')
    .map((r) =>
      entry('edu', {
        title: g(r, 'Degree Name'),
        organization: g(r, 'School Name'),
        location: '',
        start: g(r, 'Start Date'),
        end: g(r, 'End Date'),
        current: false,
        description: [g(r, 'Notes'), g(r, 'Activities')].filter(Boolean).join('\n'),
      }),
    )
    .sort(byDateDesc)
  add(edu)

  const skills = newSection('skills', 'sec_skills')
  skills.tags = parseCsv(pick(files, 'Skills.csv') ?? '', 'Name').map((r) =>
    newTag({ id: stableId('skill', g(r, 'Name')), name: g(r, 'Name') }),
  )
  add(skills)

  const langs = newSection('languages', 'sec_languages')
  langs.tags = parseCsv(pick(files, 'Languages.csv') ?? '', 'Name').map((r) =>
    newTag({ id: stableId('lang', g(r, 'Name')), name: g(r, 'Name'), detail: prettyProficiency(g(r, 'Proficiency')) }),
  )
  add(langs)

  const certs = newSection('certifications', 'sec_certifications')
  certs.entries = parseCsv(pick(files, 'Certifications.csv') ?? '', 'Name')
    .map((r) =>
      entry('cert', {
        title: g(r, 'Name'),
        organization: g(r, 'Authority'),
        location: '',
        start: g(r, 'Started On'),
        end: '',
        current: false,
        description: '',
        url: g(r, 'Url'),
      }),
    )
    .sort(byDateDesc)
  add(certs)

  const projects = newSection('projects', 'sec_projects')
  projects.entries = parseCsv(pick(files, 'Projects.csv') ?? '', 'Title')
    .map((r) =>
      entry('proj', {
        title: g(r, 'Title'),
        organization: '',
        location: '',
        start: g(r, 'Started On'),
        end: g(r, 'Finished On'),
        current: false,
        description: g(r, 'Description'),
        url: g(r, 'Url'),
      }),
    )
    .sort(byDateDesc)
  add(projects)

  const pubs = newSection('publications', 'sec_publications')
  pubs.entries = parseCsv(pick(files, 'Publications.csv') ?? '', 'Name').map((r) =>
    entry('pub', {
      title: g(r, 'Name'),
      organization: g(r, 'Publisher'),
      location: '',
      start: g(r, 'Published On'),
      end: '',
      current: false,
      description: g(r, 'Description'),
      url: g(r, 'Url'),
    }),
  )
  add(pubs)

  const honors = newSection('honors', 'sec_honors')
  honors.entries = parseCsv(pick(files, 'Honors.csv') ?? '', 'Title').map((r) =>
    entry('hon', {
      title: g(r, 'Title'),
      organization: '',
      location: '',
      start: g(r, 'Issued On'),
      end: '',
      current: false,
      description: g(r, 'Description'),
    }),
  )
  add(honors)

  const vol = newSection('volunteering', 'sec_volunteering')
  vol.entries = parseCsv(pick(files, 'Volunteering.csv') ?? '', 'Company Name')
    .map((r) =>
      entry('vol', {
        title: g(r, 'Role'),
        organization: g(r, 'Company Name'),
        location: '',
        start: g(r, 'Started On'),
        end: g(r, 'Finished On'),
        current: !g(r, 'Finished On') && !!g(r, 'Started On'),
        description: g(r, 'Description'),
      }),
    )
    .sort(byDateDesc)
  add(vol)

  const courses = newSection('courses', 'sec_courses')
  courses.tags = parseCsv(pick(files, 'Courses.csv') ?? '', 'Name').map((r) =>
    newTag({ id: stableId('course', g(r, 'Name')), name: g(r, 'Name') }),
  )
  add(courses)

  sections.sort((a, b) => SECTION_ORDER.indexOf(a.kind) - SECTION_ORDER.indexOf(b.kind))
  return { profile, sections, settings }
}

function prettyProficiency(p: string): string {
  const map: Record<string, string> = {
    NATIVE_OR_BILINGUAL: 'Native',
    FULL_PROFESSIONAL: 'Full professional',
    PROFESSIONAL_WORKING: 'Professional',
    LIMITED_WORKING: 'Limited working',
    ELEMENTARY: 'Elementary',
  }
  if (map[p]) return map[p]
  return p.replace(/ proficiency$/i, '').replace(/ or bilingual$/i, '')
}

/** Reads a LinkedIn export: either the zip itself or one or more of its CSV files. */
export async function readLinkedInUpload(fileList: FileList | File[]): Promise<Record<string, string>> {
  const files: Record<string, string> = {}
  for (const f of Array.from(fileList)) {
    if (f.name.toLowerCase().endsWith('.zip')) {
      const zip = await JSZip.loadAsync(f)
      const entries = Object.values(zip.files).filter((z) => !z.dir && z.name.toLowerCase().endsWith('.csv'))
      for (const z of entries) files[z.name] = await z.async('string')
    } else if (f.name.toLowerCase().endsWith('.csv')) {
      files[f.name] = await f.text()
    }
  }
  return files
}
