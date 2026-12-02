import type Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { z } from 'zod'

/**
 * Claude prompts and calls for the CV builder. Shared by the local server
 * (key in ANTHROPIC_API_KEY, browser talks to /api/ai) and the static
 * GitHub Pages build (the user's own key, called directly from the browser).
 */

export interface AiConfig {
  client: () => Anthropic
  model: string
  configured: () => boolean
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
- Keep the author's language (if the text is French, answer in French, etc.).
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
}

function contextLine(c: FieldContext) {
  const parts = [`Field: ${c.label || c.kind}.`]
  if (c.current === true) parts.push('This role is ongoing (use present tense).')
  if (c.current === false && ['experience', 'volunteering', 'projects'].includes(c.kind))
    parts.push('This role has ended (use past tense).')
  return parts.join(' ')
}

const TextResult = z.object({ text: z.string() })

async function call<T extends z.ZodType>(schema: T, system: string, user: string, effort: 'low' | 'medium') {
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

/** Request router shared by the dev server and the production server. */
export async function handleAiRequest(body: unknown): Promise<unknown> {
  const b = body as { task?: string } & Record<string, unknown>
  switch (b.task) {
    case 'status':
      return { configured: config.configured(), model: config.model }
    case 'fix':
      return fixText(String(b.text ?? ''), (b.context ?? { kind: 'text' }) as FieldContext)
    case 'rephrase':
      return rephraseText(String(b.text ?? ''), String(b.instruction ?? ''), (b.context ?? { kind: 'text' }) as FieldContext)
    case 'fixAll':
      return fixAll((b.items ?? []) as { id: string; text: string; context: FieldContext }[])
    case 'structure':
      return structureProfile(String(b.text ?? ''))
    default:
      throw new Error(`Unknown task: ${b.task}`)
  }
}
