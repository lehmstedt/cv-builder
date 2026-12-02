import { describe, expect, it } from 'vitest'
import { cvFromLinkedInPdfLines, groupLines, shortDate } from '../linkedinPdf'

// Synthetic items laid out like LinkedIn's "Save to PDF" (sizes and positions
// taken from a real export, text made up): sidebar at x=22, main column at x=224.
let y = 0
const side = (str: string, size = 10.5, x = 22) => ({ str, x, y: (y -= size * 1.6), size, w: str.length * size * 0.5 })
const main = (str: string, size = 10.5, gap = 1.6, x = 224) => ({ str, x, y: (y -= size * gap), size, w: str.length * size * 0.5 })
const same = (str: string, x: number, size = 10.5) => ({ str, x, y, size, w: str.length * size * 0.5 })

function page() {
  y = 760
  const s = [
    side('Coordonnées', 13),
    side('5550001234'),
    same('(Mobile)', 83),
    side('jane.doe@example'),
    side('.com'),
    side('www.linkedin.com/in/jane-', 11),
    side('doe', 11),
    same('(LinkedIn)', 60, 11),
    side('Principales compétences', 13),
    side('TypeScript'),
    side('Leadership'),
    side('Languages', 13),
    side('Français'),
    same('(Native or Bilingual)', 65),
    side('Anglais'),
    same('(Full Professional)', 60),
  ]
  y = 760
  const m = [
    main('Jane Doe', 26),
    main('Software Engineer', 12),
    main('Montréal, Québec, Canada', 12),
    main('Résumé', 15.8, 3),
    main('I build reliable systems and I love', 12, 2),
    main('simple designs.', 12, 1.5),
    main('- Testability first', 12, 3),
    main('Expérience', 15.8, 3),
    main('Acme', 12, 2.5),
    main('3 ans 2 mois', 10.5),
    main('Tech Lead', 11.5, 1.8),
    main('février 2024 - Present', 10.5, 1.3),
    same('(2 ans)', 330),
    main('Montréal, Québec, Canada', 10.5, 1.4),
    main('- Led the team', 10.5, 2),
    main('Developer', 11.5, 2.4),
    main('janvier 2022 - février 2024', 10.5, 1.3),
    same('(2 ans 2 mois)', 340),
    main('Laval', 10.5, 1.4),
    main('Built the billing service used by all our', 10.5, 2),
    main('customers.', 10.5, 1.7),
    main('Globex', 12, 3.5),
    main('Intern', 11.5, 1.4),
    main('avril 2020 - août 2020', 10.5, 1.3),
    main('Worked on tooling.', 10.5, 2),
    main('Formation', 15.8, 3),
    main('Some University', 12, 2),
    main('MSc, Computer Science', 10.5, 1.6),
    same('· (2015 - 2020)', 350),
    main('Page 1 of 1', 9, 3),
  ]
  return [...s, ...m]
}

describe('LinkedIn profile PDF import', () => {
  const cv = cvFromLinkedInPdfLines(groupLines(page(), 1, 612))
  const exp = cv.sections.find((s) => s.kind === 'experience')!

  it('reads the header and contact sidebar, rejoining wrapped values', () => {
    expect(cv.profile).toEqual({
      name: 'Jane Doe',
      headline: 'Software Engineer',
      location: 'Montréal, Québec, Canada',
      email: 'jane.doe@example.com',
      phone: '5550001234',
      linkedin: 'www.linkedin.com/in/jane-doe',
      website: '',
    })
  })

  it('reads skills and languages', () => {
    expect(cv.sections.find((s) => s.kind === 'skills')!.tags.map((t) => t.name)).toEqual(['TypeScript', 'Leadership'])
    expect(cv.sections.find((s) => s.kind === 'languages')!.tags.map((t) => [t.name, t.detail])).toEqual([
      ['Français', 'Native'],
      ['Anglais', 'Full Professional'],
    ])
  })

  it('rejoins wrapped summary lines and keeps paragraphs', () => {
    expect(cv.sections.find((s) => s.kind === 'summary')!.text).toBe(
      'I build reliable systems and I love simple designs.\n- Testability first',
    )
  })

  it('groups several roles under one company and reads dates and locations', () => {
    expect(exp.entries.map((e) => [e.title, e.organization, e.location, e.start, e.end, e.current])).toEqual([
      ['Tech Lead', 'Acme', 'Montréal, Québec, Canada', 'févr. 2024', '', true],
      ['Developer', 'Acme', 'Laval', 'janv. 2022', 'févr. 2024', false],
      ['Intern', 'Globex', '', 'avr. 2020', 'août 2020', false],
    ])
    expect(exp.entries[1].description).toBe('Built the billing service used by all our customers.')
    expect(exp.entries[2].description).toBe('Worked on tooling.')
  })

  it('reads education', () => {
    const edu = cv.sections.find((s) => s.kind === 'education')!.entries
    expect(edu.map((e) => [e.title, e.organization, e.start, e.end])).toEqual([
      ['MSc, Computer Science', 'Some University', '2015', '2020'],
    ])
  })

  it('shortens month names', () => {
    expect(shortDate('January 2020')).toBe('Jan 2020')
    expect(shortDate('décembre 2024')).toBe('déc. 2024')
    expect(shortDate('Present')).toBe('')
  })
})
