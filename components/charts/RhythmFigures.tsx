import type { ActivitySummary, DescriptiveChatAnalysis } from "@chatsense/core"
import { FigureBox, TextTable } from "@/components/analytics/folio"
import { formatCalendarKey, formatDate, formatHour, formatNumber, formatPercent } from "@/utils/formatting"

// Five statistical states stay visibly different here: an observed count, a
// recorded zero inside the export, and time after the file's last message,
// which is absent rather than zero.

export const DAILY_INSPECTOR_ID = "daily-inspector"

function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many
}

export function DailyActivityFigure({
  analysis,
  selectedDay,
  onSelectDay,
}: {
  analysis: DescriptiveChatAnalysis
  selectedDay: string | null
  onSelectDay: (day: string, focusId: string) => void
}) {
  const days = analysis.activity.dailyCounts
  const { startedAt, endedAt } = analysis.overview
  if (!days.length) {
    return (
      <FigureBox id={DAILY_INSPECTOR_ID} tabIndex={-1} title="Daily message activity">
        <p className="folio-sub">No daily series is available for this export.</p>
      </FigureBox>
    )
  }

  const last = days.length - 1
  const found = days.findIndex((day) => day.label === selectedDay)
  const activeIndex = found === -1 ? last : found
  const active = days[activeIndex]
  const maxCount = Math.max(...days.map((day) => day.count), 1)
  const zeroDays = days.filter((day) => day.count === 0).length
  const startLabel = formatDate(startedAt)
  const endLabel = formatDate(endedAt)
  const firstLabel = formatCalendarKey(days[0].label)
  const lastLabel = formatCalendarKey(days[last].label, { includeYear: true })

  const step = (direction: -1 | 1) => {
    const next = Math.max(0, Math.min(last, activeIndex + direction))
    const atEdge = next === 0 || next === last
    // A disabled button cannot keep focus: hand it to the control that still works.
    const focusId = atEdge ? (direction < 0 ? "btn-step-next" : "btn-step-prev") : direction < 0 ? "btn-step-prev" : "btn-step-next"
    onSelectDay(days[next].label, focusId)
  }

  return (
    <FigureBox
      id={DAILY_INSPECTOR_ID}
      tabIndex={-1}
      title={`Last ${formatNumber(days.length)} calendar ${plural(days.length, "day", "days")} in export`}
      range={`${firstLabel}–${lastLabel}`}
      caption={`Export coverage runs from ${startLabel} through ${endLabel}. A flat baseline tick means zero messages were recorded inside the export window; the hatched area beyond the stop line means no file data exists.`}
      after={
        <TextTable
          summary={`Text table of all ${formatNumber(days.length)} dates`}
          label="Daily message counts table"
          columns={["Date", "Messages", "Status"]}
          rows={days.map((day) => [
            formatCalendarKey(day.label, { includeYear: true }),
            formatNumber(day.count),
            day.count === 0 ? "Recorded zero inside export" : "Active day",
          ])}
        />
      }
    >
      <div className="daily-strip-wrap" role="group" aria-label={`Daily message counts from ${firstLabel} to ${lastLabel} followed by export stop`}>
        {days.map((day) => {
          const label = formatCalendarKey(day.label)
          return (
            <button
              key={day.label}
              type="button"
              id={`day-btn-${day.label}`}
              className="daily-col"
              aria-pressed={day.label === active.label}
              aria-label={`${label}: ${formatNumber(day.count)} ${plural(day.count, "message", "messages")} recorded`}
              title={`${label}: ${formatNumber(day.count)} msgs`}
              onClick={() => onSelectDay(day.label, `day-btn-${day.label}`)}
            >
              {day.count > 0 ? (
                <span className="daily-bar" style={{ height: `${Math.max(8, Math.round((day.count / maxCount) * 100))}%` }} />
              ) : (
                <span className="daily-zero" aria-hidden="true" />
              )}
            </button>
          )
        })}
        <div className="daily-cutoff" title={`File stops ${endLabel}`} aria-hidden="true" />
        <div className="daily-beyond" title={`No data beyond ${endLabel}`} aria-hidden="true" />
      </div>

      <div className="dumbbell-legend legend-tight">
        <span className="legend-item">
          <span className="ev-mark shape-sq flat" style={{ background: "var(--p0)" }} /> Active day
        </span>
        <span className="legend-item">
          <span className="legend-zero" /> Recorded zero ({formatNumber(zeroDays)})
        </span>
        <span className="legend-item">
          <span className="legend-stop" /> File stops {endLabel}
        </span>
      </div>

      <div className="date-stepper" aria-live="polite">
        <div className="date-stepper-readout">
          <div className="strong">{formatCalendarKey(active.label, { longMonth: true, includeYear: true })}</div>
          <div className="tnum date-count">
            {active.count === 0
              ? "0 messages recorded on this date (measured zero inside export)."
              : `${formatNumber(active.count)} ${plural(active.count, "message", "messages")} recorded on this date.`}
          </div>
          {activeIndex === last ? <div className="date-stop">The file stops here. Dates after {endLabel} are absent — not zero.</div> : null}
        </div>
        <div className="date-stepper-controls">
          <button type="button" id="btn-step-prev" className="btn-pill" disabled={activeIndex === 0} aria-label="Previous recorded date" onClick={() => step(-1)}>
            ← Prev
          </button>
          <button type="button" id="btn-step-next" className="btn-pill" disabled={activeIndex === last} aria-label="Next recorded date" onClick={() => step(1)}>
            Next →
          </button>
        </div>
      </div>
    </FigureBox>
  )
}

export function WeekdayAndHourlyFigures({ activity }: { activity: ActivitySummary }) {
  const maxWeekday = Math.max(...activity.weekdayCounts.map((day) => day.count), 1)
  const maxHour = Math.max(...activity.hourlyCounts.map((hour) => hour.count), 1)
  const activeHours = activity.hourlyCounts.filter((hour) => hour.count > 0).length
  const peakHour = formatHour(activity.peakHour)
  const isNight = (hour: number) => hour >= 22 || hour <= 5

  return (
    <>
      <FigureBox title="Weekday activity" range={<>Peak day: <strong>{activity.peakDay || "—"}</strong></>}>
        <div className="hbar-list" role="list" aria-label="Message counts by weekday">
          {activity.weekdayCounts.map((day) => {
            const peak = day.label === activity.peakDay && day.count > 0
            return (
              <div key={day.label} className="hbar-row" role="listitem">
                <span className={peak ? "hbar-peak" : "hbar-name"}>
                  {day.label.slice(0, 3)}
                  {peak ? " · peak" : ""}
                </span>
                <div className="hbar-track" aria-hidden="true">
                  <div className="hbar-fill" style={{ width: `${Math.round((day.count / maxWeekday) * 100)}%` }} />
                </div>
                <span className="tnum hbar-count">{formatNumber(day.count)}</span>
              </div>
            )
          })}
        </div>
      </FigureBox>

      <FigureBox
        title="Hourly activity (24-hour profile)"
        range={
          <>
            Peak: <strong>{peakHour}</strong> · Night share: <strong>{formatPercent(activity.nightMessageRate)}</strong>
          </>
        }
        caption={`${formatNumber(activeHours)} of 24 clock hours contain messages. Plum bars mark late-night/early-morning hours (10 PM–5 AM).`}
        after={
          <TextTable
            summary="Text table for hourly counts"
            label="Hourly message counts table"
            columns={["Hour", "Messages", "Window"]}
            rows={activity.hourlyCounts.map((hour) => [
              formatHour(Number(hour.label)),
              formatNumber(hour.count),
              isNight(Number(hour.label)) ? "Night window (10 PM–5 AM)" : "Daytime",
            ])}
          />
        }
      >
        <div
          className="daily-strip-wrap hourly-strip"
          role="img"
          aria-label={`Hourly message counts across 24 hours; peak hour ${peakHour}; night share ${formatPercent(activity.nightMessageRate)}`}
        >
          {activity.hourlyCounts.map((hour) => (
            <div key={hour.label} className="daily-col" title={`${formatHour(Number(hour.label))}: ${formatNumber(hour.count)} msgs`}>
              {hour.count > 0 ? (
                <span
                  className="daily-bar"
                  style={{
                    height: `${Math.max(8, Math.round((hour.count / maxHour) * 100))}%`,
                    background: isNight(Number(hour.label)) ? "var(--p1)" : "var(--p0)",
                  }}
                />
              ) : (
                <span className="daily-zero" />
              )}
            </div>
          ))}
        </div>
        <div className="hour-axis tnum" aria-hidden="true">
          <span>12 AM</span>
          <span>6 AM</span>
          <span>12 PM</span>
          <span>6 PM</span>
          <span>11 PM</span>
        </div>
      </FigureBox>
    </>
  )
}
