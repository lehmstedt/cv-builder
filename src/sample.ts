import type { CV } from './types'
import { DEFAULT_SETTINGS } from './lib/linkedin'
import { newEntry, newSection, newTag } from './lib/model'

/** A fictional example so the app is not empty before the first import. */
export function sampleCV(): CV {
  const summary = newSection('summary', 'sec_summary')
  summary.text =
    'Product-minded software engineer with 8 years of experience building web platforms used by millions. I enjoys turning messy requirements into simple, reliable products and mentoring teams along the way.'

  const exp = newSection('experience', 'sec_experience')
  exp.entries = [
    newEntry({
      title: 'Senior Software Engineer',
      organization: 'Northwind Analytics',
      location: 'Lyon, France',
      start: 'Mar 2021',
      current: true,
      description:
        '- Lead a team of 5 engineers building the self-service reporting product.\n- Cut dashboard load time by 60% by redesigning the query cache.\n- Introduced design reviews and on-call runbooks across 3 teams.',
    }),
    newEntry({
      title: 'Software Engineer',
      organization: 'Contoso Travel',
      location: 'Paris, France',
      start: 'Sep 2017',
      end: 'Feb 2021',
      description:
        '- Build the booking API handling 2M requests per day.\n- Migrated the monolith payment flow to an event-driven service with zero downtime.\n- Mentor 4 junior developers.',
    }),
    newEntry({
      title: 'Software Engineering Intern',
      organization: 'Fabrikam',
      location: 'Grenoble, France',
      start: 'Feb 2017',
      end: 'Aug 2017',
      description: '- Developed internal tooling for test automation in Python.',
    }),
  ]

  const edu = newSection('education', 'sec_education')
  edu.entries = [
    newEntry({
      title: 'MSc Computer Science',
      organization: 'Université Grenoble Alpes',
      start: '2015',
      end: '2017',
    }),
  ]

  const skills = newSection('skills', 'sec_skills')
  skills.tags = ['TypeScript', 'React', 'Node.js', 'PostgreSQL', 'AWS', 'System design', 'Team leadership'].map((name) =>
    newTag({ name }),
  )

  const langs = newSection('languages', 'sec_languages')
  langs.tags = [
    newTag({ name: 'French', detail: 'Native' }),
    newTag({ name: 'English', detail: 'Full professional' }),
    newTag({ name: 'German', detail: 'Elementary' }),
  ]

  return {
    profile: {
      name: 'Alex Martin',
      headline: 'Senior Software Engineer',
      email: 'alex.martin@example.com',
      phone: '+33 6 00 00 00 00',
      location: 'Lyon, France',
      website: '',
      linkedin: 'linkedin.com/in/alex-martin-example',
    },
    sections: [summary, exp, edu, skills, langs],
    settings: { ...DEFAULT_SETTINGS },
  }
}
