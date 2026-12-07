import { useEffect, useRef, useState } from 'react'
import type { CV, Settings } from './types'
import { useCvStore } from './state'
import { Preview, type FitInfo } from './components/Preview'
import { Editor, type EditorTarget } from './components/Editor'
import { DesignPanel } from './components/DesignPanel'
import { AtsPanel, atsChecks } from './components/AtsPanel'
import { ImportDialog } from './components/ImportDialog'
import { FixAllDialog } from './components/FixAllDialog'
import { TranslateDialog } from './components/TranslateDialog'
import { CvLanguageContext } from './components/AiTextField'
import { ManualAiDialog } from './components/ManualAiDialog'
import { LANG_NAMES, dominantLang, foreignItems, localizeCV, type Lang } from './lib/i18n'
import { mergeImport } from './lib/merge'
import { STATIC_MODE, ai, getBrowserKey, setBrowserKey } from './lib/ai'
import { starterCV } from './starter'
import { autoFixCv } from './lib/ats'
import { TextRoundTripDialog } from './components/TextRoundTripDialog'
import { MM_TO_PX, PAGE_MM } from './themes'

type Tab = 'content' | 'design' | 'ats'

export default function App() {
  const store = useCvStore()
  const { cv, source, update, replace, lang } = store
  const [translate, setTranslate] = useState<{ target: Lang; mode: 'new' | 'fix' } | null>(null)
  const other: Lang = lang === 'en' ? 'fr' : 'en'
  const languageName = lang === 'en' ? 'English' : 'French'
  const [tab, setTab] = useState<Tab>('content')
  const [fit, setFit] = useState<FitInfo | null>(null)
  const [target, setTarget] = useState<EditorTarget | null>(null)
  const [dialog, setDialog] = useState<'import' | 'fix' | 'text' | null>(null)
  const [aiState, setAiState] = useState<{ configured: boolean; model?: string; manual?: boolean } | null>(null)
  const [zoom, setZoom] = useState(0.8)
  const [trimming, setTrimming] = useState(false)
  const paneRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const [keyDialog, setKeyDialog] = useState(false)
  const refreshAi = () =>
    ai
      .status()
      .then(setAiState)
      .catch(() => setAiState({ configured: false }))
  useEffect(() => {
    refreshAi()
  }, [])
  const aiEnabled = !!aiState?.configured || !!aiState?.manual
  const manualAi = !!aiState?.manual && !aiState?.configured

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

  // Opinionated ATS fixes run on their own: standard headings, no emojis.
  useEffect(() => {
    if (autoFixCv(cv) !== cv) update((c) => autoFixCv(c), 'ats-auto')
  }, [cv, update])

  // Over the page limit, the oldest jobs (never the two most recent) automatically become
  // one-liners under "Earlier experience". "Shorten oldest jobs" also hides them once all are compact.
  useEffect(() => {
    if (!fit || document.fonts?.status === 'loading') return
    const exp = cv.sections.find((s) => s.kind === 'experience' && !s.hidden)
    const visible = exp?.entries.filter((e) => !e.hidden) ?? []
    const oldestFirst = [...visible].reverse().filter((e, i) => !e.current && i < visible.length - 2)
    const toCompact = oldestFirst.find((e) => !e.compact)
    const victim = fit.overflow ? (toCompact ?? (trimming ? oldestFirst[0] : undefined)) : undefined
    if (!exp || !victim) {
      if (trimming) setTrimming(false)
      return
    }
    const patch = victim === toCompact ? { compact: true } : { hidden: true }
    update(
      (c) => ({
        ...c,
        sections: c.sections.map((s) =>
          s.id === exp.id ? { ...s, entries: s.entries.map((e) => (e.id === victim.id ? { ...e, ...patch } : e)) } : s,
        ),
      }),
      'auto-trim',
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fit, trimming])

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

  const mixed = foreignItems(cv, lang)
  const warnings = atsChecks(cv, fit).filter((c) => c.level === 'warn').length

  return (
    <div className="app print-reset">
      <header className="topbar no-print">
        <div className="brand-wrap">
          <div className="brand">CV Builder</div>
          <div className="segmented lang-switch" role="group" aria-label="CV language">
            {(['en', 'fr'] as Lang[]).map((l) => (
              <button
                key={l}
                type="button"
                className={lang === l ? 'on' : ''}
                title={store.versions.includes(l) ? `${LANG_NAMES[l]} version` : `Create the ${LANG_NAMES[l]} version`}
                onClick={() => {
                  if (l === lang) return
                  if (store.versions.includes(l)) store.switchTo(l)
                  else setTranslate({ target: l, mode: 'new' })
                }}
              >
                {l.toUpperCase()}
                {!store.versions.includes(l) && <span className="plus"> +</span>}
              </button>
            ))}
          </div>
        </div>
        <div className="topbar-actions">
          <button type="button" onClick={() => setDialog('import')}>
            ⇪ Import LinkedIn
          </button>
          <button type="button" onClick={() => setDialog('text')} title="Copy the CV text to a Claude chat and paste the edited text back">
            ⇄ Edit text in Claude
          </button>
          <button
            type="button"
            onClick={() => setDialog('fix')}
            disabled={!aiEnabled}
            title={aiEnabled ? 'Proofread the whole CV' : 'AI is not configured'}
          >
            ✓ Proofread all
          </button>
          {(STATIC_MODE || manualAi) && (
            <button type="button" onClick={() => setKeyDialog(true)} title="Your Anthropic API key for AI features">
              ⚿ AI key
            </button>
          )}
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
                onClick={() => confirm('Replace the current CV with your starter CV (October 2026)?') && replace(starterCV(), null)}
              >
                Start again from my CV
              </button>
              {store.versions.length > 1 && (
                <button
                  type="button"
                  onClick={() => confirm(`Delete the ${LANG_NAMES[lang]} version of your CV?`) && store.deleteVersion(lang)}
                >
                  Delete the {LANG_NAMES[lang]} version
                </button>
              )}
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
          {manualAi && tab === 'content' && (
            <div className="notice info">
              AI features work with your Claude subscription: each request shows a quick copy &amp; paste step with your Claude
              chat.{' '}
              <button type="button" className="link" onClick={() => setKeyDialog(true)}>
                Add an API key
              </button>{' '}
              to make it automatic (optional, billed separately).
            </div>
          )}
          <div className="sidebar-body">
            {tab === 'content' && (
              <CvLanguageContext.Provider value={languageName}>
                <Editor cv={cv} source={source} update={update} aiEnabled={aiEnabled} target={target} />
              </CvLanguageContext.Provider>
            )}
            {tab === 'design' && <DesignPanel cv={cv} fit={fit} setSettings={setSettings} />}
            {tab === 'ats' && (
              <AtsPanel
                cv={cv}
                fit={fit}
                update={(fn) => update(fn)}
                onEdit={(t) => {
                  setTab('content')
                  setTarget({ ...t })
                }}
                onTrim={() => setTrimming(true)}
                onProofread={aiEnabled ? () => setDialog('fix') : undefined}
              />
            )}
          </div>
        </aside>

        <section className="preview-pane print-reset" ref={paneRef}>
          <div className="preview-status no-print">
            {fit && (
              <span className={fit.overflow ? 'bad' : 'good'}>
                {fit.overflow
                  ? `Too long: needs ${fit.pageCount} pages at the most compact size (limit ${cv.settings.maxPages}). Hide or shorten some items.`
                  : `${fit.pageCount} of ${cv.settings.maxPages} page${cv.settings.maxPages > 1 ? 's' : ''} max · fits`}
                {fit.overflow && (
                  <button type="button" className="chip trim" onClick={() => setTrimming(true)} disabled={trimming}>
                    Shorten oldest jobs until it fits
                  </button>
                )}
              </span>
            )}
            <span className="hint">This preview is exactly what the PDF will look like.</span>
            {mixed.length > 0 && (
              <span className="mixed">
                {mixed.length} part{mixed.length > 1 ? 's are' : ' is'} not in {LANG_NAMES[lang]}.
                <button type="button" className="chip" onClick={() => setTranslate({ target: lang, mode: 'fix' })}>
                  Translate to {LANG_NAMES[lang]}
                </button>
                {dominantLang(cv) === other && !store.versions.includes(other) && (
                  <button
                    type="button"
                    className="chip"
                    onClick={() => {
                      store.setVersion(other, localizeCV(cv, other), source)
                      store.deleteVersion(lang)
                    }}
                  >
                    It's mostly {LANG_NAMES[other]}: make this the {LANG_NAMES[other]} version
                  </button>
                )}
              </span>
            )}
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
            // Headings, dates and language levels follow this version's language.
            const imported = localizeCV({ ...next, settings: cv.settings }, lang)
            replace(mode === 'merge' ? mergeImport(cv, source, imported) : imported, imported)
            setDialog(null)
            setTab('content')
          }}
        />
      )}
      {keyDialog && (
        <KeyDialog
          onClose={() => setKeyDialog(false)}
          onSave={(k) => {
            setBrowserKey(k)
            setKeyDialog(false)
            refreshAi()
          }}
        />
      )}
      {dialog === 'text' && <TextRoundTripDialog cv={cv} onApply={(next) => update(() => next)} onClose={() => setDialog(null)} />}
      {dialog === 'fix' && (
        <FixAllDialog cv={cv} language={languageName} onApply={(fn) => update(fn)} onClose={() => setDialog(null)} />
      )}
      <ManualAiDialog />
      {translate && (
        <TranslateDialog
          cv={cv}
          target={translate.target}
          mode={translate.mode}
          aiEnabled={aiEnabled}
          onAddKey={STATIC_MODE ? () => setKeyDialog(true) : undefined}
          onClose={() => setTranslate(null)}
          onDone={(next) => {
            if (translate.mode === 'new') store.setVersion(translate.target, next, source)
            else update(() => next)
            setTranslate(null)
          }}
        />
      )}
    </div>
  )
}

function KeyDialog({ onClose, onSave }: { onClose: () => void; onSave: (key: string) => void }) {
  const [key, setKey] = useState(getBrowserKey)
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form
        className="modal"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          onSave(key.trim())
        }}
      >
        <h2>Anthropic API key</h2>
        <p className="hint">
          Optional. Without a key, AI requests go through your own Claude chat by copy &amp; paste. With a key, they run
          automatically from your browser; the key is stored only in this browser and sent only to api.anthropic.com. Create
          one at console.anthropic.com → API keys; usage is billed to your Anthropic API account, separately from a Claude
          subscription.
        </p>
        <input type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder="sk-ant-…" autoFocus />
        <div className="modal-actions">
          {getBrowserKey() && (
            <button type="button" onClick={() => onSave('')}>
              Remove key
            </button>
          )}
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary">
            Save
          </button>
        </div>
      </form>
    </div>
  )
}
