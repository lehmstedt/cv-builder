import type Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { z } from 'zod'

/**
 * Claude prompts and calls for the CV builder. Shared by the local server
 * (key in ANTHROPIC_API_KEY, browser talks to /api/ai) and the static
 * GitHub Pages build (the user's own key, called directly from the browser).
 */

/**
 * Copy-and-paste mode: instead of calling the API, the prompt is handed to
 * the user, who runs it in their own Claude chat and pastes the answer back.
 * `validate` checks a pasted answer; the promise resolves with the valid value.
 */
export type ManualRunner = (
  prompt: string,
  validate: (reply: string) => { ok: true; value: unknown } | { ok: false; error: string },
) => Promise<unknown>

export interface AiConfig {
  client: () => Anthropic
  model: string
  configured: () => boolean
  /** When set, prompts go through the user's own Claude chat instead of the API. */
  manual?: ManualRunner
}

let config: AiConfig = {
  client: () => {
    throw new Error('AI is not configured.')
  },
  model: 'claude-opus-5-5',
  configured: () => false,
}

export function configureAi(c: AiConfig) {
  config = c
}

const STYLE_RULES = `You edit text for a CV (résumé).
Rules:
- Write in the CV language given below (or, if none is given, keep the author's language). Never mix languages.
- Never invent facts, numbers, employers, tools or achievements. Only rephrase what is there.
- Tense: ongoing roles and the summary use present tense; finished roles use past tense. Bullet points start with an action verb and drop the personal pronoun ("Led…", not "I led…").
- Keep line structure: if the input has one bullet per line starting with "- ", return the same format with one bullet per line.
- Keep it ATS-friendly: plain text, standard words, no emojis, no special symbols, no markdown other than "- " bullets.`

interface FieldContext {
  /** 'summary' | 'experience' | 'education' | ... or 'headline' */
  kind: string
  /** For roles: is it ongoing? */
  current?: boolean
  label?: string
  /** e.g. "English" or "French": the language of this CV version */
  language?: string
}

function contextLine(c: FieldContext) {
  const parts = [`Field: ${c.label || c.kind}.`]
  if (c.language) parts.push(`CV language: ${c.language}.`)
  if (c.current === true) parts.push('This role is ongoing (use present tense).')
  if (c.current === false && ['experience', 'volunteering', 'projects'].includes(c.kind))
    parts.push('This role has ended (use past tense).')
  return parts.join(' ')
}

const TextResult = z.object({ text: z.string() })

/** Pulls the JSON object out of a pasted chat reply (with or without a code fence). */
export function extractJson(reply: string): unknown {
  const fenced = reply.match(/```(?:json)?\s*([\s\S]*?)```/)
  const body = fenced ? fenced[1] : reply
  const start = body.indexOf('{')
  const end = body.lastIndexOf('}')
  if (start < 0 || end < start) throw new Error('No JSON found in the pasted answer.')
  return JSON.parse(body.slice(start, end + 1))
}

export function manualPrompt(schema: z.ZodType, system: string, user: string): string {
  const jsonSchema = JSON.stringify(z.toJSONSchema(schema), null, 1)
  return `${system}

${user}

Answer with ONE JSON code block only (no explanation before or after), matching this JSON Schema:
\`\`\`json
${jsonSchema}
\`\`\``
}

async function call<T extends z.ZodType>(schema: T, system: string, user: string, effort: 'low' | 'medium') {
  if (config.manual) {
    const value = await config.manual(manualPrompt(schema, system, user), (reply) => {
      try {
        const parsed = schema.safeParse(extractJson(reply))
        if (parsed.success) return { ok: true, value: parsed.data }
        return { ok: false, error: 'The pasted answer does not have the expected shape. Paste Claude’s whole answer.' }
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : String(e) }
      }
    })
    return value as z.infer<T>
  }
  const res = await config.client().beta.messages.parse({
    model: config.model,
    max_tokens: 16000,
    system,
    messages: [{ role: 'user', content: user }],
    output_config: { effort, format: betaZodOutputFormat(schema) },
    // If a request is ever declined, the API retries it on a suitable fallback model.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
  })
  if (res.stop_reason === 'refusal') throw new Error('The AI declined this request.')
  if (!res.parsed_output) throw new Error('The AI returned an unexpected answer. Please try again.')
  return res.parsed_output as z.infer<T>
}

export async function fixText(text: string, context: FieldContext) {
  return call(
    TextResult,
    STYLE_RULES,
    `${contextLine(context)}
Fix grammar, spelling, punctuation and verb tense. Change as little as possible otherwise.
Return the corrected text (identical to the input if nothing needs fixing).

<text>
${text}
</text>`,
    'low',
  )
}

export async function rephraseText(text: string, instruction: string, context: FieldContext) {
  return call(
    TextResult,
    STYLE_RULES,
    `${contextLine(context)}
Rewrite the text following this instruction: ${instruction || 'make it clearer and more impactful'}.
Also fix any grammar or tense errors.

<text>
${text}
</text>`,
    'low',
  )
}

const FixAllResult = z.object({
  changes: z.array(
    z.object({
      id: z.string(),
      text: z.string().describe('The full corrected text for this item'),
      reason: z.string().describe('Very short explanation, e.g. "past tense for a finished role"'),
    }),
  ),
})

export async function fixAll(items: { id: string; text: string; context: FieldContext }[]) {
  const body = items
    .map((i) => `<item id="${i.id}">\n<context>${contextLine(i.context)}</context>\n<text>\n${i.text}\n</text>\n</item>`)
    .join('\n')
  const res = await call(
    FixAllResult,
    STYLE_RULES,
    `Proofread every item of this CV. Fix grammar, spelling, punctuation and verb tense only (no stylistic rewrites).
Return only the items that need a change, with their full corrected text. Return an empty list if everything is correct.

${body}`,
    'medium',
  )
  const byId = new Map(items.map((i) => [i.id, i.text]))
  return { changes: res.changes.filter((c) => byId.has(c.id) && byId.get(c.id) !== c.text) }
}

const StructuredProfile = z.object({
  name: z.string(),
  headline: z.string(),
  email: z.string(),
  phone: z.string(),
  location: z.string(),
  website: z.string(),
  linkedin: z.string(),
  summary: z.string(),
  experience: z.array(
    z.object({
      title: z.string(),
      company: z.string(),
      location: z.string(),
      start: z.string().describe('e.g. "Jan 2020" or "2020"'),
      end: z.string().describe('empty if ongoing'),
      current: z.boolean(),
      description: z.string().describe('one "- " bullet per line, or a short paragraph'),
    }),
  ),
  education: z.array(
    z.object({ degree: z.string(), school: z.string(), start: z.string(), end: z.string(), description: z.string() }),
  ),
  skills: z.array(z.string()),
  languages: z.array(z.object({ name: z.string(), proficiency: z.string() })),
  certifications: z.array(z.object({ name: z.string(), authority: z.string(), date: z.string() })),
})
export type StructuredProfile = z.infer<typeof StructuredProfile>

export async function structureProfile(text: string) {
  return call(
    StructuredProfile,
    'You extract structured data from a LinkedIn profile (copied text or a "Save to PDF" export). Copy the wording exactly; do not correct, summarise or invent anything. Use empty strings or empty lists for missing data. Ignore LinkedIn UI noise (buttons, "Show all", endorsements counts, "People also viewed").',
    `<profile>\n${text}\n</profile>`,
    'medium',
  )
}

const TranslateResult = z.object({
  items: z.array(z.object({ id: z.string(), text: z.string() })),
})

export async function translate(items: { id: string; text: string }[], language: string) {
  // Long CVs are translated in parallel chunks: faster, and each answer stays small.
  // In copy-and-paste mode one prompt is easier for the user than several.
  const chunks: { id: string; text: string }[][] = [[]]
  let size = 0
  for (const i of items) {
    if (!config.manual && size > 5000 && chunks[chunks.length - 1].length) {
      chunks.push([])
      size = 0
    }
    chunks[chunks.length - 1].push(i)
    size += i.text.length
  }
  const results = await Promise.all(chunks.map((c) => translateChunk(c, language)))
  return { items: results.flatMap((r) => r.items) }
}

async function translateChunk(items: { id: string; text: string }[], language: string) {
  const body = items.map((i) => `<item id="${i.id}">\n${i.text}\n</item>`).join('\n')
  const res = await call(
    TranslateResult,
    `You translate CVs (résumés) professionally into ${language}.
Rules:
- Return every item, with the same id, fully in ${language}. If an item is already in ${language}, return it unchanged.
- Use the wording a recruiter in that language expects: natural job titles (e.g. "Concepteur logiciel" → "Software Designer", "Senior Software Developer" → "Développeur logiciel senior"), standard CV phrasing, action verbs.
- Keep product names, company names, technologies and acronyms (React, EF Core, TDD, BI...) as they are.
- Keep facts, numbers and line structure exactly; keep one "- " bullet per line where the source has bullets.
- Fix grammar and tense while translating (finished roles in past tense; ongoing roles in present tense; in French, bullets may use infinitives or nouns consistently).
- Plain text only, no emojis, no markdown other than "- " bullets.`,
    `Translate these items into ${language}:\n\n${body}`,
    'medium',
  )
  const ids = new Set(items.map((i) => i.id))
  return { items: res.items.filter((i) => ids.has(i.id)) }
}

/** Request router shared by the dev server and the production server. */
export async function handleAiRequest(body: unknown): Promise<unknown> {
  const b = body as { task?: string } & Record<string, unknown>
  switch (b.task) {
    case 'status':
      return { configured: config.configured(), model: config.model, manual: !!config.manual }
    case 'fix':
      return fixText(String(b.text ?? ''), (b.context ?? { kind: 'text' }) as FieldContext)
    case 'rephrase':
      return rephraseText(String(b.text ?? ''), String(b.instruction ?? ''), (b.context ?? { kind: 'text' }) as FieldContext)
    case 'fixAll':
      return fixAll((b.items ?? []) as { id: string; text: string; context: FieldContext }[])
    case 'translate':
      return translate((b.items ?? []) as { id: string; text: string }[], String(b.language ?? 'English'))
    case 'structure':
      return structureProfile(String(b.text ?? ''))
    default:
      throw new Error(`Unknown task: ${b.task}`)
  }
}
