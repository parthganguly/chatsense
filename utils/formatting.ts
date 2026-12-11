import type { ChangeDirection, ChatAnalysis, ForecastingPromotionDecision, MetricKey, ParticipantDynamicsSummary } from "@chatsense/core"

// Presentation formatting only. Dates are the device's local calendar: the
// core keys days by local date, and an ISO instant is shown as the local date
// it falls on. Calendar-only keys ("YYYY-MM-DD") are never parsed as UTC
// midnight, which would show the previous day west of UTC.

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const MONTHS_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
]
const CALENDAR_KEY = /^(\d{4})-(\d{2})-(\d{2})$/

export type DateFormatOptions = { includeYear?: boolean; longMonth?: boolean }

export function formatTrend(trend: ChatAnalysis["activity"]["recentTrend"]): string {
  switch (trend) {
    case "rising":
      return "Higher than prior 7 days"
    case "falling":
      return "Lower than prior 7 days"
    case "stable":
      return "Stable vs prior 7 days"
    case "not_enough_data":
      return "Not enough recent data"
  }
}

export function formatHour(hour: number): string {
  const suffix = hour >= 12 ? "PM" : "AM"
  const displayHour = hour % 12 || 12
  return `${displayHour} ${suffix}`
}

export function formatCalendarKey(key: string, options: DateFormatOptions = {}): string {
  const match = CALENDAR_KEY.exec(key.trim())
  if (!match) return key
  const month = (options.longMonth ? MONTHS_LONG : MONTHS_SHORT)[Number(match[2]) - 1] ?? match[2]
  const day = Number(match[3])
  return options.includeYear ? `${month} ${day}, ${match[1]}` : `${month} ${day}`
}

/** The local calendar date ("YYYY-MM-DD") of an ISO instant, epoch ms, or a calendar key. */
export function toCalendarKey(value: string | number | null | undefined): string | null {
  if (value === null || value === undefined || value === "") return null
  if (typeof value === "string" && CALENDAR_KEY.test(value)) return value
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${date.getFullYear()}-${month}-${day}`
}

export function formatDate(value: string | null | undefined, options: DateFormatOptions = { includeYear: true }): string {
  const key = toCalendarKey(value)
  return key ? formatCalendarKey(key, options) : "No data"
}

export function formatDateRange(
  start: string | null | undefined,
  end: string | null | undefined,
  options: DateFormatOptions = {},
): string {
  const first = toCalendarKey(start)
  const last = toCalendarKey(end)
  if (!first && !last) return "No data"
  if (!first || !last || first === last) return formatCalendarKey((first ?? last)!, options)
  if (options.includeYear && first.slice(0, 4) === last.slice(0, 4)) {
    return `${formatCalendarKey(first)}–${formatCalendarKey(last, { includeYear: true })}`
  }
  return `${formatCalendarKey(first, options)}–${formatCalendarKey(last, options)}`
}

function clockText(date: Date): string {
  const hours = date.getHours()
  const minutes = String(date.getMinutes()).padStart(2, "0")
  return `${hours % 12 || 12}:${minutes} ${hours >= 12 ? "PM" : "AM"}`
}

/** "May 7, 6:30 PM" in device-local time. */
export function formatDateTime(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "No data"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "No data"
  return `${formatCalendarKey(toCalendarKey(value)!)}, ${clockText(date)}`
}

/** "May 7, 2026, 6:30 PM" in device-local time. */
export function formatDateTimeWithYear(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "No data"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "No data"
  const key = toCalendarKey(value)!
  return `${formatCalendarKey(key, { includeYear: true })}, ${clockText(date)}`
}

/** Inclusive number of calendar days between two instants. */
export function calendarSpanDays(start: string, end: string): number | null {
  const first = toCalendarKey(start)
  const last = toCalendarKey(end)
  if (!first || !last) return null
  const [y1, m1, d1] = first.split("-").map(Number)
  const [y2, m2, d2] = last.split("-").map(Number)
  return Math.max(1, Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000) + 1)
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—"
  return new Intl.NumberFormat("en-US").format(Math.round(value))
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—"
  return `${Number.isInteger(value) ? value : value.toFixed(1).replace(/\.0$/, "")}%`
}

export function formatFollowUpFrequency(
  summary: Pick<ParticipantDynamicsSummary, "followUpCount" | "followUpRate" | "followUpRelevantTurnCount"> | undefined,
): string {
  if (!summary) return "Follow-up data unavailable"
  const { followUpCount, followUpRate, followUpRelevantTurnCount } = summary
  const events = `${formatNumber(followUpCount)} follow-up ${followUpCount === 1 ? "event" : "events"}`
  const rate =
    followUpRate === null || followUpRelevantTurnCount <= 0
      ? "Turn rate unavailable"
      : `${formatPercent(followUpRate)} of ${formatNumber(followUpRelevantTurnCount)} eligible ${followUpRelevantTurnCount === 1 ? "turn" : "turns"}`
  return `${events} · ${rate}`
}


export function formatDecimal(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—"
  return Number(value).toFixed(1).replace(/\.0$/, "")
}

export function formatOrdinal(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—"
  const rounded = Math.round(value)
  const lastTwo = rounded % 100
  if (lastTwo >= 11 && lastTwo <= 13) return `${rounded}th`
  return `${rounded}${({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[rounded % 10] ?? "th"}`
}

export function formatMetricValue(metric: MetricKey, value: number | string | null): string {
  if (value === null || value === undefined) return "Not observed"
  switch (metric) {
    case "median_reply_minutes":
      return typeof value === "number" ? formatMinutes(value) : String(value)
    case "turn_share":
    case "thread_start_share":
    case "reconnection_share":
    case "follow_up_rate":
      return typeof value === "number" ? formatPercent(value) : String(value)
    case "messages_per_active_day":
      return typeof value === "number" ? `${formatDecimal(value)}/day` : String(value)
    default:
      return String(value)
  }
}

/** Same rounding as the core's formatDuration, for places that already hold a number. */
export function formatMinutes(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || Number.isNaN(minutes)) return "—"
  if (minutes < 1) return "<1m"
  if (minutes < 60) return `${Math.round(minutes)}m`
  if (minutes < 24 * 60) return `${formatDecimal(minutes / 60)}h`
  return `${formatDecimal(minutes / (24 * 60))}d`
}

export function formatChangeDirection(direction: ChangeDirection): string {
  const labels: Record<ChangeDirection, string> = {
    increased: "Increased",
    decreased: "Decreased",
    stable: "Stable",
    faster: "Faster",
    slower: "Slower",
    shifted: "Shifted",
    unavailable: "Not compared",
  }
  return labels[direction]
}

export function formatForecastStatus(status: string): string {
  return status === "not_validated" ? "Not validated" : status.replace(/_/g, " ")
}

export function formatPromotionState(promotion: ForecastingPromotionDecision): string {
  if (promotion.promoted) return "Passed gate"
  switch (promotion.state) {
    case "failed_gate":
      return "Did not clear gate"
    case "not_applicable":
      return "Not applicable"
    case "passed_method_gate":
      return "Method passed historically; product blocked"
    default:
      return "Not promoted"
  }
}

export function baselineLabel(key: string | null): string {
  return key ? key.replace(/_/g, " ") : "—"
}
