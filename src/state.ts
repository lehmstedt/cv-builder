import { useCallback, useEffect, useState } from 'react'
import type { CV } from './types'
import { sampleCV } from './sample'

const STORAGE_KEY = 'cv-builder:v1'

interface Stored {
  cv: CV
  /** The LinkedIn snapshot this CV was built from (null for the sample / manual CVs). */
  source: CV | null
}

interface State extends Stored {
  past: CV[]
  future: CV[]
  lastKey: { key: string; at: number } | null
}

function load(): State {
  let stored: Stored = { cv: sampleCV(), source: null }
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Stored
      if (parsed?.cv?.sections) stored = parsed
    }
  } catch {
    // ignore unreadable storage
  }
  return { ...stored, past: [], future: [], lastKey: null }
}

const pushPast = (past: CV[], cv: CV) => [...past.slice(-99), cv]

/**
 * CV state with undo/redo. Typing into the same field within a short window
 * is merged into one undo step.
 */
export function useCvStore() {
  const [state, setState] = useState<State>(load)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ cv: state.cv, source: state.source }))
    } catch {
      // storage full or blocked: the app still works for this session
    }
  }, [state.cv, state.source])

  const update = useCallback((fn: (cv: CV) => CV, coalesceKey?: string) => {
    const now = Date.now()
    setState((s) => {
      const next = fn(s.cv)
      if (next === s.cv) return s
      const merge = !!coalesceKey && s.lastKey?.key === coalesceKey && now - s.lastKey.at < 1200
      return {
        ...s,
        cv: next,
        past: merge ? s.past : pushPast(s.past, s.cv),
        future: [],
        lastKey: coalesceKey ? { key: coalesceKey, at: now } : null,
      }
    })
  }, [])

  const replace = useCallback((cv: CV, source: CV | null) => {
    setState((s) => ({ cv, source, past: pushPast(s.past, s.cv), future: [], lastKey: null }))
  }, [])

  const undo = useCallback(() => {
    setState((s) => {
      if (!s.past.length) return s
      return { ...s, cv: s.past[s.past.length - 1], past: s.past.slice(0, -1), future: [...s.future, s.cv], lastKey: null }
    })
  }, [])

  const redo = useCallback(() => {
    setState((s) => {
      if (!s.future.length) return s
      return { ...s, cv: s.future[s.future.length - 1], future: s.future.slice(0, -1), past: pushPast(s.past, s.cv), lastKey: null }
    })
  }, [])

  return {
    cv: state.cv,
    source: state.source,
    update,
    replace,
    undo,
    redo,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
  }
}

export type CvStore = ReturnType<typeof useCvStore>
