import { describe, expect, it } from 'vitest'
import { cvFromLinkedInFiles, parseCsv } from '../linkedin'
import { mergeImport } from '../merge'
import { cloneCV } from '../model'

const files: Record<string, string> = {
  'Basic_LinkedInDataExport/Profile.csv':
    'First Name,Last Name,Maiden Name,Address,Birth Date,Headline,Summary,Industry,Zip Code,Geo Location,Twitter Handles,Websites,Instant Messengers\n' +
    'Jane,Doe,,,,"Data Engineer","I build pipelines.\n\n•  Fast\n* Reliable",Software,,"Paris, Île-de-France, France",,[PERSONAL:https://jane.dev],\n',
  'Positions.csv':
    'Company Name,Title,Description,Location,Started On,Finished On\n' +
    'Old Co,Intern,Did things,Lyon,Jan 2015,Jun 2015\n' +
    'Acme,Data Engineer,"- Built X\n- Ran Y","Paris, France",Mar 2020,\n' +
    'Mid Co,Developer,,Paris,Jul 2015,Feb 2020\n',
  'Education.csv': 'School Name,Start Date,End Date,Notes,Degree Name,Activities\nINSA,2010,2015,,MSc,Robotics club\n',
  'Skills.csv': 'Name\nPython\nSQL\n',
  'Languages.csv': 'Name,Proficiency\nFrench,Native or bilingual proficiency\nEnglish,Full professional proficiency\n',
  'Email Addresses.csv': 'Email Address,Confirmed,Primary,Updated On\nold@x.com,Yes,No,\njane@x.com,Yes,Yes,\n',
  'Certifications.csv': 'Notes:\n"Some LinkedIn preamble"\n\nName,Url,Authority,Started On,Finished On,License Number\nAWS SA,,Amazon,Jan 2022,,\n',
}

describe('LinkedIn export import', () => {
  const cv = cvFromLinkedInFiles(files)

  it('reads the profile', () => {
    expect(cv.profile.name).toBe('Jane Doe')
    expect(cv.profile.headline).toBe('Data Engineer')
    expect(cv.profile.email).toBe('jane@x.com')
    expect(cv.profile.location).toBe('Paris, Île-de-France, France')
    expect(cv.profile.website).toBe('https://jane.dev')
  })

  it('tidies summary text and bullets', () => {
    const summary = cv.sections.find((s) => s.kind === 'summary')!
    expect(summary.text).toBe('I build pipelines.\n- Fast\n- Reliable')
  })

  it('sorts positions newest first and marks current roles', () => {
    const exp = cv.sections.find((s) => s.kind === 'experience')!
    expect(exp.entries.map((e) => e.organization)).toEqual(['Acme', 'Mid Co', 'Old Co'])
    expect(exp.entries[0].current).toBe(true)
    expect(exp.entries[1].current).toBe(false)
  })

  it('reads skills, languages and certifications (skipping preambles)', () => {
    expect(cv.sections.find((s) => s.kind === 'skills')!.tags.map((t) => t.name)).toEqual(['Python', 'SQL'])
    expect(cv.sections.find((s) => s.kind === 'languages')!.tags.map((t) => t.detail)).toEqual(['Native', 'Full professional'])
    expect(cv.sections.find((s) => s.kind === 'certifications')!.entries[0].title).toBe('AWS SA')
  })

  it('orders sections in a standard order', () => {
    expect(cv.sections.map((s) => s.kind)).toEqual(['summary', 'experience', 'education', 'skills', 'languages', 'certifications'])
  })

  it('parseCsv returns nothing for a missing header', () => {
    expect(parseCsv('a,b\n1,2', 'Name')).toEqual([])
  })
})

describe('re-import merge', () => {
  it('keeps edits, order and deletions, takes untouched updates from LinkedIn', () => {
    const source = cvFromLinkedInFiles(files)
    const current = cloneCV(source)
    const exp = current.sections.find((s) => s.kind === 'experience')!
    exp.entries[0].description = '- Built X faster' // user edit on Acme
    exp.entries = [exp.entries[1], exp.entries[0], exp.entries[2]] // reorder
    exp.entries[2].hidden = true // hide Old Co
    current.sections = current.sections.filter((s) => s.kind !== 'certifications') // user deleted section
    current.profile.headline = 'Senior Data Engineer'

    const updated = {
      ...files,
      'Positions.csv':
        'Company Name,Title,Description,Location,Started On,Finished On\n' +
        'New Co,Lead,New job,Paris,Jan 2025,\n' +
        'Acme,Data Engineer,"- Built X\n- Ran Y\n- Added Z","Paris, France",Mar 2020,Dec 2024\n' +
        'Mid Co,Developer,Shipped stuff,Paris,Jul 2015,Feb 2020\n' +
        'Old Co,Intern,Did things,Lyon,Jan 2015,Jun 2015\n',
    }
    const next = cvFromLinkedInFiles(updated)
    const merged = mergeImport(current, source, next)
    const mexp = merged.sections.find((s) => s.kind === 'experience')!
    expect(mexp.entries.map((e) => e.organization)).toEqual(['New Co', 'Mid Co', 'Acme', 'Old Co'])
    expect(mexp.entries.find((e) => e.organization === 'Acme')!.description).toBe('- Built X faster')
    expect(mexp.entries.find((e) => e.organization === 'Mid Co')!.description).toBe('Shipped stuff')
    expect(mexp.entries.find((e) => e.organization === 'Old Co')!.hidden).toBe(true)
    expect(merged.sections.some((s) => s.kind === 'certifications')).toBe(false)
    expect(merged.profile.headline).toBe('Senior Data Engineer')
  })
})
