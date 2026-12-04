import {
  analyzeChat,
  describeChat,
  type DescriptiveChatAnalysis,
  buildRelationshipRead,
  captureForecastingContext,
  type ForecastingContext,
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
  const messages = parseExport(text)
  const analysis = analyzeChat(messages)
  return { analysis, relationshipRead: buildRelationshipRead(analysis, { nowMs }), messages }
}

function parseExport(text: string): ChatMessage[] {
  const messages = parseWhatsAppChat(text)
  if (!messages.length) throw new ImportError("No WhatsApp messages were found. Choose the exported ZIP or TXT file.")
  return messages
}

export const IMPORT_FALLBACK_MESSAGE = "ChatSense could not process this export."

// Only explicitly authored messages from the engine or reader reach the UI.
export function getImportErrorMessage(error: unknown): string {
  return isImportError(error) ? error.message : IMPORT_FALLBACK_MESSAGE
}

export type ReportAnalysis = {
  analysis: DescriptiveChatAnalysis
  relationshipRead: RelationshipRead
  messageCount: number
}

export type AnalysisRequest = { text: string; referenceNowMs: number }
export type ImportedDescription = ReportAnalysis & { researchContext: ForecastingContext }
export type AnalysisResult = { report: ImportedDescription } | { error: string }

export function describeReport(text: string, referenceNowMs: number): ReportAnalysis {
  const messages = parseExport(text)
  const analysis = describeChat(messages)
  return { analysis, relationshipRead: buildRelationshipRead(analysis, { nowMs: referenceNowMs }), messageCount: messages.length }
}

export function describeImport(text: string, referenceNowMs: number): ImportedDescription {
  const report = describeReport(text, referenceNowMs)
  return { ...report, researchContext: captureForecastingContext(report.analysis.relationshipDynamics) }
}
