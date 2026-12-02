import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { CV } from '../types'
import { buildBlocks, type CvBlock } from './cvBlocks'
import { fitDensity, type FitResult } from '../lib/paginate'
import { MM_TO_PX, PAGE_MM, densityVars, getTheme } from '../themes'

export interface FitInfo extends FitResult {
  pageCount: number
}

interface Props {
  cv: CV
  zoom: number
  onFit?: (fit: FitInfo) => void
  onSelect?: (target: NonNullable<CvBlock['target']>) => void
}

function cssVars(cv: CV, density: number): CSSProperties {
  const v = densityVars(getTheme(cv.settings.theme), density)
  const page = PAGE_MM[cv.settings.pageSize]
  return {
    '--fs': `${v.fontSize}pt`,
    '--lh': v.lineHeight,
    '--sp': `${v.spacing}pt`,
    '--margin': `${v.margin}mm`,
    '--page-w': `${page.w}mm`,
    '--page-h': `${page.h}mm`,
    '--accent': cv.settings.accent,
  } as CSSProperties
}

/**
 * Renders the CV as real pages. The same DOM is what gets printed to PDF,
 * so the preview always matches the export.
 *
 * A hidden copy of the content is laid out at different densities to find
 * the roomiest settings that still respect the page limit.
 */
export function Preview({ cv, zoom, onFit, onSelect }: Props) {
  const blocks = useMemo(() => buildBlocks(cv), [cv])
  const measureRef = useRef<HTMLDivElement>(null)
  const [fontsVersion, setFontsVersion] = useState(0)
  const [fit, setFit] = useState<FitResult | null>(null)
  const theme = cv.settings.theme

  useEffect(() => {
    const bump = () => setFontsVersion((v) => v + 1)
    document.fonts?.ready.then(bump)
    document.fonts?.addEventListener?.('loadingdone', bump)
    return () => document.fonts?.removeEventListener?.('loadingdone', bump)
  }, [])

  useLayoutEffect(() => {
    const el = measureRef.current
    if (!el) return
    const page = PAGE_MM[cv.settings.pageSize]
    const children = Array.from(el.children) as HTMLElement[]
    const result = fitDensity((d) => {
      const vars = cssVars(cv, d) as Record<string, string | number>
      for (const [k, val] of Object.entries(vars)) el.style.setProperty(k, String(val))
      const marginMm = densityVars(getTheme(theme), d).margin
      el.style.width = `${(page.w - 2 * marginMm) * MM_TO_PX}px`
      const measures = children.map((c, i) => ({
        height: c.getBoundingClientRect().height,
        keepWithNext: blocks[i]?.keepWithNext ?? false,
      }))
      // 1px safety so rounding never pushes a line off the page
      return { blocks: measures, pageHeight: (page.h - 2 * marginMm) * MM_TO_PX - 1 }
    }, cv.settings.maxPages)
    setFit(result)
    onFit?.({ ...result, pageCount: result.pages.length })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocks, cv.settings, fontsVersion])

  const density = fit?.density ?? 0.5
  const pages = fit && fit.pages.flat().length === blocks.length ? fit.pages : [blocks.map((_, i) => i)]

  return (
    <>
      {/* Paper size for the PDF export; margins live inside each page. */}
      <style>{`@page { size: ${cv.settings.pageSize === 'A4' ? 'A4' : 'letter'}; margin: 0; }`}</style>
      <div className={`cv cv-measure theme-${theme}`} ref={measureRef} aria-hidden>
        {blocks.map((b) => (
          <div className="cv-block" key={b.key}>
            {b.node}
          </div>
        ))}
      </div>
      <div className="cv-pages" style={{ zoom } as CSSProperties}>
        {pages.map((idx, p) => (
          <div key={p} className={`cv cv-page theme-${theme}`} style={cssVars(cv, density)} data-page={p + 1}>
            <div className="cv-page-inner">
              {idx.map((i) => {
                const b = blocks[i]
                return (
                  <div
                    className="cv-block"
                    key={b.key}
                    onClick={() => b.target && onSelect?.(b.target)}
                    title={b.target ? 'Click to edit' : undefined}
                  >
                    {b.node}
                  </div>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </>
  )
}
