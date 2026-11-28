"use client"

import { useCallback, useRef, useState } from "react"
import {
  analyzeChat,
  buildRelationshipRead,
  parseWhatsAppChat,
  type ChatAnalysis,
  type ChatMessage,
  type RelationshipRead,
} from "@chatsense/core"
import type { ReportClock } from "@/features/overview/readModel"
import { DEMO_EXPORT_NAME, DEMO_EXPORT_TEXT } from "./demoExport"
import { ImportError, isImportError, readWhatsAppExport } from "./readWhatsAppExport"

// The report is everything the app keeps after an import. Raw messages are
// parsed, analyzed, and dropped; only the count is retained.
type ImportedReport = {
  analysis: ChatAnalysis
  relationshipRead: RelationshipRead
  messageCount: number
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

export function analyzeImportedText(
  text: string,
  nowMs: number | null = Date.now(),
): { analysis: ChatAnalysis; relationshipRead: RelationshipRead; messages: ChatMessage[] } {
  const messages = parseWhatsAppChat(text)
  if (messages.length === 0) {
    throw new ImportError("No WhatsApp messages were found. Choose the exported ZIP or TXT file.")
  }

  const analysis = analyzeChat(messages)
  return {
    analysis,
    // The device clock is supplied here once at import; the core computes the
    // right-censored "quiet so far" from it. Nothing in React calculates.
    relationshipRead: buildRelationshipRead(analysis, { nowMs }),
    messages,
  }
}

export const IMPORT_FALLBACK_MESSAGE = "ChatSense could not process this export."

// Only explicitly authored ImportError messages reach the UI; unknown
// reader/engine errors (File API, JSZip, parser, analyzer) get the safe fallback.
export function getImportErrorMessage(error: unknown): string {
  return isImportError(error) ? error.message : IMPORT_FALLBACK_MESSAGE
}

function toReport(text: string, sourceName: string, kind: ReportClock["kind"]): ImportedReport {
  // The same clock is given to the core and kept, so the figure can say
  // exactly when "elapsed since the last message" was measured.
  const referenceNowMs = Date.now()
  const imported = analyzeImportedText(text, referenceNowMs)
  return {
    analysis: imported.analysis,
    relationshipRead: imported.relationshipRead,
    messageCount: imported.messages.length,
    sourceName,
    clock: { referenceNowMs, kind },
  }
}

export function useChatImport(onImported?: () => void): ChatImportState & ChatImportActions {
  const [report, setReport] = useState<ImportedReport | null>(null)
  const [loadingName, setLoadingName] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Each import, cancel and clear takes a new ticket. A result whose ticket is
  // no longer current (cleared, canceled, or superseded by a newer import) is
  // discarded.
  const ticket = useRef(0)

  const importFromSource = useCallback(
    async (name: string, read: () => Promise<File>) => {
      const mine = ++ticket.current
      setLoadingName(name)
      setError(null)

      try {
        const file = await read()
        if (mine !== ticket.current) return
        const text = await readWhatsAppExport(file)
        if (mine !== ticket.current) return
        setReport(toReport(text, file.name, "file"))
        onImported?.()
      } catch (err) {
        if (mine === ticket.current) setError(getImportErrorMessage(err))
      } finally {
        if (mine === ticket.current) setLoadingName(null)
      }
    },
    [onImported],
  )

  const importFile = useCallback((file: File) => importFromSource(file.name, async () => file), [importFromSource])

  // The demo runs the exact same parse/analyze pipeline as a real import; the
  // only differences are the committed synthetic source text and the source
  // label shown in the header.
  const importDemo = useCallback(() => {
    const mine = ++ticket.current
    setLoadingName(DEMO_EXPORT_NAME)
    setError(null)

    try {
      setReport(toReport(DEMO_EXPORT_TEXT, DEMO_EXPORT_NAME, "demo"))
      onImported?.()
    } catch (err) {
      if (mine === ticket.current) setError(getImportErrorMessage(err))
    } finally {
      if (mine === ticket.current) setLoadingName(null)
    }
  }, [onImported])

  const cancel = useCallback(() => {
    ticket.current += 1
    setLoadingName(null)
  }, [])

  const clear = useCallback(() => {
    ticket.current += 1
    setReport(null)
    setError(null)
    setLoadingName(null)
  }, [])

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
