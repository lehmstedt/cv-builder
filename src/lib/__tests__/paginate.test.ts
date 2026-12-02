import { describe, expect, it } from 'vitest'
import { fitDensity, paginate, paginateSidebar } from '../paginate'

const b = (height: number, keepWithNext = false) => ({ height, keepWithNext })

describe('paginate', () => {
  it('fills pages greedily', () => {
    expect(paginate([b(40), b(40), b(40)], 100)).toEqual([[0, 1], [2]])
  })
  it('keeps a heading with the next block', () => {
    expect(paginate([b(70), b(10, true), b(30)], 100)).toEqual([[0], [1, 2]])
  })
  it('never creates empty pages for oversized blocks', () => {
    expect(paginate([b(150), b(10)], 100)).toEqual([[0], [1]])
  })
})

describe('fitDensity', () => {
  // Content height grows linearly with density: 10 blocks of 10..20px each.
  const layout = (total: number) => (d: number) => ({
    blocks: Array.from({ length: 10 }, () => b((total / 10) * (1 + d))),
    pageHeight: 100,
  })

  it('uses the roomiest setting when everything fits', () => {
    const r = fitDensity(layout(40), 1)
    expect(r.density).toBe(1)
    expect(r.pages.length).toBe(1)
  })
  it('tightens to stay within the limit', () => {
    const r = fitDensity(layout(80), 1)
    expect(r.pages.length).toBe(1)
    expect(r.density).toBeGreaterThan(0.1)
    expect(r.density).toBeLessThan(0.3)
    expect(r.overflow).toBe(false)
  })
  it('saves a page rather than leaving a near-empty last page', () => {
    // At d=1 it needs 2 pages (120px); at d≈0.6 it fits one page comfortably.
    const r = fitDensity(layout(60), 2)
    expect(r.pages.length).toBe(1)
  })
  it('reports overflow when even the tightest setting is too long', () => {
    const r = fitDensity(layout(300), 2)
    expect(r.overflow).toBe(true)
    expect(r.pages.length).toBe(4) // 10 blocks of 30px, 3 per page
  })
})

describe('paginateSidebar', () => {
  const m = (area: 'header' | 'side' | 'main', h: number, keepWithNext = false) => ({ area, keepWithNext, side: h, main: h, full: h / 2 })
  it('puts the sidebar in the left column of page 1 and the rest of the flow on later pages', () => {
    const blocks = [m('header', 20), m('side', 30, true), m('side', 30), m('main', 10, true), m('main', 50), m('main', 50)]
    const pages = paginateSidebar(blocks, 100)
    expect(pages[0]).toEqual({ header: 0, side: [1, 2], main: [3, 4], columns: true })
    expect(pages[1]).toEqual({ header: null, side: [], main: [5], columns: false })
  })
  it('moves sidebar blocks that do not fit into the main flow', () => {
    const blocks = [m('header', 20), m('side', 50), m('side', 50), m('main', 10)]
    const pages = paginateSidebar(blocks, 100)
    expect(pages[0].side).toEqual([1])
    expect(pages.flatMap((p) => p.main)).toEqual([3, 2])
  })
})
