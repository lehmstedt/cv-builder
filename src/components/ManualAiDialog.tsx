import { useEffect, useState } from 'react'
import { onManualRequest, type ManualRequest } from '../lib/ai'

/**
 * Copy-and-paste mode: shows the prompt for the user's own Claude chat and
 * takes the pasted answer back. Mounted once at the app root.
 */
export function ManualAiDialog() {
  const [req, setReq] = useState<ManualRequest | null>(null)
  const [reply, setReply] = useState('')
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(
    () =>
      onManualRequest((r) => {
        setReq(r)
        setReply('')
        setCopied(false)
        setError(null)
      }),
    [],
  )

  if (!req) return null

  async function copy(open: boolean) {
    try {
      await navigator.clipboard.writeText(req!.prompt)
      setCopied(true)
    } catch {
      setError('Could not copy automatically: open "Show the request" below and copy it by hand.')
    }
    if (open) window.open('https://claude.ai/new', '_blank', 'noopener')
  }

  function apply() {
    const r = req!.validate(reply)
    if (r.ok) req!.resolve(r.value)
    else setError(r.error)
  }

  return (
    <div className="modal-backdrop manual-ai">
      <div className="modal" role="dialog" aria-label="Ask Claude">
        <h2>Ask Claude (copy &amp; paste)</h2>
        <ol className="manual-steps">
          <li>
            <div>Copy the request and paste it into a new Claude chat.</div>
            <div className="row">
              <button type="button" className="primary" onClick={() => copy(true)}>
                {copied ? '✓ Copied' : 'Copy'} &amp; open Claude
              </button>
              <button type="button" onClick={() => copy(false)}>
                Copy only
              </button>
            </div>
            <details>
              <summary className="hint">Show the request</summary>
              <textarea readOnly value={req.prompt} rows={8} onFocus={(e) => e.target.select()} />
            </details>
          </li>
          <li>
            <div>Copy Claude’s whole answer and paste it here.</div>
            <textarea
              value={reply}
              onChange={(e) => {
                setReply(e.target.value)
                setError(null)
              }}
              rows={6}
              placeholder="Paste Claude’s answer (the JSON block)…"
            />
          </li>
        </ol>
        {error && <div className="error">{error}</div>}
        <div className="modal-actions">
          <button type="button" onClick={() => req.reject(new Error('Cancelled.'))}>
            Cancel
          </button>
          <button type="button" className="primary" disabled={!reply.trim()} onClick={apply}>
            Apply
          </button>
        </div>
        <p className="hint">
          This uses your own Claude subscription, no API key needed. To skip these steps, add an Anthropic API key.
        </p>
      </div>
    </div>
  )
}
