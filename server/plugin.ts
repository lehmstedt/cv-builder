import type { Connect, Plugin } from 'vite'
import Anthropic from '@anthropic-ai/sdk'
import { handleAiRequest } from './ai.ts'

function readJson(req: Connect.IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let data = ''
    req.on('data', (c) => {
      data += c
      if (data.length > 2_000_000) reject(new Error('Request too large'))
    })
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {})
      } catch (e) {
        reject(e)
      }
    })
    req.on('error', reject)
  })
}

function errorMessage(e: unknown): { status: number; message: string } {
  if (e instanceof Anthropic.AuthenticationError)
    return { status: 401, message: 'AI is not configured: start the app with ANTHROPIC_API_KEY set.' }
  if (e instanceof Anthropic.RateLimitError) return { status: 429, message: 'AI rate limit reached, try again shortly.' }
  if (e instanceof Anthropic.APIError) return { status: 502, message: `AI request failed: ${e.message}` }
  if (e instanceof Error && /authentication method|credential|api key|apiKey|authToken/i.test(e.message))
    return { status: 401, message: 'AI is not configured: start the app with ANTHROPIC_API_KEY set.' }
  return { status: 500, message: e instanceof Error ? e.message : String(e) }
}

const middleware: Connect.NextHandleFunction = (req, res, next) => {
  if (!req.url?.startsWith('/api/ai') || req.method !== 'POST') return next()
  readJson(req)
    .then(handleAiRequest)
    .then((out) => {
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify(out))
    })
    .catch((e) => {
      const { status, message } = errorMessage(e)
      res.statusCode = status
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({ error: message }))
    })
}

/** Serves the /api/ai endpoint from both `vite` (dev) and `vite preview`. */
export function aiApiPlugin(): Plugin {
  return {
    name: 'cv-builder-ai-api',
    configureServer(server) {
      server.middlewares.use(middleware)
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware)
    },
  }
}
