import { createContext, useContext, useState } from 'react'
import { ai, type FieldContext } from '../lib/ai'

/** Language of the CV version being edited, e.g. "English"; given to the AI so it never mixes languages. */
export const CvLanguageContext = createContext<string | undefined>(undefined)

const REPHRASE_PRESETS = [
  { label: 'Fix grammar & tense only', value: '' },
  { label: 'More concise', value: 'make it more concise; cut filler words, keep every fact' },
  { label: 'More impactful', value: 'make it more impactful: strong action verbs, outcome first, keep every fact' },
  { label: 'More formal', value: 'use a more formal, professional tone' },
  { label: 'Turn into bullet points', value: 'turn it into short "- " bullet points, one idea per line' },
]

interface Props {
  label: string
  value: string
  onChange: (v: string) => void
  multiline?: boolean
  placeholder?: string
  context: FieldContext
  aiEnabled: boolean
  /** The LinkedIn value, to offer a revert when the text was edited. */
  sourceValue?: string
}

export function AiTextField({ label, value, onChange, multiline, placeholder, context: ctx, aiEnabled, sourceValue }: Props) {
  const language = useContext(CvLanguageContext)
  const context = { ...ctx, language }
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [suggestion, setSuggestion] = useState<string | null>(null)
  const [menu, setMenu] = useState(false)
  const [custom, setCustom] = useState('')

  async function run(kind: 'fix' | 'rephrase', instruction = '') {
    setMenu(false)
    setError(null)
    setBusy(kind === 'fix' ? 'Checking…' : 'Rewriting…')
    try {
      const res = kind === 'fix' || !instruction ? await ai.fix(value, context) : await ai.rephrase(value, instruction, context)
      if (res.text.trim() === value.trim()) setError(kind === 'fix' ? 'Looks good: nothing to fix.' : 'No change suggested.')
      else setSuggestion(res.text)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(null)
    }
  }

  const edited = sourceValue !== undefined && sourceValue !== value
  const hasText = value.trim().length > 0

  return (
    <div className="field">
      <div className="field-label">
        <span>{label}</span>
        <span className="field-actions">
          {edited && (
            <button type="button" className="link" title={`LinkedIn: ${sourceValue || '(empty)'}`} onClick={() => onChange(sourceValue!)}>
              Revert to LinkedIn
            </button>
          )}
          {multiline && (
            <>
              <button
                type="button"
                className="chip"
                disabled={!aiEnabled || !hasText || !!busy}
                title={aiEnabled ? 'Fix grammar, spelling and tense' : 'AI is not configured'}
                onClick={() => run('fix')}
              >
                ✓ Fix
              </button>
              <span className="menu-wrap">
                <button
                  type="button"
                  className="chip"
                  disabled={!aiEnabled || !hasText || !!busy}
                  title={aiEnabled ? 'Rephrase with AI' : 'AI is not configured'}
                  onClick={() => setMenu((m) => !m)}
                >
                  ✎ Rephrase ▾
                </button>
                {menu && (
                  <div className="menu" onMouseLeave={() => setMenu(false)}>
                    {REPHRASE_PRESETS.slice(1).map((p) => (
                      <button type="button" key={p.label} onClick={() => run('rephrase', p.value)}>
                        {p.label}
                      </button>
                    ))}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault()
                        if (custom.trim()) run('rephrase', custom.trim())
                      }}
                    >
                      <input
                        placeholder="Your own instruction…"
                        value={custom}
                        onChange={(e) => setCustom(e.target.value)}
                      />
                    </form>
                  </div>
                )}
              </span>
            </>
          )}
        </span>
      </div>
      {multiline ? (
        <textarea value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} rows={3} />
      ) : (
        <input value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      )}
      {busy && <div className="hint">{busy}</div>}
      {error && <div className="hint">{error}</div>}
      {suggestion !== null && (
        <div className="suggestion">
          <div className="suggestion-title">Suggestion</div>
          <WordDiff before={value} after={suggestion} />
          <div className="suggestion-actions">
            <button
              type="button"
              className="primary"
              onClick={() => {
                onChange(suggestion)
                setSuggestion(null)
              }}
            >
              Accept
            </button>
            <button type="button" onClick={() => setSuggestion(null)}>
              Discard
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/** Minimal word-level diff (LCS) to show what the AI changed. */
export function WordDiff({ before, after }: { before: string; after: string }) {
  const a = before.split(/(\s+)/)
  const b = after.split(/(\s+)/)
  if (a.length * b.length > 400_000) return <div className="diff">{after}</div>
  const dp: number[][] = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
  const out: { t: 'same' | 'del' | 'add'; s: string }[] = []
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      out.push({ t: 'same', s: a[i] })
      i++
      j++
    } else if (dp[i + 1][j] >= dp[i][j + 1]) out.push({ t: 'del', s: a[i++] })
    else out.push({ t: 'add', s: b[j++] })
  }
  while (i < a.length) out.push({ t: 'del', s: a[i++] })
  while (j < b.length) out.push({ t: 'add', s: b[j++] })
  return (
    <div className="diff">
      {out.map((o, k) =>
        o.t === 'same' ? <span key={k}>{o.s}</span> : o.t === 'del' ? <del key={k}>{o.s}</del> : <ins key={k}>{o.s}</ins>,
      )}
    </div>
  )
}
