import { useEffect, useRef, useState } from 'react'
import type { CV, Settings } from './types'
import { useCvStore } from './state'
import { Preview, type FitInfo } from './components/Preview'
import { Editor, type EditorTarget } from './components/Editor'
import { DesignPanel } from './components/DesignPanel'
import { AtsPanel, atsChecks } from './components/AtsPanel'
import { ImportDialog } from './components/ImportDialog'
import { FixAllDialog } from './components/FixAllDialog'
import { mergeImport } from './lib/merge'
import { ai } from './lib/ai'
import { sampleCV } from './sample'
import { MM_TO_PX, PAGE_MM } from './themes'

type Tab = 'content' | 'design' | 'ats'

export default function App() {
  const store = useCvStore()
  const { cv, source, update, replace } = store
  const [tab, setTab] = useState<Tab>('content')
  const [fit, setFit] = useState<FitInfo | null>(null)
  const [target, setTarget] = useState<EditorTarget | null>(null)
  const [dialog, setDialog] = useState<'import' | 'fix' | null>(null)
  const [aiState, setAiState] = useState<{ configured: boolean; model?: string } | null>(null)
  const [zoom, setZoom] = useState(0.8)
  const paneRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    ai.status()
      .then(setAiState)
      .catch(() => setAiState({ configured: false }))
  }, [])
  const aiEnabled = !!aiState?.configured

  // Fit the page preview to the pane width.
  useEffect(() => {
    const el = paneRef.current
    if (!el) return
    const ro = new ResizeObserver(() => {
      const pageW = PAGE_MM[cv.settings.pageSize].w * MM_TO_PX
      setZoom(Math.max(0.35, Math.min(1.25, (el.clientWidth - 48) / pageW)))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [cv.settings.pageSize])

  // Undo / redo shortcuts outside text fields (fields keep their native undo).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, select')) return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) store.redo()
        else store.undo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [store])

  const setSettings = (patch: Partial<Settings>) => update((c) => ({ ...c, settings: { ...c.settings, ...patch } }))

  function exportPdf() {
    const prev = document.title
    const name = cv.profile.name.trim().replace(/\s+/g, '-') || 'My'
    // Browsers use the document title as the PDF file name and title metadata.
    document.title = `${name}-CV`
    const restore = () => {
      document.title = prev
      window.removeEventListener('afterprint', restore)
    }
    window.addEventListener('afterprint', restore)
    window.print()
  }

  function downloadJson() {
    const blob = new Blob([JSON.stringify({ cv, source }, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${cv.profile.name.trim().replace(/\s+/g, '-') || 'cv'}.cv.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  async function openJson(file: File | undefined) {
    if (!file) return
    try {
      const data = JSON.parse(await file.text()) as { cv: CV; source: CV | null }
      if (!data.cv?.sections) throw new Error('Not a CV file')
      replace(data.cv, data.source ?? null)
    } catch (e) {
      alert(`Could not open this file: ${e instanceof Error ? e.message : e}`)
    }
  }

  const warnings = atsChecks(cv, fit).filter((c) => c.level === 'warn').length

  return (
    <div className="app print-reset">
      <header className="topbar no-print">
        <div className="brand">CV Builder</div>
        <div className="topbar-actions">
          <button type="button" onClick={() => setDialog('import')}>
            ⇪ Import LinkedIn
          </button>
          <button
            type="button"
            onClick={() => setDialog('fix')}
            disabled={!aiEnabled}
            title={aiEnabled ? 'Proofread the whole CV' : 'AI is not configured: start the app with ANTHROPIC_API_KEY'}
          >
            ✓ Proofread all
          </button>
          <span className="divider" />
          <button type="button" onClick={store.undo} disabled={!store.canUndo} title="Undo (Ctrl+Z)">
            ↶
          </button>
          <button type="button" onClick={store.redo} disabled={!store.canRedo} title="Redo (Ctrl+Shift+Z)">
            ↷
          </button>
          <details className="more">
            <summary>More</summary>
            <div className="menu">
              <button type="button" onClick={downloadJson}>
                Save CV file (.json)
              </button>
              <button type="button" onClick={() => fileRef.current?.click()}>
                Open CV file…
              </button>
              <button
                type="button"
                onClick={() => confirm('Replace the current CV with the example?') && replace(sampleCV(), null)}
              >
                Load example CV
              </button>
            </div>
          </details>
          <input ref={fileRef} type="file" accept=".json" hidden onChange={(e) => openJson(e.target.files?.[0])} />
          <button type="button" className="primary" onClick={exportPdf}>
            ⤓ Export PDF
          </button>
        </div>
      </header>

      <main className="layout print-reset">
        <aside className="sidebar no-print">
          <nav className="tabs">
            <button type="button" className={tab === 'content' ? 'on' : ''} onClick={() => setTab('content')}>
              Content
            </button>
            <button type="button" className={tab === 'design' ? 'on' : ''} onClick={() => setTab('design')}>
              Style & pages
            </button>
            <button type="button" className={tab === 'ats' ? 'on' : ''} onClick={() => setTab('ats')}>
              ATS check {warnings > 0 && <span className="badge">{warnings}</span>}
            </button>
          </nav>
          {aiState && !aiEnabled && tab === 'content' && (
            <div className="notice">
              AI proofreading and rephrasing are off. Start the app with <code>ANTHROPIC_API_KEY</code> set to turn them on.
            </div>
          )}
          <div className="sidebar-body">
            {tab === 'content' && <Editor cv={cv} source={source} update={update} aiEnabled={aiEnabled} target={target} />}
            {tab === 'design' && <DesignPanel cv={cv} fit={fit} setSettings={setSettings} />}
            {tab === 'ats' && <AtsPanel cv={cv} fit={fit} />}
          </div>
        </aside>

        <section className="preview-pane print-reset" ref={paneRef}>
          <div className="preview-status no-print">
            {fit && (
              <span className={fit.overflow ? 'bad' : 'good'}>
                {fit.overflow
                  ? `Too long: needs ${fit.pageCount} pages at the most compact size (limit ${cv.settings.maxPages}). Hide or shorten some items.`
                  : `${fit.pageCount} of ${cv.settings.maxPages} page${cv.settings.maxPages > 1 ? 's' : ''} max · fits`}
              </span>
            )}
            <span className="hint">This preview is exactly what the PDF will look like.</span>
          </div>
          <Preview
            cv={cv}
            zoom={zoom}
            onFit={setFit}
            onSelect={(t) => {
              setTab('content')
              setTarget({ ...t })
            }}
          />
        </section>
      </main>

      {dialog === 'import' && (
        <ImportDialog
          current={cv}
          hasSource={!!source}
          aiEnabled={aiEnabled}
          onClose={() => setDialog(null)}
          onImport={(next, mode) => {
            replace(mode === 'merge' ? mergeImport(cv, source, next) : { ...next, settings: cv.settings }, next)
            setDialog(null)
            setTab('content')
          }}
        />
      )}
      {dialog === 'fix' && <FixAllDialog cv={cv} onApply={(fn) => update(fn)} onClose={() => setDialog(null)} />}
    </div>
  )
}
