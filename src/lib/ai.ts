import type { CV, Section } from '../types'
import { SECTION_ORDER, newSection, newTag, stableId, tidyText } from './model'
import { DEFAULT_SETTINGS } from './linkedin'

export interface FieldContext {
  kind: string
  current?: boolean
  label?: string
  language?: string
}

/**
 * On GitHub Pages there is no server, so the app calls Claude straight from
 * the browser with the user's own API key, kept only in this browser.
 */
export const STATIC_MODE = import.meta.env.VITE_STATIC === 'true'
const KEY_STORAGE = 'cv-builder:anthropic-api-key'

export function getBrowserKey(): string {
  try {
    return localStorage.getItem(KEY_STORAGE) ?? ''
  } catch {
    return ''
  }
}
export function setBrowserKey(key: string) {
  try {
    if (key) localStorage.setItem(KEY_STORAGE, key)
    else localStorage.removeItem(KEY_STORAGE)
  } catch {
    // storage blocked: key is lost on reload
  }
  browserCore = null
}

let browserCore: Promise<(body: unknown) => Promise<unknown>> | null = null
function browserHandler() {
  browserCore ??= (async () => {
    const [{ default: Anthropic }, core] = await Promise.all([import('@anthropic-ai/sdk'), import('./aiCore')])
    const key = getBrowserKey()
    let client: InstanceType<typeof Anthropic> | null = null
    core.configureAi({
      client: () => (client ??= new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true })),
      model: 'claude-opus-5-5',
      configured: () => !!key,
    })
    return core.handleAiRequest
  })()
  return browserCore
}

function friendlyError(e: unknown): Error {
  const status = (e as { status?: number }).status
  if (status === 401) return new Error('Your Anthropic API key was rejected. Check it under "AI key".')
  if (status === 429) return new Error('AI rate limit reached, try again shortly.')
  return e instanceof Error ? e : new Error(String(e))
}

async function post<T>(body: unknown): Promise<T> {
  if (STATIC_MODE) {
    try {
      const handle = await browserHandler()
      return (await handle(body)) as T
    } catch (e) {
      throw friendlyError(e)
    }
  }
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
  translate: (items: { id: string; text: string }[], language: string) =>
    post<{ items: { id: string; text: string }[] }>({ task: 'translate', items, language }),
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
