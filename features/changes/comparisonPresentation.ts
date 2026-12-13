import type { AdaptiveWindow, ComparisonPeriod, MetricChange, MetricKey, RelationshipDynamics } from "@chatsense/core"
import {
  MIN_FOLLOW_UP_RELEVANT_TURNS_PER_PARTICIPANT,
  MIN_RECONNECTIONS_PER_PERIOD,
  MIN_REPLY_LATENCY_PER_PARTICIPANT,
  MIN_THREAD_STARTS_PER_PERIOD,
} from "@chatsense/core/contract"
import { formatDateRange, formatNumber } from "../../utils/formatting"

// A period's endpoints bound the selected windows. Intervening windows may
// have failed eligibility, so never substitute the enclosing span for the set.
export function includedDates(period: ComparisonPeriod, windows: AdaptiveWindow[]) {
  return period.windowIndices.map((index) => {
    const window = windows[index]
    return formatDateRange(window.start, window.end, { includeYear: true }) + (window.partial ? " (partial)" : "")
  }).join(" + ")
}

export function matchesMeasure(
  left: Pick<MetricChange, "metric" | "sender">,
  right: Pick<MetricChange, "metric" | "sender">,
) {
  return left.metric === right.metric && left.sender === right.sender
}

export function measureChoices(dynamics: RelationshipDynamics): MetricChange[] {
  return dynamics.earlyLate.available ? dynamics.earlyLate.changes : dynamics.recentPrior.changes
}

export function findMeasureIndex(
  dynamics: RelationshipDynamics,
  target: Pick<MetricChange, "metric" | "sender">,
): number {
  return measureChoices(dynamics).findIndex((item) => matchesMeasure(item, target))
}

const units: Record<MetricKey, [string, string]> = {
  median_reply_minutes: ["sender switch", "sender switches"],
  turn_share: ["turn", "turns"],
  thread_start_share: ["thread start", "thread starts"],
  reconnection_share: ["restart", "restarts"],
  follow_up_rate: ["eligible turn", "eligible turns"],
  messages_per_active_day: ["message", "messages"],
}

export function sampleUnitPlural(metric: MetricKey): string {
  return units[metric][1]
}

const minimums: Partial<Record<MetricKey, number>> = {
  median_reply_minutes: MIN_REPLY_LATENCY_PER_PARTICIPANT,
  thread_start_share: MIN_THREAD_STARTS_PER_PERIOD,
  reconnection_share: MIN_RECONNECTIONS_PER_PERIOD,
  follow_up_rate: MIN_FOLLOW_UP_RELEVANT_TURNS_PER_PARTICIPANT,
}

// Describe the core's decision. Never apply a threshold here or reconstruct
// event counts from a rounded percentage.
export function sampleNote(change: MetricChange) {
  const minimum = minimums[change.metric]
  return minimum ? `At least ${formatNumber(minimum)} ${units[change.metric][1]} needed in each period.` : ""
}

export function sampleText(metric: MetricKey, size: number, period: ComparisonPeriod) {
  if (metric === "messages_per_active_day") {
    return `${formatNumber(size)} messages on ${formatNumber(period.activeDays)} active days`
  }
  return `${formatNumber(size)} ${units[metric][size === 1 ? 0 : 1]}`
}
