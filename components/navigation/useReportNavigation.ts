"use client"

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { REPORT_HEADING_ID, tabLabel, type ComparisonMode, type ReportTab } from "./navigationTypes"

/**
 * Report navigation with the browser history as the single source of truth.
 *
 * Every destination change and evidence jump pushes one history entry (the
 * Android WebView maps hardware Back to history Back). Before leaving, the
 * outgoing entry is rewritten with its scroll offset and focused element, so
 * popping restores exactly where you were. Entries hold no chat data, only a
 * session number, destination and view position; the URL never changes.
 */

const KEY = "chatsenseNav"
const NO_SCROLL: Record<ReportTab, number> = { overview: 0, changes: 0, people: 0, rhythm: 0 }

type NavEntry = {
  session: number
  depth: number
  dest: ReportTab
  mode: ComparisonMode
  scrollY: number
  focusId: string | null
  backLabel: string | null
  sheet: boolean
}

export type ReportView = {
  dest: ReportTab
  mode: ComparisonMode
  /** Entries pushed since the report opened; Back is offered while this is above zero. */
  depth: number
  /** Name of the place Back returns to. */
  backLabel: string | null
  sheet: boolean
}

type PendingView = { scrollY?: number; focusId?: string | null; targetId?: string }

export type GoOptions = {
  /** Heading or anchor to scroll to and focus: an evidence jump. */
  targetId?: string
  mode?: ComparisonMode
  /** The control that was used, so Back can focus it again. */
  triggerId?: string
}

const BASE_VIEW: ReportView = { dest: "overview", mode: "earlyLate", depth: 0, backLabel: null, sheet: false }

function readEntry(state: unknown): NavEntry | null {
  const value = (state as Record<string, unknown> | null)?.[KEY]
  return value && typeof value === "object" ? (value as NavEntry) : null
}

function writeEntry(kind: "push" | "replace", entry: NavEntry) {
  // Spread the current state so the framework's own history markers survive.
  const state = { ...(window.history.state as Record<string, unknown> | null), [KEY]: entry }
  if (kind === "push") window.history.pushState(state, "")
  else window.history.replaceState(state, "")
}

export function useReportNavigation() {
  const [view, setView] = useState<ReportView>(BASE_VIEW)
  const [announcement, setAnnouncement] = useState("")
  const viewRef = useRef(view)
  // True from the moment a report opens until Clear; stale popstates are ignored otherwise.
  const hasReportRef = useRef(false)
  const session = useRef(0)
  const depth = useRef(0)
  const unwinding = useRef(false)
  const scrollByDest = useRef({ ...NO_SCROLL })
  const pending = useRef<PendingView | null>(null)

  const commit = useCallback((next: ReportView) => {
    viewRef.current = next
    setView(next)
  }, [])

  const entryFor = useCallback(
    (next: ReportView, scrollY: number, focusId: string | null): NavEntry => ({
      session: session.current,
      depth: next.depth,
      dest: next.dest,
      mode: next.mode,
      scrollY,
      focusId,
      backLabel: next.backLabel,
      sheet: next.sheet,
    }),
    [],
  )

  // Rewrite the entry being left so Back can put scroll and focus back.
  const snapshot = useCallback(
    (triggerId?: string) => {
      const active = document.activeElement
      const focusId = triggerId ?? (active && active !== document.body && active.id ? active.id : null)
      writeEntry("replace", entryFor(viewRef.current, window.scrollY, focusId))
    },
    [entryFor],
  )

  const go = useCallback(
    (dest: ReportTab, options: GoOptions = {}) => {
      const current = viewRef.current
      if (!current.sheet) {
        snapshot(options.triggerId)
        scrollByDest.current[current.dest] = window.scrollY
        depth.current += 1
      }
      const next: ReportView = {
        dest,
        mode: options.mode ?? current.mode,
        depth: depth.current,
        backLabel: tabLabel(current.dest),
        sheet: false,
      }
      // A jump starts at its target; switching tabs returns to that tab's own offset.
      const scrollY = options.targetId ? 0 : (scrollByDest.current[dest] ?? 0)
      // A selection replaces the sheet so Back lands at the original opener.
      writeEntry(current.sheet ? "replace" : "push", entryFor(next, scrollY, options.targetId ?? null))
      pending.current = options.targetId ? { targetId: options.targetId } : { scrollY }
      commit(next)
      setAnnouncement(`Opened ${tabLabel(dest)}`)
    },
    [commit, entryFor, snapshot],
  )

  const openSheet = useCallback((triggerId: string) => {
    const current = viewRef.current
    if (current.sheet) return
    snapshot(triggerId)
    scrollByDest.current[current.dest] = window.scrollY
    depth.current += 1
    const next = { ...current, depth: depth.current, sheet: true }
    writeEntry("push", entryFor(next, window.scrollY, triggerId))
    commit(next)
  }, [commit, entryFor, snapshot])

  const setMode = useCallback(
    (mode: ComparisonMode) => {
      const next = { ...viewRef.current, mode }
      writeEntry("replace", entryFor(next, window.scrollY, null))
      commit(next)
    },
    [commit, entryFor],
  )

  const back = useCallback(() => {
    if (depth.current > 0) window.history.back()
  }, [])

  // Leave the browser history as it was before the report: used for a new
  // report and for Clear. Entries of the old report are ignored if reached.
  const reset = useCallback(
    (reportOpen: boolean) => {
      const steps = depth.current
      hasReportRef.current = reportOpen
      session.current += 1
      depth.current = 0
      scrollByDest.current = { ...NO_SCROLL }
      pending.current = reportOpen ? { scrollY: 0, focusId: REPORT_HEADING_ID } : null
      // A fresh object, so the layout effect runs even if the view looked the same.
      commit({ ...BASE_VIEW })
      if (steps > 0) {
        unwinding.current = true
        window.history.go(-steps)
      } else if (reportOpen) {
        writeEntry("replace", entryFor(BASE_VIEW, 0, null))
      }
    },
    [commit, entryFor],
  )

  useEffect(() => {
    const previous = window.history.scrollRestoration
    window.history.scrollRestoration = "manual"
    const onPopState = (event: PopStateEvent) => {
      if (unwinding.current) {
        unwinding.current = false
        if (hasReportRef.current) writeEntry("replace", entryFor(BASE_VIEW, 0, null))
        return
      }
      const entry = readEntry(event.state)
      if (!entry || entry.session !== session.current || !hasReportRef.current) return
      depth.current = entry.depth
      pending.current = { scrollY: entry.scrollY, focusId: entry.focusId }
      commit({ dest: entry.dest, mode: entry.mode, depth: entry.depth, backLabel: entry.backLabel, sheet: entry.sheet })
      setAnnouncement(`Returned to ${tabLabel(entry.dest)}`)
    }
    window.addEventListener("popstate", onPopState)
    return () => {
      window.removeEventListener("popstate", onPopState)
      window.history.scrollRestoration = previous
    }
  }, [commit, entryFor])

  // Apply the scroll offset or evidence focus once the destination has rendered.
  useLayoutEffect(() => {
    const next = pending.current
    if (!next) return
    pending.current = null
    if (next.targetId) {
      const target = document.getElementById(next.targetId)
      target?.scrollIntoView({ block: "start", behavior: "auto" })
      target?.focus({ preventScroll: true })
      return
    }
    if (typeof next.scrollY === "number") window.scrollTo({ top: next.scrollY, behavior: "auto" })
    if (next.focusId) document.getElementById(next.focusId)?.focus({ preventScroll: true })
  }, [view])

  return { view, go, back, openSheet, setMode, reset, announcement, setAnnouncement }
}
