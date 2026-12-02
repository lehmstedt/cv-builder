import type { CV, PageSize, Settings } from '../types'
import { ACCENTS, THEMES } from '../themes'
import type { FitInfo } from './Preview'

interface Props {
  cv: CV
  fit: FitInfo | null
  setSettings: (patch: Partial<Settings>) => void
}

export function DesignPanel({ cv, fit, setSettings }: Props) {
  const s = cv.settings
  return (
    <div className="design">
      <h3>Page limit</h3>
      <div className="segmented">
        {[1, 2, 3].map((n) => (
          <button key={n} type="button" className={s.maxPages === n ? 'on' : ''} onClick={() => setSettings({ maxPages: n })}>
            {n} page{n > 1 ? 's' : ''} max
          </button>
        ))}
      </div>
      <p className="hint">
        Text size, spacing and margins adjust automatically to use the space well while staying within the limit. If there is
        little content for the last page, the CV is tightened to save a page.
      </p>
      {fit && (
        <div className="fit-stats">
          <div>
            <b>{fit.pageCount}</b> page{fit.pageCount > 1 ? 's' : ''}
          </div>
          <div>
            Roominess <b>{Math.round(fit.density * 100)}%</b>
          </div>
          <div>
            Last page <b>{Math.round(fit.lastPageFill * 100)}%</b> full
          </div>
        </div>
      )}

      <h3>Paper</h3>
      <div className="segmented">
        {(['A4', 'Letter'] as PageSize[]).map((p) => (
          <button key={p} type="button" className={s.pageSize === p ? 'on' : ''} onClick={() => setSettings({ pageSize: p })}>
            {p === 'A4' ? 'A4 (Europe, world)' : 'Letter (US, Canada)'}
          </button>
        ))}
      </div>

      <h3>Style</h3>
      <div className="themes">
        {THEMES.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`theme-card ${s.theme === t.id ? 'on' : ''}`}
            onClick={() => setSettings({ theme: t.id, accent: t.defaultAccent })}
          >
            <span className={`theme-sample cv theme-${t.id}`} style={{ ['--accent' as string]: t.defaultAccent, ['--fs' as string]: '7pt', ['--lh' as string]: 1.3, ['--sp' as string]: '2pt' }}>
              <span className="cv-name">Aa</span>
              <span className="cv-h2">Experience</span>
            </span>
            <span className="theme-text">
              <b>{t.name}</b>
              <span>{t.description}</span>
            </span>
          </button>
        ))}
      </div>

      <h3>Accent colour</h3>
      <div className="accents">
        {ACCENTS.map((a) => (
          <button
            key={a}
            type="button"
            className={`swatch ${s.accent === a ? 'on' : ''}`}
            style={{ background: a }}
            aria-label={`Accent ${a}`}
            onClick={() => setSettings({ accent: a })}
          />
        ))}
        <input type="color" value={s.accent} onChange={(e) => setSettings({ accent: e.target.value })} title="Custom colour" />
      </div>
    </div>
  )
}
