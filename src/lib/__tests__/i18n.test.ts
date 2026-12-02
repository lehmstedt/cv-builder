import { describe, expect, it } from 'vitest'
import { applyTextItems, detectLang, dominantLang, foreignItems, localizeCV, localizeDate, textItems } from '../i18n'
import { sampleCV } from '../../sample'

describe('i18n', () => {
  it('rewrites dates in either language', () => {
    expect(localizeDate('févr. 2024', 'en')).toBe('Feb 2024')
    expect(localizeDate('February 2024', 'fr')).toBe('févr. 2024')
    expect(localizeDate('Aug 2017', 'fr')).toBe('août 2017')
    expect(localizeDate('août 2017', 'en')).toBe('Aug 2017')
    expect(localizeDate('2015', 'fr')).toBe('2015')
  })

  it('detects English and French text', () => {
    expect(detectLang('Renforcer les équipes de R&D sur le logiciel, en collaboration avec le designer')).toBe('fr')
    expect(detectLang('Led the team of engineers building the reporting product for our clients')).toBe('en')
    expect(detectLang('TypeScript')).toBe(null)
  })

  it('localizes headings, languages and dates but not free text', () => {
    const cv = localizeCV(sampleCV(), 'fr')
    expect(cv.settings.language).toBe('fr')
    expect(cv.sections.map((s) => s.title)).toEqual(['Profil', 'Expérience professionnelle', 'Formation', 'Compétences', 'Langues'])
    expect(cv.sections[1].entries[0].start).toBe('mars 2021')
    expect(cv.sections[4].tags.map((t) => `${t.name} (${t.detail})`)).toEqual([
      'Français (Langue maternelle)',
      'Anglais (Courant)',
      'Allemand (Notions)',
    ])
    expect(cv.sections[0].text).toBe(sampleCV().sections[0].text)
    const back = localizeCV(cv, 'en')
    expect(back.sections.map((s) => s.title)).toEqual(['Summary', 'Experience', 'Education', 'Skills', 'Languages'])
  })

  it('finds text in the other language and writes translations back', () => {
    const cv = sampleCV()
    cv.sections[1].entries[1].description = '- Développer une API de réservation pour les clients de la plateforme'
    expect(dominantLang(cv)).toBe('en')
    const foreign = foreignItems(cv, 'en')
    expect(foreign.map((f) => f.label)).toEqual(['Software Engineer'])
    const items = textItems(cv)
    const out = applyTextItems(cv, { [foreign[0].id]: '- Built a booking API for the platform customers', headline: 'Lead' })
    expect(out.sections[1].entries[1].description).toBe('- Built a booking API for the platform customers')
    expect(out.profile.headline).toBe('Lead')
    expect(items.length).toBeGreaterThan(5)
  })
})
