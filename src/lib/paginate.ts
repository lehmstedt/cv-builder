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

export interface FitResult<P = number[]> {
  density: number
  pages: P[]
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
 * `run(d)` lays the CV out at density d (0 = tightest, 1 = roomiest).
 */
export function fitGeneric<P>(
  run: (density: number) => { pages: P[]; lastPageFill: number },
  maxPages: number,
  { minComfortable = 0.4, steps = 7 } = {},
): FitResult<P> {
  const at = (d: number) => ({ density: d, ...run(d) })
  const bestFor = (target: number) => {
    const top = at(1)
    if (top.pages.length <= target) return top
    const bottom = at(0)
    if (bottom.pages.length > target) return null
    let lo = bottom
    let loD = 0
    let hiD = 1
    for (let s = 0; s < steps; s++) {
      const mid = (loD + hiD) / 2
      const r = at(mid)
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
  return { ...at(0), overflow: true }
}

/** Single-column fit: `layout(d)` returns measured blocks and the page content height. */
export function fitDensity(
  layout: (density: number) => { blocks: BlockMeasure[]; pageHeight: number },
  maxPages: number,
  opts?: { minComfortable?: number; steps?: number },
): FitResult {
  return fitGeneric((d) => {
    const { blocks, pageHeight } = layout(d)
    const pages = paginate(blocks, pageHeight)
    const last = pages[pages.length - 1] ?? []
    const lastH = last.reduce((s, i) => s + blocks[i].height, 0)
    return { pages, lastPageFill: Math.min(1, lastH / pageHeight) }
  }, maxPages, opts)
}

export interface SidebarPage {
  header: number | null
  side: number[]
  main: number[]
  /** Page 1 has two columns; later pages use the full width. */
  columns: boolean
}

export interface SidebarMeasure {
  area: 'header' | 'side' | 'main'
  keepWithNext: boolean
  /** Height in the sidebar column, the main column of page 1, and full width. */
  side: number
  main: number
  full: number
}

/**
 * Two-column pagination: the header spans the top of page 1, the sidebar
 * fills the left column of page 1 (anything that does not fit flows into the
 * main column), and the main flow continues full width on later pages.
 */
export function paginateSidebar(blocks: SidebarMeasure[], pageHeight: number): SidebarPage[] {
  const header = blocks.findIndex((b) => b.area === 'header')
  const headerH = header >= 0 ? blocks[header].full : 0
  const colH = pageHeight - headerH
  const sideIdx = blocks.map((b, i) => (b.area === 'side' ? i : -1)).filter((i) => i >= 0)
  const mainIdx = blocks.map((b, i) => (b.area === 'main' ? i : -1)).filter((i) => i >= 0)

  // Sidebar: keep whole groups (heading + first block) in the column while they fit.
  const side: number[] = []
  let used = 0
  let k = 0
  for (; k < sideIdx.length; k++) {
    let g = k
    let h = blocks[sideIdx[k]].side
    while (blocks[sideIdx[g]].keepWithNext && g + 1 < sideIdx.length) h += blocks[sideIdx[++g]].side
    if (used + h > colH + 0.5) break
    for (let j = k; j <= g; j++) side.push(sideIdx[j])
    used += h
    k = g
  }
  const flow = [...mainIdx, ...sideIdx.slice(k)]

  const pages: SidebarPage[] = [{ header: header >= 0 ? header : null, side, main: [], columns: true }]
  let avail = colH
  let usedMain = 0
  let i = 0
  while (i < flow.length) {
    const page = pages[pages.length - 1]
    const width = page.columns ? 'main' : 'full'
    const group = [flow[i]]
    let h = blocks[flow[i]][width]
    while (blocks[group[group.length - 1]].keepWithNext && i + group.length < flow.length) {
      const j = flow[i + group.length]
      group.push(j)
      h += blocks[j][width]
    }
    if (usedMain + h > avail + 0.5 && page.main.length > 0) {
      pages.push({ header: null, side: [], main: [], columns: false })
      avail = pageHeight
      usedMain = 0
      continue
    }
    page.main.push(...group)
    usedMain += h
    i += group.length
  }
  return pages
}
