import { describe, expect, it } from 'vitest'
import { atsChecks } from '../../components/AtsPanel'
import { starterCV } from '../../starter'

describe('atsChecks fixes', () => {
  it('proposes inline fields for missing contact details', () => {
    const checks = atsChecks(starterCV(), null)
    const keys = checks.flatMap((c) => c.fixes ?? []).map((f) => f.field?.key).filter(Boolean)
    expect(keys).toEqual(['email', 'phone'])
  })
  it('renames non-standard headings and removes emojis in one click', () => {
    const cv = starterCV()
    cv.sections[0].title = 'About me 🚀'
    const checks = atsChecks(cv, null)
    let fixed = cv
    for (const f of checks.flatMap((c) => c.fixes ?? [])) if (f.apply && !f.label.startsWith('Switch')) fixed = f.apply(fixed)
    expect(fixed.sections[0].title).toBe('Summary')
    expect(atsChecks(fixed, null).filter((c) => c.level === 'warn').map((c) => c.text)).toEqual([
      expect.stringContaining('email'),
      'Add a phone number.',
    ])
  })
  it('does not flag skill group headings', () => {
    expect(atsChecks(starterCV(), null).some((c) => c.text.includes('"Data"'))).toBe(false)
  })
})
