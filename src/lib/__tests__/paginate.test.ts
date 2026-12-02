import { describe, expect, it } from 'vitest'
import { fitDensity, paginate } from '../paginate'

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
