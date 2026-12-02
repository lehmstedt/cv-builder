import { useEffect, useState } from 'react'
import type { CV } from '../types'
import { ai } from '../lib/ai'
import { LANG_NAMES, applyTextItems, localizeCV, textItems, type Lang } from '../lib/i18n'

interface Props {
  cv: CV
  target: Lang
  /** 'new': create the other language version. 'fix': translate leftovers in place. */
  mode: 'new' | 'fix'
  aiEnabled: boolean
  onDone: (cv: CV) => void
  onClose: () => void
  onAddKey?: () => void
}

const ENGLISH_NAME: Record<Lang, string> = { en: 'English', fr: 'French' }

export function TranslateDialog({ cv, target, mode, aiEnabled, onDone, onClose, onAddKey }: Props) {
  const [error, setError] = useState<string | null>(null)
  const [running, setRunning] = useState(false)
  const name = LANG_NAMES[target]

  async function run() {
    setRunning(true)
    setError(null)
    try {
      const base = localizeCV(cv, target)
      const items = textItems(base)
      const res = await ai.translate(
        items.map(({ id, text }) => ({ id, text })),
        ENGLISH_NAME[target],
      )
      const values = Object.fromEntries(res.items.map((i) => [i.id, i.text]))
      onDone(applyTextItems(base, values))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setRunning(false)
    }
  }

  useEffect(() => {
    if (aiEnabled) run()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="modal-backdrop" onClick={running ? undefined : onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Translate CV">
        <h2>{mode === 'new' ? `Create the ${name} version` : `Put everything in ${name}`}</h2>
        {aiEnabled ? (
          <>
            {running && (
              <p>
                Translating {textItems(cv).length} parts of your CV into {name}… This can take up to a minute for a long CV.
              </p>
            )}
            {error && <div className="error">{error}</div>}
            <p className="hint">
              Headings, dates and language levels are converted directly; titles, descriptions and skills are translated by
              AI, keeping company names, technologies and facts unchanged. You can edit everything afterwards
              {mode === 'fix' ? ' or undo' : ''}.
            </p>
          </>
        ) : (
          <>
            <p>Translating the text needs AI.</p>
            <p className="hint">
              Without it, the {name} version only gets translated headings, dates and language levels; your descriptions stay
              as they are, for you to translate by hand.
            </p>
          </>
        )}
        <div className="modal-actions">
          {!running && (
            <button type="button" onClick={onClose}>
              Cancel
            </button>
          )}
          {!aiEnabled && onAddKey && (
            <button type="button" onClick={onAddKey}>
              Add an AI key
            </button>
          )}
          {!aiEnabled && (
            <button type="button" className="primary" onClick={() => onDone(localizeCV(cv, target))}>
              {mode === 'new' ? 'Create without translating text' : 'Convert headings and dates only'}
            </button>
          )}
          {aiEnabled && error && (
            <button type="button" className="primary" onClick={run}>
              Try again
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
