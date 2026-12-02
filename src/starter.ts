import type { CV, Entry } from './types'
import { DEFAULT_SETTINGS } from './lib/linkedin'
import { newEntry, newSection, newTag } from './lib/model'

/**
 * Sébastien's hand-built CV (October 2026), used as the starting content.
 * Phone and email are left out on purpose: this file is public. Type them in
 * the editor once and they stay in your browser only.
 */
export function starterCV(): CV {
  const summary = newSection('summary', 'sec_profile')
  summary.title = 'Profile'
  summary.text =
    'Technical Lead with nine years of experience building reliable, maintainable systems with .NET, Angular and Vue.js. I practice Clean Architecture, Domain-Driven Design and TDD, and I lead by example through code reviews and refactoring.'

  const skillGroup = (id: string, title: string, names: string[]) => {
    const s = newSection('skills', id)
    s.title = title
    s.tags = names.map((name) => newTag({ name }))
    return s
  }
  const frameworks = skillGroup('sec_frameworks', 'Languages and frameworks', ['.NET', 'Angular', 'Vue.js', 'Spring Boot', 'C++', 'RxJS'])
  const data = skillGroup('sec_data', 'Data', ['SQL Server', 'PostgreSQL', 'EF Core', 'Dapper', 'Firebase', 'CosmosDb'])
  const cloud = skillGroup('sec_cloud', 'Cloud and DevOps', ['.NET Aspire', 'Azure DevOps', 'Azure Service Bus', 'Azure B2C', 'Docker', 'CI/CD'])
  const practices = skillGroup('sec_practices', 'Practices', [
    'Hands-on technical leadership',
    'TDD',
    'Clean Architecture',
    'DDD',
    'SOLID',
    'CQRS',
    'Event Sourcing',
    'pair programming',
    'Scrum',
    'Kanban',
  ])

  const edu = newSection('education', 'sec_education')
  edu.entries = [
    newEntry({
      id: 'ent_esiea',
      title: 'Engineering school: virtual reality and real-time 3D rendering',
      organization: 'ESIEA',
      start: '2012',
      end: '2017',
    }),
  ]

  const langs = newSection('languages', 'sec_languages')
  langs.tags = [newTag({ name: 'French', detail: 'native' }), newTag({ name: 'English', detail: 'working proficiency' })]

  const job = (id: string, e: Partial<Entry>) => newEntry({ id, location: 'Montréal, Québec', ...e })
  const exp = newSection('experience', 'sec_experience')
  exp.entries = [
    job('ent_akur8_lead', { title: 'Technical Lead', organization: 'AKUR8', start: 'Feb 2026', current: true }),
    job('ent_akur8_senior', {
      title: 'Senior Software Developer',
      organization: 'AKUR8',
      start: 'Apr 2025',
      end: 'Feb 2026',
      description: [
        'Worked on a next-generation reserving platform for actuaries, full-stack, collaborating with teams around the world.',
        '- Co-led daily standups, refinement sessions and retrospectives with product managers.',
        '- Advocated for involving developers in slicing features into user stories, focusing on value first, measurable outcomes and small, parallelizable pieces.',
        '- Coordinated large refactoring projects with other squads.',
        '- Built features using personal AI workflows and contributed to the company’s AI transformation initiative.',
        '- Reduced technical debt and code entropy through AI-assisted refactoring, and regularly refactored large backend components using use cases and the ports-and-adapters pattern, with testability in mind.',
        '- Pushed for Clean Architecture, rich domain models and consistent patterns through code reviews focused on quality, cohesion and encapsulation, and introduced it in both the frontend and backend. Domain design emerges from TDD.',
        '- Owned several backend APIs: refactored them, improved their readability and made them multiprotocol (JSON and MessagePack).',
      ].join('\n'),
    }),
    job('ent_sir', {
      title: 'Full Stack Web Developer',
      organization: 'SIR Solutions (now Ravyx)',
      start: 'Oct 2022',
      end: 'Dec 2024',
      description: [
        'Joined the pilot project Sttor, a point-of-sale solution for small and mid-sized grocery stores, as part of a self-organized agile team that applied Scrum rigorously.',
        '- Promoted pair programming alongside code review, helped the Product Owner slice features into user stories, and proposed good practices, especially in software testing.',
        '- Practiced TDD in a complex domain with many interacting business rules (promotions, accounting, taxes, regional laws).',
        '- Worked on event-based inventory management, including consistency resolution and state reconstruction.',
        '- Built offline web features with IndexedDB, including synchronization and data retention strategies.',
        '- Developed and maintained ETLs for data aggregation in business analytics.',
        '- Refactored and maintained the TCP communication layer with unattended payment terminals, and added resilience through request replay and automatic rebuilding of malformed invoices from several external systems.',
        '- Built Azure dashboards for monitoring, alerts and production KPIs.',
        '- Maintained Azure DevOps CI/CD pipelines and gradually moved to infrastructure as code.',
        '- Deployed to production every two weeks across on-premises, cloud and potentially offline remote machines.',
        'Stack: Vue.js, .NET, SQL Server, Docker, Azure DevOps',
      ].join('\n'),
    }),
    job('ent_odq', {
      title: 'Analyste Programmeur (Analyst Programmer)',
      organization: 'Ordre des dentistes du Québec',
      start: 'Sep 2019',
      end: 'Oct 2022',
      description: [
        'Joined as an SII Canada consultant on the full rebuild of the Order’s information system (member portal and back office), then was hired to support the features already built and to add new ones.',
        '- Analyzed new features to propose technical designs and slice them into user stories.',
        '- Supported users in Kanban under the Technical Director: gathering needs, prioritizing requests and triaging bugs.',
        '- Maintained CI/CD pipelines and deployed to production continuously.',
        '- Delivered a real-time experience with Firebase and RxJS.',
        '- Used Azure Service Bus for CQRS (Command Query Responsibility Segregation).',
        '- Used Event Sourcing to investigate production incidents and provide emergency workarounds.',
        '- Integrated third-party authentication with Azure B2C for single sign-on (SSO).',
        '- Rebuilt desynchronized views for ETL use cases (aggregations and dashboards).',
        'Stack: Angular, .NET, SQL Server, Firebase, CosmosDb, Azure DevOps',
      ].join('\n'),
    }),
    job('ent_nectari', {
      title: 'Software Designer',
      organization: 'Nectari Software',
      start: 'Dec 2024',
      end: 'Mar 2025',
      compact: true,
      description:
        'Contributed to the UI redesign of Nectari, a business intelligence product (Sage Enterprise Intelligence), built the related features and earned six product certifications.',
    }),
    job('ent_sii', {
      title: 'Full Stack Web Developer',
      organization: 'SII Canada',
      start: 'Mar 2019',
      end: 'Aug 2019',
      compact: true,
      description:
        'Built an HR application for qualifying and selecting candidates, from project start to CI/CD, with Office 365 (Graph API) integration and 90% code coverage.',
    }),
    job('ent_orange', {
      title: 'Full Stack Web Developer',
      organization: 'Orange (via SII Ouest, Rennes, France)',
      location: 'Rennes, France',
      start: 'Oct 2017',
      end: 'Mar 2019',
      compact: true,
      description:
        'Maintained QOS, a network service quality tool, and ROSE, a digital TV core network component, with Angular and Spring Boot.',
    }),
    job('ent_dassault', {
      title: 'R&D Intern, 3DExperienCity',
      organization: 'Dassault Systèmes',
      location: '',
      start: 'Mar 2017',
      end: 'Sep 2017',
      compact: true,
      description:
        'Turned an FME prototype into a C++ proof of concept that generates 3D roads and environments from geographic data.',
    }),
  ]

  return {
    profile: {
      name: 'Sébastien Lehmstedt',
      headline: 'Technical Lead · Software Craftsmanship Enthusiast',
      email: '',
      phone: '',
      location: 'Montréal, Québec',
      website: '',
      linkedin: 'linkedin.com/in/sebastien-lehmstedt',
    },
    sections: [summary, exp, frameworks, data, cloud, practices, edu, langs],
    settings: { ...DEFAULT_SETTINGS, theme: 'sidebar', accent: '#1f3864', pageSize: 'Letter', maxPages: 1, language: 'en' },
  }
}
