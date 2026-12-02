export interface BlockMeasure {
  height: number
  /** Keep this block on the same page as the next one (e.g. a section heading). */
  keepWithNext: boolean
}

/** Greedy pagination: returns block indices per page. Blocks are never split. */
export function paginate(blocks: BlockMeasure[], pageHeight: number): number[][] {
  const pages: number[][] = [[]]
  let used = 0
  let i = 0
  while (i < blocks.length) {
    // A group is a run of keep-with-next blocks plus the block that ends it.
    const group: number[] = [i]
    let h = blocks[i].height
    while (blocks[group[group.length - 1]].keepWithNext && group[group.length - 1] + 1 < blocks.length) {
      const j = group[group.length - 1] + 1
      group.push(j)
      h += blocks[j].height
    }
    const page = pages[pages.length - 1]
    if (used + h > pageHeight + 0.5 && page.length > 0) {
      pages.push([])
      used = 0
    }
    pages[pages.length - 1].push(...group)
    used += h
    i = group[group.length - 1] + 1
  }
  return pages
}

export interface FitResult {
  density: number
  pages: number[][]
  /** True when even the most compact setting can't respect the page limit. */
  overflow: boolean
  /** How full the last page is, 0..1. */
  lastPageFill: number
}

/**
 * Finds the most comfortable density (bigger text, more air) that still fits
 * within `maxPages`. It also prefers fewer pages when that only costs a little
 * density, so you never end up with a near-empty last page.
 *
 * `layout(d)` returns measured blocks and page content height at density d (0 = tightest, 1 = roomiest).
 */
export function fitDensity(
  layout: (density: number) => { blocks: BlockMeasure[]; pageHeight: number },
  maxPages: number,
  { minComfortable = 0.4, steps = 7 } = {},
): FitResult {
  const run = (d: number) => {
    const { blocks, pageHeight } = layout(d)
    const pages = paginate(blocks, pageHeight)
    const last = pages[pages.length - 1] ?? []
    const lastH = last.reduce((s, i) => s + blocks[i].height, 0)
    return { density: d, pages, lastPageFill: Math.min(1, lastH / pageHeight) }
  }

  const bestFor = (target: number) => {
    const top = run(1)
    if (top.pages.length <= target) return top
    const bottom = run(0)
    if (bottom.pages.length > target) return null
    let lo = bottom
    let loD = 0
    let hiD = 1
    for (let s = 0; s < steps; s++) {
      const mid = (loD + hiD) / 2
      const r = run(mid)
      if (r.pages.length <= target) {
        lo = r
        loD = mid
      } else hiD = mid
    }
    return lo
  }

  const limit = Math.max(1, Math.floor(maxPages))
  for (let p = 1; p < limit; p++) {
    const r = bestFor(p)
    if (r && r.density >= minComfortable) return { ...r, overflow: false }
  }
  const r = bestFor(limit)
  if (r) return { ...r, overflow: false }
  return { ...run(0), overflow: true }
}
