import type { MetricKey } from "@chatsense/core"
import {
  MIN_FOLLOW_UP_RELEVANT_TURNS_PER_PARTICIPANT,
  MIN_RECONNECTIONS_PER_PERIOD,
  MIN_REPLY_LATENCY_PER_PARTICIPANT,
  MIN_THREAD_STARTS_PER_PERIOD,
  NOTABLE_FOLLOW_UP_RATE_ABS_PCT,
  NOTABLE_MESSAGES_PER_ACTIVE_DAY_RELATIVE_PCT,
  NOTABLE_RECONNECTION_SHARE_ABS_PCT,
  NOTABLE_REPLY_LATENCY_ABSOLUTE_MIN,
  NOTABLE_REPLY_LATENCY_RELATIVE_MULTIPLIER,
  NOTABLE_THREAD_START_SHARE_ABS_PCT,
  NOTABLE_TURN_SHARE_ABS_PCT,
} from "@chatsense/core/contract"
import { formatNumber } from "@/utils/formatting"

interface Rule {
  /** The always-visible sentence: what this measure needs to be called notable. */
  line: string
  /** Extra rules, shown on demand. */
  details: string[]
}

const NO_MINIMUM = "No minimum count applies, so a short period can qualify."

// The core decides notability. This only describes its rule, using its constants.
function shareRule(points: number, sample: string): Rule {
  return {
    line: `Notable: the two shares differ by at least ${formatNumber(points)} percentage points.`,
    details: [
      `Points, not percent: 40% → ${40 + points}% is ${formatNumber(points)} points. Smaller gaps show as No notable shift.`,
      "A share of 0% is compared like any value; an unobserved share isn’t treated as 0%.",
      sample,
    ],
  }
}

const rules: Record<MetricKey, Rule> = {
  median_reply_minutes: {
    line: `Notable: one median is at least ${formatNumber(NOTABLE_REPLY_LATENCY_RELATIVE_MULTIPLIER)}× the other and they differ by at least ${formatNumber(NOTABLE_REPLY_LATENCY_ABSOLUTE_MIN)} minutes.`,
    details: [
      "Both tests must pass. A median of 0 can’t form a ratio, and an unobserved median isn’t compared.",
      `Each period needs at least ${formatNumber(MIN_REPLY_LATENCY_PER_PARTICIPANT)} sender switches by this person. With fewer, the values are withheld.`,
      "The median belongs to the person sending the later message. A sender switch alone doesn’t identify the intended recipient.",
    ],
  },
  turn_share: shareRule(NOTABLE_TURN_SHARE_ABS_PCT, NO_MINIMUM),
  thread_start_share: shareRule(
    NOTABLE_THREAD_START_SHARE_ABS_PCT,
    `Each period needs at least ${formatNumber(MIN_THREAD_STARTS_PER_PERIOD)} thread starts from all senders. With fewer, the values are withheld.`,
  ),
  reconnection_share: shareRule(
    NOTABLE_RECONNECTION_SHARE_ABS_PCT,
    `Each period needs at least ${formatNumber(MIN_RECONNECTIONS_PER_PERIOD)} restarts from all senders. With fewer, the values are withheld.`,
  ),
  follow_up_rate: shareRule(
    NOTABLE_FOLLOW_UP_RATE_ABS_PCT,
    `Each period needs at least ${formatNumber(MIN_FOLLOW_UP_RELEVANT_TURNS_PER_PARTICIPANT)} eligible turns by this person. With fewer, the values are withheld.`,
  ),
  messages_per_active_day: {
    line: `Notable: the daily rate rises or drops by at least ${formatNumber(NOTABLE_MESSAGES_PER_ACTIVE_DAY_RELATIVE_PCT)}% from the earlier period.`,
    details: [
      `10/day → ${Math.round(10 + (10 * NOTABLE_MESSAGES_PER_ACTIVE_DAY_RELATIVE_PCT) / 100)}/day is ${formatNumber(NOTABLE_MESSAGES_PER_ACTIVE_DAY_RELATIVE_PCT)}%. A drop counts the same way.`,
      "An earlier rate of 0 has no percentage change, so it is never notable. An unobserved rate isn’t compared.",
      NO_MINIMUM,
    ],
  },
}

/**
 * One line says what makes the selected measure notable; the rest opens on
 * demand. Mount after the period pairs. It never evaluates a comparison.
 */
export function ComparisonRule({ metric, className }: { metric: MetricKey; className?: string }) {
  const rule = rules[metric]
  if (!rule) return null
  return (
    <div className={`comparison-rule${className ? ` ${className}` : ""}`} data-metric={metric}>
      <p className="measure-definition comparison-rule-line">{rule.line}</p>
      <details className="fold fold-flush comparison-rule-more">
        <summary>How notable is decided</summary>
        <div className="fold-body">
          <ul className="col-list">
            {rule.details.map((text) => <li key={text}>{text}</li>)}
          </ul>
          <p>
            Notable means the gap cleared this threshold in these exported messages. Shown values are rounded. It
            doesn’t show why, and comparisons that reuse the same windows can’t confirm each other.
          </p>
        </div>
      </details>
    </div>
  )
}
