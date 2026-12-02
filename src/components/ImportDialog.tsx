import { useState } from 'react'
import type { CV } from '../types'
import { cvFromLinkedInFiles, readLinkedInUpload } from '../lib/linkedin'
import { cvFromLinkedInPdfLines, extractPdfLines, pdfLinesToText } from '../lib/linkedinPdf'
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
  const [useAi, setUseAi] = useState(false)

  async function fromFiles(files: FileList | null) {
    if (!files?.length) return
    setError(null)
    setBusy(true)
    try {
      const pdf = Array.from(files).find((f) => f.name.toLowerCase().endsWith('.pdf'))
      if (pdf) {
        const lines = await extractPdfLines(pdf)
        if (!lines.length) throw new Error('No text found in this PDF. Use the PDF from LinkedIn’s “Save to PDF”.')
        const cv =
          useAi && aiEnabled
            ? cvFromStructured(await ai.structure(pdfLinesToText(lines)), current.settings)
            : cvFromLinkedInPdfLines(lines, current.settings)
        if (!cv.profile.name && !cv.sections.length) throw new Error('This does not look like a LinkedIn profile PDF.')
        onImport(cv, mode)
        return
      }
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
          <h3>Your LinkedIn profile PDF or data export</h3>
          <p className="hint">Either of these works. Files are read in your browser.</p>
          <ul>
            <li>
              <b>Profile PDF</b> (quickest): on your LinkedIn profile click <b>Resources</b> (or <b>More</b>) →{' '}
              <b>Save to PDF</b>.
            </li>
            <li>
              <b>Data export</b> (most complete, includes projects, certifications with dates…): <b>Settings → Data privacy →
              Get a copy of your data</b>; LinkedIn emails a .zip, usually within minutes.
            </li>
          </ul>
          <label className={`dropzone ${busy ? 'busy' : ''}`}>
            <input type="file" accept=".pdf,.zip,.csv" multiple disabled={busy} onChange={(e) => fromFiles(e.target.files)} />
            {busy ? 'Reading…' : 'Choose or drop the Profile.pdf, the .zip or its CSV files'}
          </label>
          {aiEnabled && (
            <label className="check">
              <input type="checkbox" checked={useAi} onChange={(e) => setUseAi(e.target.checked)} />
              Read the PDF with AI (slower; use it if sections come out wrong)
            </label>
          )}
        </section>

        <section className="import-option">
          <h3>Or paste your profile text</h3>
          <p className="hint">
            Select and copy your LinkedIn profile page, paste it here, and AI turns it into sections without changing your
            wording.
          </p>
          <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste profile text…" />
          <button type="button" className="primary" disabled={!aiEnabled || busy || text.trim().length < 40} onClick={fromText}>
            {busy ? 'Reading…' : 'Import pasted text'}
          </button>
          {!aiEnabled && <div className="hint">Needs AI: add an Anthropic API key first.</div>}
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
