import { useEffect, useState } from 'react'
import type { CV } from '../types'
import { ai, type FieldContext } from '../lib/ai'
import { WordDiff } from './AiTextField'

interface Item {
  id: string
  label: string
  text: string
  context: FieldContext
  apply: (cv: CV, text: string) => CV
}

/** Collects every visible text field of the CV that is worth proofreading. */
function collect(cv: CV): Item[] {
  const items: Item[] = []
  if (cv.profile.headline.trim())
    items.push({
      id: 'headline',
      label: 'Headline',
      text: cv.profile.headline,
      context: { kind: 'headline' },
      apply: (c, t) => ({ ...c, profile: { ...c.profile, headline: t } }),
    })
  for (const s of cv.sections) {
    if (s.hidden) continue
    if (s.layout === 'text' && s.text.trim())
      items.push({
        id: `${s.id}`,
        label: s.title,
        text: s.text,
        context: { kind: s.kind, label: s.title },
        apply: (c, t) => ({ ...c, sections: c.sections.map((x) => (x.id === s.id ? { ...x, text: t } : x)) }),
      })
    if (s.layout === 'entries')
      for (const e of s.entries) {
        if (e.hidden || !e.description.trim()) continue
        items.push({
          id: e.id,
          label: `${e.title}${e.organization ? `, ${e.organization}` : ''}`,
          text: e.description,
          context: { kind: s.kind, current: e.current, label: `${s.title}: ${e.title} at ${e.organization}` },
          apply: (c, t) => ({
            ...c,
            sections: c.sections.map((x) =>
              x.id === s.id ? { ...x, entries: x.entries.map((y) => (y.id === e.id ? { ...y, description: t } : y)) } : x,
            ),
          }),
        })
      }
  }
  return items
}

interface Props {
  cv: CV
  language?: string
  onApply: (fn: (cv: CV) => CV) => void
  onClose: () => void
}

export function FixAllDialog({ cv, language, onApply, onClose }: Props) {
  const [items] = useState(() => collect(cv))
  const [changes, setChanges] = useState<{ id: string; text: string; reason: string }[] | null>(null)
  const [accepted, setAccepted] = useState<Set<string>>(new Set())
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    ai.fixAll(items.map(({ id, text, context }) => ({ id, text, context: { ...context, language } })))
      .then((r) => {
        if (!alive) return
        setChanges(r.changes)
        setAccepted(new Set(r.changes.map((c) => c.id)))
      })
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)))
    return () => {
      alive = false
    }
  }, [items])

  const byId = new Map(items.map((i) => [i.id, i]))

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal wide" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Proofread CV">
        <h2>Proofread: grammar, spelling and tense</h2>
        {!changes && !error && <p className="hint">Reading {items.length} sections of your CV…</p>}
        {error && <div className="error">{error}</div>}
        {changes && changes.length === 0 && <p>✓ Nothing to fix. Your CV reads well.</p>}
        {changes && changes.length > 0 && (
          <>
            <p className="hint">Untick anything you want to keep as is.</p>
            <div className="fix-list">
              {changes.map((c) => {
                const item = byId.get(c.id)
                if (!item) return null
                return (
                  <label key={c.id} className="fix-item">
                    <input
                      type="checkbox"
                      checked={accepted.has(c.id)}
                      onChange={(e) =>
                        setAccepted((s) => {
                          const n = new Set(s)
                          if (e.target.checked) n.add(c.id)
                          else n.delete(c.id)
                          return n
                        })
                      }
                    />
                    <div>
                      <div className="fix-label">
                        <b>{item.label}</b> <span className="hint">{c.reason}</span>
                      </div>
                      <WordDiff before={item.text} after={c.text} />
                    </div>
                  </label>
                )
              })}
            </div>
          </>
        )}
        <div className="modal-actions">
          <button type="button" onClick={onClose}>
            {changes?.length ? 'Cancel' : 'Close'}
          </button>
          {changes && changes.length > 0 && (
            <button
              type="button"
              className="primary"
              disabled={accepted.size === 0}
              onClick={() => {
                const chosen = changes.filter((c) => accepted.has(c.id))
                onApply((cv) => chosen.reduce((acc, c) => byId.get(c.id)!.apply(acc, c.text), cv))
                onClose()
              }}
            >
              Apply {accepted.size} change{accepted.size === 1 ? '' : 's'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
