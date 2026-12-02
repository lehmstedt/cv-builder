import type { CV, Section } from '../types'
import { SECTION_ORDER, newSection, newTag, stableId, tidyText } from './model'
import { DEFAULT_SETTINGS } from './linkedin'

export interface FieldContext {
  kind: string
  current?: boolean
  label?: string
}

async function post<T>(body: unknown): Promise<T> {
  const res = await fetch('/api/ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  let data: unknown = null
  try {
    data = await res.json()
  } catch {
    // non-JSON (e.g. static hosting without the API)
  }
  if (!res.ok || data == null) {
    const msg = (data as { error?: string } | null)?.error
    throw new Error(msg || `AI service unavailable (HTTP ${res.status}). Run the app with "npm run dev" or "npm start".`)
  }
  return data as T
}

export const ai = {
  status: () => post<{ configured: boolean; model: string }>({ task: 'status' }),
  fix: (text: string, context: FieldContext) => post<{ text: string }>({ task: 'fix', text, context }),
  rephrase: (text: string, instruction: string, context: FieldContext) =>
    post<{ text: string }>({ task: 'rephrase', text, instruction, context }),
  fixAll: (items: { id: string; text: string; context: FieldContext }[]) =>
    post<{ changes: { id: string; text: string; reason: string }[] }>({ task: 'fixAll', items }),
  structure: (text: string) => post<StructuredProfile>({ task: 'structure', text }),
}

export interface StructuredProfile {
  name: string
  headline: string
  email: string
  phone: string
  location: string
  website: string
  linkedin: string
  summary: string
  experience: {
    title: string
    company: string
    location: string
    start: string
    end: string
    current: boolean
    description: string
  }[]
  education: { degree: string; school: string; start: string; end: string; description: string }[]
  skills: string[]
  languages: { name: string; proficiency: string }[]
  certifications: { name: string; authority: string; date: string }[]
}

/** Converts AI-extracted profile text into a CV, using the same stable ids as the CSV import. */
export function cvFromStructured(p: StructuredProfile, settings = DEFAULT_SETTINGS): CV {
  const sections: Section[] = []
  const summary = newSection('summary', 'sec_summary')
  summary.text = tidyText(p.summary)
  const exp = newSection('experience', 'sec_experience')
  exp.entries = p.experience.map((e) => ({
    id: stableId('exp', e.title, e.company, e.start),
    title: e.title,
    organization: e.company,
    location: e.location,
    start: e.start,
    end: e.current ? '' : e.end,
    current: e.current,
    description: tidyText(e.description),
    url: '',
    hidden: false,
  }))
  const edu = newSection('education', 'sec_education')
  edu.entries = p.education.map((e) => ({
    id: stableId('edu', e.degree, e.school, e.start),
    title: e.degree,
    organization: e.school,
    location: '',
    start: e.start,
    end: e.end,
    current: false,
    description: tidyText(e.description),
    url: '',
    hidden: false,
  }))
  const skills = newSection('skills', 'sec_skills')
  skills.tags = p.skills.map((s) => newTag({ id: stableId('skill', s), name: s }))
  const langs = newSection('languages', 'sec_languages')
  langs.tags = p.languages.map((l) => newTag({ id: stableId('lang', l.name), name: l.name, detail: l.proficiency }))
  const certs = newSection('certifications', 'sec_certifications')
  certs.entries = p.certifications.map((c) => ({
    id: stableId('cert', c.name, c.authority, c.date),
    title: c.name,
    organization: c.authority,
    location: '',
    start: c.date,
    end: '',
    current: false,
    description: '',
    url: '',
    hidden: false,
  }))
  for (const s of [summary, exp, edu, skills, langs, certs]) {
    if (s.text || s.entries.length || s.tags.length) sections.push(s)
  }
  sections.sort((a, b) => SECTION_ORDER.indexOf(a.kind) - SECTION_ORDER.indexOf(b.kind))
  return {
    profile: {
      name: p.name,
      headline: p.headline,
      email: p.email,
      phone: p.phone,
      location: p.location,
      website: p.website,
      linkedin: p.linkedin,
    },
    sections,
    settings,
  }
}
