import { useMemo, useState } from 'react'
import type { CV } from '../types'
import { applyCvText, cvToText } from '../lib/cvText'

/**
 * Round trip with a Claude chat: copy the CV wording as plain text, edit it
 * there, paste it back. The app keeps structure, order and style.
 */
export function TextRoundTripDialog({ cv, onApply, onClose }: { cv: CV; onApply: (cv: CV) => void; onClose: () => void }) {
  const text = useMemo(() => cvToText(cv), [cv])
  const [copied, setCopied] = useState(false)
  const [reply, setReply] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      setError('Could not copy automatically: open "Show the text" and copy it by hand.')
    }
  }

  function apply() {
    try {
      const r = applyCvText(cv, reply)
      if (r.changes === 0) {
        setError('No differences found with the current CV.')
        return
      }
      onApply(r.cv)
      onClose()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-label="Edit text in Claude" onClick={(e) => e.stopPropagation()}>
        <h2>Edit the text in Claude</h2>
        <p className="hint">
          The app takes care of structure, order and style. Work on the wording with Claude, then paste it back here.
        </p>
        <ol className="manual-steps">
          <li>
            <div>Copy the CV text and paste it into your Claude chat, with what you want changed.</div>
            <div className="row">
              <button type="button" className="primary" onClick={copy}>
                {copied ? '✓ Copied' : 'Copy CV text'}
              </button>
            </div>
            <details>
              <summary className="hint">Show the text</summary>
              <textarea readOnly value={text} rows={10} onFocus={(e) => e.target.select()} />
            </details>
          </li>
          <li>
            <div>Paste the edited text back. Items you removed from the text are kept as they are in the app.</div>
            <textarea
              value={reply}
              onChange={(e) => {
                setReply(e.target.value)
                setError(null)
              }}
              rows={8}
              placeholder="Paste the whole edited CV text…"
            />
          </li>
        </ol>
        {error && <div className="error">{error}</div>}
        <div className="modal-actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="primary" disabled={!reply.trim()} onClick={apply}>
            Apply changes
          </button>
        </div>
      </div>
    </div>
  )
}
