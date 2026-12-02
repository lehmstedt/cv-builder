import { useState } from 'react'
import type { CV } from '../types'
import { cvFromLinkedInFiles, readLinkedInUpload } from '../lib/linkedin'
import { ai, cvFromStructured } from '../lib/ai'

interface Props {
  current: CV
  hasSource: boolean
  aiEnabled: boolean
  onImport: (next: CV, mode: 'merge' | 'replace') => void
  onClose: () => void
}

export function ImportDialog({ current, hasSource, aiEnabled, onImport, onClose }: Props) {
  const [mode, setMode] = useState<'merge' | 'replace'>(hasSource ? 'merge' : 'replace')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [text, setText] = useState('')

  async function fromFiles(files: FileList | null) {
    if (!files?.length) return
    setError(null)
    setBusy(true)
    try {
      const csvs = await readLinkedInUpload(files)
      if (!Object.keys(csvs).length) throw new Error('No CSV files found. Upload the .zip LinkedIn sent you, or its CSV files.')
      const cv = cvFromLinkedInFiles(csvs, current.settings)
      if (!cv.profile.name && !cv.sections.length)
        throw new Error('No profile data found. Make sure the export includes Profile.csv and Positions.csv.')
      onImport(cv, mode)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function fromText() {
    setError(null)
    setBusy(true)
    try {
      const structured = await ai.structure(text)
      onImport(cvFromStructured(structured, current.settings), mode)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Import from LinkedIn">
        <h2>Import from LinkedIn</h2>

        {hasSource && (
          <div className="segmented">
            <button type="button" className={mode === 'merge' ? 'on' : ''} onClick={() => setMode('merge')}>
              Update, keep my edits
            </button>
            <button type="button" className={mode === 'replace' ? 'on' : ''} onClick={() => setMode('replace')}>
              Start over
            </button>
          </div>
        )}

        <section className="import-option">
          <h3>Option 1 (recommended): LinkedIn data export</h3>
          <ol>
            <li>
              On LinkedIn open <b>Settings → Data privacy → Get a copy of your data</b>.
            </li>
            <li>
              Pick <b>“Want something in particular?”</b> and tick Profile, Positions, Education, Skills, Languages,
              Certifications, Projects (or just take everything). LinkedIn emails a .zip, usually within minutes.
            </li>
            <li>Drop the .zip (or the CSV files from it) here. Nothing leaves your browser.</li>
          </ol>
          <label className={`dropzone ${busy ? 'busy' : ''}`}>
            <input type="file" accept=".zip,.csv" multiple disabled={busy} onChange={(e) => fromFiles(e.target.files)} />
            {busy ? 'Reading…' : 'Choose or drop the LinkedIn .zip / CSV files'}
          </label>
        </section>

        <section className="import-option">
          <h3>Option 2: paste your profile</h3>
          <p className="hint">
            Open your LinkedIn profile, use <b>More → Save to PDF</b> (or select the page), copy all the text and paste it
            here. AI turns it into sections without changing your wording.
          </p>
          <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste profile text…" />
          <button type="button" className="primary" disabled={!aiEnabled || busy || text.trim().length < 40} onClick={fromText}>
            {busy ? 'Reading…' : 'Import pasted text'}
          </button>
          {!aiEnabled && <div className="hint">Needs AI: start the app with ANTHROPIC_API_KEY set.</div>}
        </section>

        {error && <div className="error">{error}</div>}
        <div className="modal-actions">
          <button type="button" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
