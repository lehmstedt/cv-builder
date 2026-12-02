import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { CV } from '../types'
import { buildBlocks, type CvBlock } from './cvBlocks'
import { fitDensity, fitGeneric, paginateSidebar, type SidebarPage } from '../lib/paginate'
import { MM_TO_PX, PAGE_MM, densityVars, getTheme } from '../themes'

export interface FitInfo {
  density: number
  overflow: boolean
  lastPageFill: number
  pageCount: number
}

interface Props {
  cv: CV
  zoom: number
  onFit?: (fit: FitInfo) => void
  onSelect?: (target: NonNullable<CvBlock['target']>) => void
}

function cssVars(cv: CV, density: number): Record<string, string | number> {
  const theme = getTheme(cv.settings.theme)
  const v = densityVars(theme, density)
  const page = PAGE_MM[cv.settings.pageSize]
  return {
    '--fs': `${v.fontSize}pt`,
    '--lh': v.lineHeight,
    '--sp': `${v.spacing}pt`,
    '--margin': `${v.margin}mm`,
    '--page-w': `${page.w}mm`,
    '--page-h': `${page.h}mm`,
    '--accent': cv.settings.accent,
    '--side-w': `${theme.sidebar?.width ?? 0}mm`,
    '--col-gap': `${theme.sidebar?.gap ?? 0}mm`,
  }
}

type Layout = { kind: 'single'; pages: number[][] } | { kind: 'sidebar'; pages: SidebarPage[] }

/**
 * Renders the CV as real pages. The same DOM is what gets printed to PDF,
 * so the preview always matches the export.
 *
 * Hidden copies of the content are laid out at different densities to find
 * the roomiest settings that still respect the page limit.
 */
export function Preview({ cv, zoom, onFit, onSelect }: Props) {
  const theme = getTheme(cv.settings.theme)
  const docLayout = theme.layout ?? 'single'
  const blocks = useMemo(() => buildBlocks(cv, docLayout), [cv, docLayout])
  const fullRef = useRef<HTMLDivElement>(null)
  const sideRef = useRef<HTMLDivElement>(null)
  const mainRef = useRef<HTMLDivElement>(null)
  const [fontsVersion, setFontsVersion] = useState(0)
  const [result, setResult] = useState<{ density: number; layout: Layout } | null>(null)

  useEffect(() => {
    const bump = () => setFontsVersion((v) => v + 1)
    document.fonts?.ready.then(bump)
    document.fonts?.addEventListener?.('loadingdone', bump)
    return () => document.fonts?.removeEventListener?.('loadingdone', bump)
  }, [])

  useLayoutEffect(() => {
    const full = fullRef.current
    if (!full) return
    const page = PAGE_MM[cv.settings.pageSize]
    const containers = [full, sideRef.current, mainRef.current].filter(Boolean) as HTMLDivElement[]

    const prepare = (d: number) => {
      const vars = cssVars(cv, d)
      for (const el of containers) for (const [k, val] of Object.entries(vars)) el.style.setProperty(k, String(val))
      const marginMm = densityVars(theme, d).margin
      const fullW = (page.w - 2 * marginMm) * MM_TO_PX
      const sideW = (theme.sidebar?.width ?? 0) * MM_TO_PX
      const gapW = (theme.sidebar?.gap ?? 0) * MM_TO_PX
      full.style.width = `${fullW}px`
      if (sideRef.current) sideRef.current.style.width = `${sideW}px`
      if (mainRef.current) mainRef.current.style.width = `${fullW - sideW - gapW}px`
      // 1px safety so rounding never pushes a line off the page
      return (page.h - 2 * marginMm) * MM_TO_PX - 1
    }
    const heights = (el: HTMLDivElement | null) =>
      el ? (Array.from(el.firstElementChild!.children) as HTMLElement[]).map((c) => c.getBoundingClientRect().height) : []

    let fit: FitInfo
    if (docLayout === 'sidebar') {
      const r = fitGeneric((d) => {
        const pageHeight = prepare(d)
        const hf = heights(full)
        const hs = heights(sideRef.current)
        const hm = heights(mainRef.current)
        const measures = blocks.map((b, i) => ({
          area: b.area,
          keepWithNext: b.keepWithNext,
          full: hf[i] ?? 0,
          side: hs[i] ?? 0,
          main: hm[i] ?? 0,
        }))
        const pages = paginateSidebar(measures, pageHeight)
        const last = pages[pages.length - 1]
        const lastH = last.main.reduce((s, i) => s + (last.columns ? measures[i].main : measures[i].full), 0)
        const avail = last.columns ? pageHeight - (last.header !== null ? measures[last.header].full : 0) : pageHeight
        return { pages, lastPageFill: Math.min(1, lastH / avail) }
      }, cv.settings.maxPages)
      setResult({ density: r.density, layout: { kind: 'sidebar', pages: r.pages } })
      fit = { density: r.density, overflow: r.overflow, lastPageFill: r.lastPageFill, pageCount: r.pages.length }
    } else {
      const r = fitDensity((d) => {
        const pageHeight = prepare(d)
        const h = heights(full)
        return { blocks: blocks.map((b, i) => ({ height: h[i] ?? 0, keepWithNext: b.keepWithNext })), pageHeight }
      }, cv.settings.maxPages)
      setResult({ density: r.density, layout: { kind: 'single', pages: r.pages } })
      fit = { density: r.density, overflow: r.overflow, lastPageFill: r.lastPageFill, pageCount: r.pages.length }
    }
    onFit?.(fit)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocks, cv.settings, fontsVersion, docLayout])

  const density = result?.density ?? 0.5
  const pageStyle = cssVars(cv, density) as CSSProperties
  const cls = `cv cv-page theme-${theme.id} layout-${docLayout}`

  const render = (i: number) => {
    const b = blocks[i]
    if (!b) return null
    return (
      <div className="cv-block" key={b.key} onClick={() => b.target && onSelect?.(b.target)}>
        {b.node}
      </div>
    )
  }

  let pages: React.ReactNode[]
  const layout = result?.layout
  if (layout?.kind === 'sidebar' && docLayout === 'sidebar' && layout.pages.every((p) => [...p.side, ...p.main].every((i) => blocks[i]))) {
    pages = layout.pages.map((p, n) => (
      <div key={n} className={cls} style={pageStyle} data-page={n + 1}>
        <div className="cv-page-inner">
          {p.header !== null && render(p.header)}
          {p.columns ? (
            <div className="cv-cols">
              <div className="cv-side">{p.side.map(render)}</div>
              <div className="cv-main">{p.main.map(render)}</div>
            </div>
          ) : (
            <div className="cv-main cv-main-full">{p.main.map(render)}</div>
          )}
        </div>
      </div>
    ))
  } else {
    const single =
      layout?.kind === 'single' && layout.pages.flat().length === blocks.length ? layout.pages : [blocks.map((_, i) => i)]
    pages = single.map((idx, n) => (
      <div key={n} className={cls} style={pageStyle} data-page={n + 1}>
        <div className="cv-page-inner">{idx.map(render)}</div>
      </div>
    ))
  }

  // Hidden copies, wrapped exactly like the columns on the pages so the same CSS applies.
  const measure = (ref: React.RefObject<HTMLDivElement | null>, area: string) => (
    <div className={`cv cv-measure theme-${theme.id} layout-${docLayout}`} ref={ref} aria-hidden>
      <div className={area}>
        {blocks.map((b) => (
          <div className="cv-block" key={b.key}>
            {b.node}
          </div>
        ))}
      </div>
    </div>
  )

  return (
    <>
      {/* Paper size for the PDF export; margins live inside each page. */}
      <style>{`@page { size: ${cv.settings.pageSize === 'A4' ? 'A4' : 'letter'}; margin: 0; }`}</style>
      {measure(fullRef, docLayout === 'sidebar' ? 'cv-main cv-main-full' : '')}
      {docLayout === 'sidebar' && measure(sideRef, 'cv-side')}
      {docLayout === 'sidebar' && measure(mainRef, 'cv-main')}
      <div className="cv-pages" style={{ zoom } as CSSProperties}>
        {pages}
      </div>
    </>
  )
}
