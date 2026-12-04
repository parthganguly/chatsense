import {
  analyzeChat,
  buildRelationshipRead,
  parseWhatsAppChat,
  type ChatAnalysis,
  type ChatMessage,
  type RelationshipRead,
} from "@chatsense/core"
import { ImportError, isImportError } from "./readWhatsAppExport"

export function analyzeImportedText(
  text: string,
  nowMs: number | null = Date.now(),
): { analysis: ChatAnalysis; relationshipRead: RelationshipRead; messages: ChatMessage[] } {
  const messages = parseWhatsAppChat(text)
  if (messages.length === 0) {
    throw new ImportError("No WhatsApp messages were found. Choose the exported ZIP or TXT file.")
  }

  const analysis = analyzeChat(messages)
  return { analysis, relationshipRead: buildRelationshipRead(analysis, { nowMs }), messages }
}

export const IMPORT_FALLBACK_MESSAGE = "ChatSense could not process this export."

// Only explicitly authored messages from the engine or reader reach the UI.
export function getImportErrorMessage(error: unknown): string {
  return isImportError(error) ? error.message : IMPORT_FALLBACK_MESSAGE
}

export type ReportAnalysis = {
  analysis: ChatAnalysis
  relationshipRead: RelationshipRead
  messageCount: number
}

export type AnalysisRequest = { text: string; referenceNowMs: number }
export type AnalysisResult = { report: ReportAnalysis } | { error: string }

export function analyzeReport(text: string, referenceNowMs: number): ReportAnalysis {
  const { analysis, relationshipRead, messages } = analyzeImportedText(text, referenceNowMs)
  return { analysis, relationshipRead, messageCount: messages.length }
}
