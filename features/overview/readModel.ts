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
