import { describe, expect, it } from 'vitest'
import { applyCvText, cvToText } from '../cvText'
import { starterCV } from '../../starter'
import { autoFixCv } from '../ats'

describe('CV text round trip', () => {
  it('changes nothing when the text comes back untouched', () => {
    const cv = starterCV()
    const r = applyCvText(cv, '```markdown\n' + cvToText(cv) + '```')
    expect(r.changes).toBe(0)
    expect(r.cv).toEqual(cv)
  })
  it('applies edited wording, contact details, tags and dates onto the right items', () => {
    const cv = starterCV()
    const text = cvToText(cv)
      .replace('Phone: ', 'Phone: 555-0100')
      .replace('Co-led daily standups', 'Ran daily standups')
      .replace('- Dapper\n', '- Dapper\n- Redis\n')
      .replace('### Senior Software Developer {#ent_akur8_senior}', '### Senior Developer {#ent_akur8_senior}')
    const r = applyCvText(cv, text)
    expect(r.cv.profile.phone).toBe('555-0100')
    const exp = r.cv.sections.find((s) => s.id === 'sec_experience')!
    const senior = exp.entries.find((e) => e.id === 'ent_akur8_senior')!
    expect(senior.title).toBe('Senior Developer')
    expect(senior.description).toContain('- Ran daily standups')
    expect(senior.organization).toBe('AKUR8')
    expect(exp.entries.find((e) => e.id === 'ent_akur8_lead')!.current).toBe(true)
    expect(exp.entries.find((e) => e.id === 'ent_nectari')!.compact).toBe(true)
    expect(r.cv.sections.find((s) => s.id === 'sec_data')!.tags.map((t) => t.name)).toContain('Redis')
    expect(r.changes).toBe(3)
  })
  it('rejects text without sections', () => {
    expect(() => applyCvText(starterCV(), 'hello')).toThrow()
  })
})

describe('autoFixCv', () => {
  it('renames headings and removes emojis, and leaves a clean CV untouched', () => {
    const cv = starterCV()
    expect(autoFixCv(cv)).toBe(cv)
    const messy = { ...cv, sections: cv.sections.map((s) => (s.id === 'sec_experience' ? { ...s, title: 'My journey 🚀' } : s)) }
    const fixed = autoFixCv(messy)
    expect(fixed.sections.find((s) => s.id === 'sec_experience')!.title).toBe('Experience')
    expect(JSON.stringify(fixed)).not.toContain('🚀')
  })
})
