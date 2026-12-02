import type { CV, Entry, Section, Tag } from '../types'
import { cloneCV } from './model'

/**
 * Re-importing LinkedIn keeps LinkedIn as the source of truth for anything
 * you have NOT touched, while preserving your edits, your hidden items, the
 * order you chose and anything you deleted on purpose.
 *
 * `oldSource` is the LinkedIn snapshot the current CV was built from.
 */
export function mergeImport(current: CV, oldSource: CV | null, next: CV): CV {
  if (!oldSource) return { ...cloneCV(next), settings: current.settings }
  const out = cloneCV(current)

  for (const k of Object.keys(next.profile) as (keyof CV['profile'])[]) {
    if (current.profile[k] === oldSource.profile[k]) out.profile[k] = next.profile[k]
  }

  const oldSections = new Map(oldSource.sections.map((s) => [s.id, s]))
  for (const ns of next.sections) {
    const cs = out.sections.find((s) => s.id === ns.id)
    const os = oldSections.get(ns.id)
    if (!cs) {
      if (!os) out.sections.push(cloneCV({ ...next, sections: [ns] }).sections[0])
      continue // existed before and the user removed it: respect that
    }
    if (!os || cs.text === os.text) cs.text = ns.text
    cs.entries = mergeList(cs.entries, os?.entries ?? [], ns.entries, sameEntry)
    cs.tags = mergeList(cs.tags, os?.tags ?? [], ns.tags, sameTag)
  }
  return out
}

function sameEntry(a: Entry, b: Entry) {
  return (
    a.title === b.title &&
    a.organization === b.organization &&
    a.location === b.location &&
    a.start === b.start &&
    a.end === b.end &&
    a.current === b.current &&
    a.description === b.description &&
    a.url === b.url
  )
}
function sameTag(a: Tag, b: Tag) {
  return a.name === b.name && a.detail === b.detail
}

function mergeList<T extends { id: string; hidden: boolean }>(
  current: T[],
  old: T[],
  next: T[],
  same: (a: T, b: T) => boolean,
): T[] {
  const oldById = new Map(old.map((x) => [x.id, x]))
  const nextById = new Map(next.map((x) => [x.id, x]))
  const result: T[] = []
  for (const c of current) {
    const o = oldById.get(c.id)
    const n = nextById.get(c.id)
    const edited = !o || !same(c, o)
    if (n) result.push(edited ? c : { ...n, hidden: c.hidden })
    else if (edited) result.push(c) // user-made or user-edited: keep
    // else: removed from LinkedIn and untouched here -> drop
  }
  next.forEach((n, i) => {
    if (result.some((r) => r.id === n.id) || oldById.has(n.id)) return
    // New on LinkedIn: insert next to its neighbour in LinkedIn's order.
    const after = next.slice(0, i).reverse().find((p) => result.some((r) => r.id === p.id))
    const idx = after ? result.findIndex((r) => r.id === after.id) + 1 : 0
    result.splice(idx, 0, n)
  })
  return result
}

/** Section from the LinkedIn snapshot, used for "revert to LinkedIn". */
export function sourceSection(source: CV | null, id: string): Section | undefined {
  return source?.sections.find((s) => s.id === id)
}
