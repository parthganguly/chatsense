import {
  rankNotableChanges,
  READ_MIN_COMPARABLE_PAUSES_TO_RANK,
  READ_UNUSUAL_RANK_MIN_SHARE_PCT,
  RECONNECTION_GAP_MIN,
  type DescriptiveChatAnalysis,
  type DynamicsComparison,
  type MetricChange,
  type MetricKey,
  type OngoingQuiet,
  type RelationshipDynamics,
  type RelationshipRead,
} from "@chatsense/core"
import { findMeasureIndex, matchesMeasure, sampleUnitPlural } from "../changes/comparisonPresentation"

export type ReportClock = {
  /** The device clock handed to the core when the export was analyzed. */
  referenceNowMs: number
}

/** The arithmetic comparison uses the core's elapsed-time and sample gates. */
export function isElapsedTimeRankable(quiet: OngoingQuiet | null): boolean {
  return Boolean(
    quiet &&
      quiet.minutesSoFar >= RECONNECTION_GAP_MIN &&
      quiet.comparableCount >= READ_MIN_COMPARABLE_PAUSES_TO_RANK,
  )
}

/** The timing read uses elapsed time when it qualifies against completed pauses. */
export function isElapsedTimeRead(read: RelationshipRead): boolean {
  const quiet = read.ongoingQuiet
  if (read.state !== "unusual_silence" || !quiet || !isElapsedTimeRankable(quiet)) return false
  return quiet.longerThanCount * 100 >= READ_UNUSUAL_RANK_MIN_SHARE_PCT * quiet.comparableCount
}

export type ElapsedRankNote =
  | { kind: "ranked"; longerThanCount: number; comparableCount: number }
  | { kind: "under_day"; minutesSoFar: number; comparableCount: number }
  | { kind: "too_few"; comparableCount: number }

/** Whether elapsed time can be compared with completed day-plus pauses. */
export function elapsedRankNote(quiet: OngoingQuiet): ElapsedRankNote {
  if (isElapsedTimeRankable(quiet)) {
    return { kind: "ranked", longerThanCount: quiet.longerThanCount, comparableCount: quiet.comparableCount }
  }
  if (quiet.minutesSoFar < RECONNECTION_GAP_MIN) {
    return { kind: "under_day", minutesSoFar: quiet.minutesSoFar, comparableCount: quiet.comparableCount }
  }
  return { kind: "too_few", comparableCount: quiet.comparableCount }
}

export const MIN_COMPARABLE_FOR_RANK = READ_MIN_COMPARABLE_PAUSES_TO_RANK

export type PrimaryShift = {
  /** Which comparison the leading change came from. */
  mode: "earlyLate" | "recentPrior"
  comparison: DynamicsComparison
  /** The leading change plus every other notable change of the same metric in the same comparison. */
  rows: MetricChange[]
}

/**
 * The change the pattern-change read leads with: the core's own ranking across
 * both comparisons, nothing re-ranked here.
 */
export function primaryShift(dynamics: RelationshipDynamics): PrimaryShift | null {
  const ranked = rankNotableChanges(dynamics.earlyLate, dynamics.recentPrior)
  const lead = ranked[0]
  if (!lead) return null
  const mode = dynamics.earlyLate.changes.includes(lead) ? "earlyLate" : "recentPrior"
  const comparison = mode === "earlyLate" ? dynamics.earlyLate : dynamics.recentPrior
  const rows = ranked.filter((change) => change.metric === lead.metric && comparison.changes.includes(change))
  return { mode, comparison, rows: rows.length ? rows : ranked.slice(0, 4) }
}

export type ScopePreviewRow = {
  sender: string | null
  measureIndex: number
  early: MetricChange | null
  recent: MetricChange | null
}

export type ScopeComparisonPreview = {
  metric: MetricKey
  metricLabel: string
  unitPlural: string
  defaultMode: "earlyLate" | "recentPrior"
  earlyAvailable: boolean
  recentAvailable: boolean
  earlyUnavailableReason: string | null
  recentUnavailableReason: string | null
  rows: ScopePreviewRow[]
}

/**
 * Symmetric two-scope preview for Overview before the automatic pattern-change
 * read. For a two-person participant metric, lists both participants in stable
 * export order across both scopes even when one did not cross a threshold. For
 * a global conversation metric, lists one conversation row without inventing a
 * participant. Never selects an arbitrary subset of a group chat.
 */
export function buildScopeComparisonPreview(
  analysis: DescriptiveChatAnalysis,
  read: RelationshipRead,
): ScopeComparisonPreview | null {
  if (read.state !== "pattern_change") return null
  const dynamics = analysis.relationshipDynamics
  const shift = primaryShift(dynamics)
  const lead = shift?.rows[0]
  if (!shift || !lead) return null

  const { earlyLate, recentPrior } = dynamics
  if (!earlyLate.available && !recentPrior.available) return null

  const findIn = (comparison: DynamicsComparison, target: Pick<MetricChange, "metric" | "sender">) =>
    comparison.available ? comparison.changes.find((item) => matchesMeasure(item, target)) ?? null : null

  const rows: ScopePreviewRow[] = []
  if (lead.sender === null) {
    const measureIndex = findMeasureIndex(dynamics, lead)
    if (measureIndex >= 0) {
      rows.push({
        sender: null,
        measureIndex,
        early: findIn(earlyLate, lead),
        recent: findIn(recentPrior, lead),
      })
    }
  } else if (analysis.participants.length === 2) {
    for (const participant of analysis.participants) {
      const target = { metric: lead.metric, sender: participant.sender }
      const measureIndex = findMeasureIndex(dynamics, target)
      if (measureIndex >= 0) {
        rows.push({
          sender: participant.sender,
          measureIndex,
          early: findIn(earlyLate, target),
          recent: findIn(recentPrior, target),
        })
      }
    }
  } else {
    return null
  }

  if (rows.length === 0) return null

  return {
    metric: lead.metric,
    metricLabel: lead.label,
    unitPlural: sampleUnitPlural(lead.metric),
    defaultMode: shift.mode,
    earlyAvailable: earlyLate.available,
    recentAvailable: recentPrior.available,
    earlyUnavailableReason: earlyLate.unavailableReason,
    recentUnavailableReason: recentPrior.unavailableReason,
    rows,
  }
}
