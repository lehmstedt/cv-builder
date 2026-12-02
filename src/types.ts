export type SectionKind =
  | 'summary'
  | 'experience'
  | 'education'
  | 'skills'
  | 'languages'
  | 'certifications'
  | 'projects'
  | 'volunteering'
  | 'honors'
  | 'publications'
  | 'courses'
  | 'custom'

/** How a section is laid out on the page. */
export type SectionLayout = 'entries' | 'text' | 'tags'

export interface Entry {
  id: string
  /** Job title, degree, certification name, project name... */
  title: string
  /** Company, school, issuing authority... */
  organization: string
  location: string
  start: string
  end: string
  /** True when this is an ongoing role (drives present-tense wording). */
  current: boolean
  /** Free text. Lines starting with "-", "•" or "*" render as bullets. */
  description: string
  url: string
  hidden: boolean
  /** Shown as one line under "Earlier experience" to save space. */
  compact?: boolean
}

export interface Tag {
  id: string
  name: string
  /** e.g. language proficiency */
  detail: string
  hidden: boolean
}

export interface Section {
  id: string
  kind: SectionKind
  title: string
  layout: SectionLayout
  hidden: boolean
  text: string
  entries: Entry[]
  tags: Tag[]
}

export interface Profile {
  name: string
  headline: string
  email: string
  phone: string
  location: string
  website: string
  linkedin: string
}

export type PageSize = 'A4' | 'Letter'

export interface Settings {
  theme: string
  accent: string
  pageSize: PageSize
  maxPages: number
  /** Language the CV is written in (headings, dates, AI wording). */
  language?: 'en' | 'fr'
}

export interface CV {
  profile: Profile
  sections: Section[]
  settings: Settings
}

/** A path to one editable text field, used by AI suggestions and "revert to LinkedIn". */
export type FieldRef =
  | { kind: 'profile'; field: keyof Profile }
  | { kind: 'sectionText'; sectionId: string }
  | { kind: 'entry'; sectionId: string; entryId: string; field: 'title' | 'organization' | 'description' }
