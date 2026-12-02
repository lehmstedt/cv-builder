import { describe, expect, it } from 'vitest'
import { configureAi, extractJson, handleAiRequest } from '../aiCore'

describe('copy-and-paste AI mode', () => {
  it('extracts JSON from a chat answer, fenced or not', () => {
    expect(extractJson('Here you go:\n```json\n{"text": "Hi"}\n```\nAnything else?')).toEqual({ text: 'Hi' })
    expect(extractJson('{"a": {"b": 1}}')).toEqual({ a: { b: 1 } })
    expect(() => extractJson('no json here')).toThrow()
  })

  it('sends a self-contained prompt and validates the pasted answer', async () => {
    let prompt = ''
    configureAi({
      client: () => {
        throw new Error('no client in manual mode')
      },
      model: 'x',
      configured: () => false,
      manual: async (p, validate) => {
        prompt = p
        const bad = validate('```json\n{"wrong": 1}\n```')
        expect(bad.ok).toBe(false)
        const good = validate('```json\n{"text": "I enjoy coding."}\n```')
        if (!good.ok) throw new Error(good.error)
        return good.value
      },
    })
    const res = await handleAiRequest({ task: 'fix', text: 'I enjoys coding.', context: { kind: 'summary', language: 'English' } })
    expect(res).toEqual({ text: 'I enjoy coding.' })
    expect(prompt).toContain('I enjoys coding.')
    expect(prompt).toContain('CV language: English.')
    expect(prompt).toContain('JSON Schema')
    expect(await handleAiRequest({ task: 'status' })).toMatchObject({ configured: false, manual: true })
  })
})
