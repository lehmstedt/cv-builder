import { useCallback, useEffect, useState } from 'react'
import type { CV } from './types'
import type { Lang } from './lib/i18n'
import { starterCV } from './starter'

const STORAGE_KEY = 'cv-builder:v2'
const OLD_STORAGE_KEY = 'cv-builder:v1'

interface Doc {
  cv: CV
  /** The LinkedIn snapshot this CV was built from (null for the sample / manual CVs). */
  source: CV | null
}

/** One CV per language: an English and a French version that never mix. */
interface Persisted {
  lang: Lang
  docs: Partial<Record<Lang, Doc>>
}

interface State extends Persisted {
  past: CV[]
  future: CV[]
  lastKey: { key: string; at: number } | null
}

function load(): State {
  let persisted: Persisted = { lang: 'en', docs: { en: { cv: starterCV(), source: null } } }
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const old = localStorage.getItem(OLD_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Persisted
      if (parsed?.docs?.[parsed.lang]?.cv?.sections) persisted = parsed
    } else if (old) {
      const parsed = JSON.parse(old) as Doc
      if (parsed?.cv?.sections) {
        const lang = parsed.cv.settings.language ?? 'en'
        persisted = { lang, docs: { [lang]: parsed } }
      }
    }
  } catch {
    // ignore unreadable storage
  }
  return { ...persisted, past: [], future: [], lastKey: null }
}

const pushPast = (past: CV[], cv: CV) => [...past.slice(-99), cv]

function withCv(s: State, cv: CV): Partial<State> {
  const doc = s.docs[s.lang]!
  return { docs: { ...s.docs, [s.lang]: { ...doc, cv } } }
}

/**
 * CV state with undo/redo, one document per language. Typing into the same
 * field within a short window is merged into one undo step.
 */
export function useCvStore() {
  const [state, setState] = useState<State>(load)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ lang: state.lang, docs: state.docs }))
    } catch {
      // storage full or blocked: the app still works for this session
    }
  }, [state.lang, state.docs])

  const update = useCallback((fn: (cv: CV) => CV, coalesceKey?: string) => {
    const now = Date.now()
    setState((s) => {
      const cur = s.docs[s.lang]!.cv
      const next = fn(cur)
      if (next === cur) return s
      const merge = !!coalesceKey && s.lastKey?.key === coalesceKey && now - s.lastKey.at < 1200
      return {
        ...s,
        ...withCv(s, next),
        past: merge ? s.past : pushPast(s.past, cur),
        future: [],
        lastKey: coalesceKey ? { key: coalesceKey, at: now } : null,
      }
    })
  }, [])

  /** Replaces the current language's CV (import, open file...). */
  const replace = useCallback((cv: CV, source: CV | null) => {
    setState((s) => ({
      ...s,
      docs: { ...s.docs, [s.lang]: { cv: { ...cv, settings: { ...cv.settings, language: s.lang } }, source } },
      past: pushPast(s.past, s.docs[s.lang]!.cv),
      future: [],
      lastKey: null,
    }))
  }, [])

  /** Switches to an existing language version. */
  const switchTo = useCallback((lang: Lang) => {
    setState((s) => (s.docs[lang] ? { ...s, lang, past: [], future: [], lastKey: null } : s))
  }, [])

  /** Creates (or overwrites) a language version and switches to it. */
  const setVersion = useCallback((lang: Lang, cv: CV, source: CV | null) => {
    setState((s) => ({
      ...s,
      lang,
      docs: { ...s.docs, [lang]: { cv: { ...cv, settings: { ...cv.settings, language: lang } }, source } },
      past: s.lang === lang ? pushPast(s.past, s.docs[lang]!.cv) : [],
      future: [],
      lastKey: null,
    }))
  }, [])

  const deleteVersion = useCallback((lang: Lang) => {
    setState((s) => {
      const other = (Object.keys(s.docs) as Lang[]).find((l) => l !== lang)
      if (!other) return s
      const docs = { ...s.docs }
      delete docs[lang]
      return { ...s, docs, lang: s.lang === lang ? other : s.lang, past: [], future: [], lastKey: null }
    })
  }, [])

  const undo = useCallback(() => {
    setState((s) => {
      if (!s.past.length) return s
      return {
        ...s,
        ...withCv(s, s.past[s.past.length - 1]),
        past: s.past.slice(0, -1),
        future: [...s.future, s.docs[s.lang]!.cv],
        lastKey: null,
      }
    })
  }, [])

  const redo = useCallback(() => {
    setState((s) => {
      if (!s.future.length) return s
      return {
        ...s,
        ...withCv(s, s.future[s.future.length - 1]),
        future: s.future.slice(0, -1),
        past: pushPast(s.past, s.docs[s.lang]!.cv),
        lastKey: null,
      }
    })
  }, [])

  const doc = state.docs[state.lang]!
  return {
    cv: doc.cv,
    source: doc.source,
    lang: state.lang,
    versions: Object.keys(state.docs) as Lang[],
    update,
    replace,
    switchTo,
    setVersion,
    deleteVersion,
    undo,
    redo,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
  }
}

export type CvStore = ReturnType<typeof useCvStore>
