import Anthropic from '@anthropic-ai/sdk'
import { configureAi } from '../src/lib/aiCore.ts'

/** Server side: the key stays on the server (ANTHROPIC_API_KEY or any credential the SDK resolves). */
let client: Anthropic | null = null
configureAi({
  client: () => (client ??= new Anthropic()),
  model: process.env.CV_AI_MODEL || 'claude-opus-5-5',
  configured: () =>
    Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.ANTHROPIC_PROFILE),
})

export { handleAiRequest } from '../src/lib/aiCore.ts'
