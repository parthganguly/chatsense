import {
  rankNotableChanges,
  READ_MIN_COMPARABLE_PAUSES_TO_RANK,
  READ_UNUSUAL_RANK_MIN_SHARE_PCT,
  RECONNECTION_GAP_MIN,
  type DynamicsComparison,
  type MetricChange,
  type OngoingQuiet,
  type RelationshipDynamics,
  type RelationshipRead,
} from "@chatsense/core"
import { formatDateTimeWithYear } from "@/utils/formatting"

/**
 * Presentation gates for the quiet figure. They only decide what to show; the
 * numbers (minutes so far, comparable count, rank) come from the core
 * unchanged, and the thresholds are the core's own exported constants.
 */

// Notice-only: a live export whose last message is this old gets explicit
// cutoff wording. It never changes a metric.
export const STALE_EXPORT_NOTICE_MIN_DAYS = 14

export type ReportKind = "file" | "demo"

export type ReportClock = {
  /** The device clock handed to the core when the export was analyzed. */
  referenceNowMs: number
  kind: ReportKind
}

/** True only when the quiet meets BOTH core ranking gates (>= 24h and >= 5 comparable day-plus pauses). */
export function isOngoingQuietRankable(quiet: OngoingQuiet | null): boolean {
  return Boolean(
    quiet &&
      quiet.minutesSoFar >= RECONNECTION_GAP_MIN &&
      quiet.comparableCount >= READ_MIN_COMPARABLE_PAUSES_TO_RANK,
  )
}

/** The unusual-silence read is the ongoing variant (not a completed pause) exactly when the quiet ranks as unusual. */
export function isOngoingUnusualSilence(read: RelationshipRead): boolean {
  const quiet = read.ongoingQuiet
  if (read.state !== "unusual_silence" || !quiet || !isOngoingQuietRankable(quiet)) return false
  return quiet.longerThanCount * 100 >= READ_UNUSUAL_RANK_MIN_SHARE_PCT * quiet.comparableCount
}

export function resolveReferenceClock(clock: ReportClock): { ms: number; label: string } {
  return { ms: clock.referenceNowMs, label: formatDateTimeWithYear(clock.referenceNowMs) }
}

/** The committed demo is old by construction; a live export is "older" after 14 days. */
export function isStaleExportContext(quiet: OngoingQuiet | null, clock: ReportClock): boolean {
  if (!quiet) return false
  if (clock.kind === "demo") return quiet.minutesSoFar >= RECONNECTION_GAP_MIN
  return quiet.minutesSoFar >= STALE_EXPORT_NOTICE_MIN_DAYS * 24 * 60
}

export type QuietRankNote =
  | { kind: "ranked"; longerThanCount: number; comparableCount: number }
  | { kind: "under_day"; minutesSoFar: number; comparableCount: number }
  | { kind: "too_few"; comparableCount: number }

/** Why a quiet is, or is not, compared against earlier day-plus pauses. */
export function quietRankNote(quiet: OngoingQuiet): QuietRankNote {
  if (isOngoingQuietRankable(quiet)) {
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
