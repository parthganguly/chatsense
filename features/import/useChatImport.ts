"use client"

import { useCallback, useRef, useState } from "react"
import type { ChatAnalysis, RelationshipRead } from "@chatsense/core"
import type { ReportClock } from "@/features/overview/readModel"
import { analyzeReport, getImportErrorMessage, type ReportAnalysis } from "./analyzeImport"
import { analyzeInWorker } from "./analyzeInWorker"
import { DEMO_EXPORT_NAME, DEMO_EXPORT_TEXT } from "./demoExport"
import { readWhatsAppExport } from "./readWhatsAppExport"

export { analyzeImportedText, getImportErrorMessage, IMPORT_FALLBACK_MESSAGE } from "./analyzeImport"

// The report is everything the app keeps after an import. Raw messages are
// parsed, analyzed, and dropped; only the count is retained.
type ImportedReport = ReportAnalysis & {
  sourceName: string
  clock: ReportClock
}

export type ChatImportState = {
  analysis: ChatAnalysis | null
  relationshipRead: RelationshipRead | null
  error: string | null
  isLoading: boolean
  /** Name of the export being read right now, shown beside Cancel. */
  loadingName: string
  messageCount: number
  sourceName: string
  clock: ReportClock | null
}

export type ChatImportActions = {
  importFile(file: File): Promise<void>
  importFromSource(name: string, read: () => Promise<File>): Promise<void>
  importDemo(): void
  setError(message: string | null): void
  /** Discards the pending import. An open report and any error stay as they are. */
  cancel(): void
  clear(): void
}

export function useChatImport(onImported?: () => void): ChatImportState & ChatImportActions {
  const [report, setReport] = useState<ImportedReport | null>(null)
  const [loadingName, setLoadingName] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Each import, cancel and clear takes a new ticket. A result whose ticket is
  // no longer current (cleared, canceled, or superseded by a newer import) is
  // discarded.
  const ticket = useRef(0)
  const pendingAnalysis = useRef<AbortController | null>(null)
  const stopAnalysis = useCallback(() => {
    pendingAnalysis.current?.abort()
    pendingAnalysis.current = null
  }, [])

  const importFromSource = useCallback(
    async (name: string, read: () => Promise<File>) => {
      const mine = ++ticket.current
      stopAnalysis()
      const controller = new AbortController()
      pendingAnalysis.current = controller
      setLoadingName(name)
      setError(null)

      try {
        const file = await read()
        if (mine !== ticket.current) return
        const text = await readWhatsAppExport(file)
        if (mine !== ticket.current) return
        // Keep the recorded clock in the UI and the core. The worker leaves
        // Cancel and Clear responsive during large parses and analysis.
        const referenceNowMs = Date.now()
        const result = await analyzeInWorker({ text, referenceNowMs }, controller.signal)
        if (mine !== ticket.current) return
        setReport({ ...result, sourceName: file.name, clock: { referenceNowMs, kind: "file" } })
        onImported?.()
      } catch (err) {
        if (mine === ticket.current) setError(getImportErrorMessage(err))
      } finally {
        if (mine === ticket.current) {
          pendingAnalysis.current = null
          setLoadingName(null)
        }
      }
    },
    [onImported, stopAnalysis],
  )

  const importFile = useCallback((file: File) => importFromSource(file.name, async () => file), [importFromSource])

  // The demo runs the exact same parse/analyze pipeline as a real import; the
  // only differences are the committed synthetic source text and the source
  // label shown in the header.
  const importDemo = useCallback(() => {
    const mine = ++ticket.current
    stopAnalysis()
    setLoadingName(DEMO_EXPORT_NAME)
    setError(null)

    try {
      const referenceNowMs = Date.now()
      setReport({
        ...analyzeReport(DEMO_EXPORT_TEXT, referenceNowMs),
        sourceName: DEMO_EXPORT_NAME,
        clock: { referenceNowMs, kind: "demo" },
      })
      onImported?.()
    } catch (err) {
      if (mine === ticket.current) setError(getImportErrorMessage(err))
    } finally {
      if (mine === ticket.current) setLoadingName(null)
    }
  }, [onImported, stopAnalysis])

  const cancel = useCallback(() => {
    ticket.current += 1
    stopAnalysis()
    setLoadingName(null)
  }, [stopAnalysis])

  const clear = useCallback(() => {
    ticket.current += 1
    stopAnalysis()
    setReport(null)
    setError(null)
    setLoadingName(null)
  }, [stopAnalysis])

  return {
    analysis: report?.analysis ?? null,
    relationshipRead: report?.relationshipRead ?? null,
    error,
    importFile,
    importFromSource,
    importDemo,
    isLoading: loadingName !== null,
    loadingName: loadingName ?? "",
    messageCount: report?.messageCount ?? 0,
    setError,
    cancel,
    clear,
    sourceName: report?.sourceName ?? "",
    clock: report?.clock ?? null,
  }
}
