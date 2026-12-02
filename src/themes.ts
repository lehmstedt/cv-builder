export interface Range {
  min: number
  max: number
}

export interface Theme {
  id: string
  name: string
  description: string
  /** Font size (pt), line height, spacing unit (pt), page margin (mm), all interpolated by density. */
  fontSize: Range
  lineHeight: Range
  spacing: Range
  margin: Range
  defaultAccent: string
  /** Two columns on the first page (details left, experience right). */
  layout?: 'single' | 'sidebar'
  /** Sidebar width and gap, in mm. */
  sidebar?: { width: number; gap: number }
}

// Every theme uses real text (no images, no icons-as-text), standard headings
// and a natural reading order, which is what applicant tracking systems (ATS)
// parse best. Single-column themes are the safest; the Sidebar theme exports
// the left column first, then the right one (never interleaved).
export const THEMES: Theme[] = [
  {
    id: 'sidebar',
    name: 'Sidebar',
    description: 'Two columns: contact, profile, skills and education on the left, experience on the right.',
    fontSize: { min: 8.2, max: 10.4 },
    lineHeight: { min: 1.14, max: 1.34 },
    spacing: { min: 1.5, max: 6 },
    margin: { min: 9, max: 16 },
    defaultAccent: '#1f3864',
    layout: 'sidebar',
    sidebar: { width: 50, gap: 7 },
  },
  {
    id: 'modern',
    name: 'Modern',
    description: 'Clean sans-serif, coloured name and headings.',
    fontSize: { min: 8.4, max: 10.8 },
    lineHeight: { min: 1.2, max: 1.42 },
    spacing: { min: 2, max: 7 },
    margin: { min: 10, max: 18 },
    defaultAccent: '#2463eb',
  },
  {
    id: 'classic',
    name: 'Classic',
    description: 'Serif, centred header, ruled headings. Safe for any industry.',
    fontSize: { min: 8.8, max: 11.4 },
    lineHeight: { min: 1.18, max: 1.4 },
    spacing: { min: 2, max: 7 },
    margin: { min: 11, max: 20 },
    defaultAccent: '#1f2937',
  },
  {
    id: 'compact',
    name: 'Compact',
    description: 'Dense and efficient. Fits the most on a page.',
    fontSize: { min: 7.8, max: 10 },
    lineHeight: { min: 1.15, max: 1.35 },
    spacing: { min: 1.5, max: 5 },
    margin: { min: 8, max: 14 },
    defaultAccent: '#0f766e',
  },
  {
    id: 'elegant',
    name: 'Elegant',
    description: 'Display serif headings with a light sans body.',
    fontSize: { min: 8.6, max: 10.8 },
    lineHeight: { min: 1.22, max: 1.45 },
    spacing: { min: 2.2, max: 7.5 },
    margin: { min: 11, max: 19 },
    defaultAccent: '#9f1239',
  },
  {
    id: 'minimal',
    name: 'Minimal',
    description: 'Quiet and airy, grey headings, no rules.',
    fontSize: { min: 8.4, max: 10.6 },
    lineHeight: { min: 1.22, max: 1.45 },
    spacing: { min: 2, max: 7 },
    margin: { min: 10, max: 18 },
    defaultAccent: '#334155',
  },
]

export const ACCENTS = ['#1f3864', '#2463eb', '#0f766e', '#15803d', '#9f1239', '#b45309', '#6d28d9', '#334155', '#111827']

export function getTheme(id: string): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0]
}

const lerp = (r: Range, d: number) => r.min + (r.max - r.min) * d

export function densityVars(theme: Theme, density: number) {
  return {
    fontSize: lerp(theme.fontSize, density),
    lineHeight: lerp(theme.lineHeight, density),
    spacing: lerp(theme.spacing, density),
    margin: lerp(theme.margin, density),
  }
}

export const PAGE_MM = {
  A4: { w: 210, h: 297 },
  Letter: { w: 215.9, h: 279.4 },
} as const

export const MM_TO_PX = 96 / 25.4
