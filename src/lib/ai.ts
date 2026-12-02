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
 * Three ways to reach Claude:
 * - local server with ANTHROPIC_API_KEY (npm run dev / npm start),
 * - the user's own API key, called from the browser (GitHub Pages),
 * - no key at all: copy-and-paste mode, where the user runs each prompt in
 *   their own Claude chat (claude.ai) and pastes the answer back.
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

// ---------- copy-and-paste bridge (rendered by ManualAiDialog) ----------

export interface ManualRequest {
  prompt: string
  validate: (reply: string) => { ok: true; value: unknown } | { ok: false; error: string }
  resolve: (value: unknown) => void
  reject: (e: Error) => void
}
let manualListener: ((r: ManualRequest | null) => void) | null = null
export function onManualRequest(fn: (r: ManualRequest | null) => void) {
  manualListener = fn
  return () => {
    if (manualListener === fn) manualListener = null
  }
}
function runManually(prompt: string, validate: ManualRequest['validate']): Promise<unknown> {
  return new Promise((resolve, reject) => {
    if (!manualListener) return reject(new Error('Copy-and-paste mode is not available.'))
    const done = () => manualListener?.(null)
    manualListener({
      prompt,
      validate,
      resolve: (v) => {
        done()
        resolve(v)
      },
      reject: (e) => {
        done()
        reject(e)
      },
    })
  })
}

// ---------- in-browser handler (API key or copy-and-paste) ----------

let browserCore: Promise<(body: unknown) => Promise<unknown>> | null = null
function browserHandler() {
  browserCore ??= (async () => {
    const core = await import('./aiCore')
    const key = getBrowserKey()
    if (key) {
      const { default: Anthropic } = await import('@anthropic-ai/sdk')
      let client: InstanceType<typeof Anthropic> | null = null
      core.configureAi({
        client: () => (client ??= new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true })),
        model: 'claude-opus-5-5',
        configured: () => true,
      })
    } else {
      core.configureAi({
        client: () => {
          throw new Error('No API key')
        },
        model: 'claude-opus-5-5',
        configured: () => false,
        manual: runManually,
      })
    }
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

/** In the local app, use the server only when it has a key; otherwise fall back to the browser. */
let serverReady: Promise<boolean> | null = null
function serverHasKey(): Promise<boolean> {
  if (STATIC_MODE) return Promise.resolve(false)
  serverReady ??= fetch('/api/ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ task: 'status' }),
  })
    .then((r) => (r.ok ? r.json() : { configured: false }))
    .then((d: { configured?: boolean }) => !!d.configured)
    .catch(() => false)
  return serverReady
}

async function post<T>(body: unknown): Promise<T> {
  if (!(await serverHasKey())) {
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
    // non-JSON
  }
  if (!res.ok || data == null) {
    const msg = (data as { error?: string } | null)?.error
    throw new Error(msg || `AI service unavailable (HTTP ${res.status}).`)
  }
  return data as T
}

export const ai = {
  status: () => post<{ configured: boolean; model: string; manual?: boolean }>({ task: 'status' }),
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
