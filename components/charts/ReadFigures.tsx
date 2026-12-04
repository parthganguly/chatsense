import {
  completedQuietStretches,
  formatDuration,
  type DescriptiveChatAnalysis,
  type MetricChange,
  type RelationshipRead,
} from "@chatsense/core"
import { FigureBox, TextTable } from "@/components/analytics/folio"
import { ParticipantMark, toneAt, toneFor, type ToneMap } from "@/components/analytics/participants"
import {
  isOngoingQuietRankable,
  isStaleExportContext,
  MIN_COMPARABLE_FOR_RANK,
  primaryShift,
  quietRankNote,
  resolveReferenceClock,
  type QuietRankNote,
  type ReportClock,
} from "@/features/overview/readModel"
import {
  formatChangeDirection,
  formatDate,
  formatDateRange,
  formatDateTime,
  formatDateTimeWithYear,
  formatMetricValue,
  formatMinutes,
  formatNumber,
  formatPercent,
} from "@/utils/formatting"

// Visual grammar (design constitution section 5): figures are HTML/CSS tracks
// so they scale with 200% text, every figure has a written alternative, and no
// figure draws a line the data does not support.

function shiftTitle(change: MetricChange): string {
  switch (change.metric) {
    case "median_reply_minutes":
      return "Median reply timing by period"
    case "messages_per_active_day":
      return "Messages per active day by period"
    case "turn_share":
      return "Conversation turn share by period"
    case "thread_start_share":
      return "Thread-start share by period"
    case "reconnection_share":
      return "Restart share after 24h+ pauses by period"
    case "follow_up_rate":
      return "Follow-up rate before a reply by period"
  }
}

/**
 * Period shift: drawn only for the pattern-change read. Each person keeps a
 * separate track with their own earlier and later values and sample sizes, so no
 * crossing line implies a change date the data cannot show.
 */
export function PeriodShiftFigure({ analysis, tones }: { analysis: DescriptiveChatAnalysis; tones: ToneMap }) {
  const shift = primaryShift(analysis.relationshipDynamics)
  if (!shift) return null
  const { rows, comparison } = shift
  const lead = rows[0]
  const singleMetric = rows.every((row) => row.metric === lead.metric)
  const numbers = rows.flatMap((row) => [row.earlierValue, row.laterValue]).filter((value): value is number => typeof value === "number")
  const maxValue = Math.max(...numbers, 1)
  const earlySpan = formatDateRange(comparison.earlierPeriod.start, comparison.earlierPeriod.end)
  const lateSpan = formatDateRange(comparison.laterPeriod.start, comparison.laterPeriod.end)
  const place = (value: number | string | null) => Math.max(6, Math.min(94, (Number(value) / maxValue) * 86 + 6))

  return (
    <FigureBox
      title={singleMetric ? shiftTitle(lead) : "Notable measured shifts"}
      range={`${comparison.label}: ${earlySpan} vs ${lateSpan}`}
      caption="Each track plots two separate period values with exact event counts (n). Tracks stay separate so no unmeasured mid-window crossing date is implied."
      after={
        <TextTable
          summary="Text table for this chart"
          label="Text table for period shift chart"
          columns={["Person", "Metric", "Earlier", "Later", "Direction"]}
          rows={rows.map((row) => [
            <bdi key="p">{row.sender ?? "Chat"}</bdi>,
            row.label,
            `${formatMetricValue(row.metric, row.earlierValue)} (n=${formatNumber(row.earlierSampleSize)})`,
            `${formatMetricValue(row.metric, row.laterValue)} (n=${formatNumber(row.laterSampleSize)})`,
            formatChangeDirection(row.direction),
          ])}
        />
      }
    >
      <div className="dumbbell-legend" aria-hidden="true">
        <span className="legend-item">
          <span className="legend-dot" /> Earlier ({earlySpan})
        </span>
        <span className="legend-item">
          <span className="legend-dot filled" /> Later ({lateSpan})
        </span>
      </div>
      <div className="dumbbell-list">
        {rows.map((row, index) => {
          const tone = row.sender ? toneFor(tones, row.sender, index) : toneAt(index)
          const earlier = place(row.earlierValue)
          const later = place(row.laterValue)
          const earlierText = formatMetricValue(row.metric, row.earlierValue)
          const laterText = formatMetricValue(row.metric, row.laterValue)
          const direction = formatChangeDirection(row.direction)
          const shapeClass = tone.shape === "square" ? " shape-sq" : ""
          return (
            <div key={`${row.sender ?? "chat"}-${row.metric}`} className="dumbbell-row" style={{ color: tone.color }}>
              <div className="dumbbell-top">
                <span className="dumbbell-name">
                  <ParticipantMark tone={tone} className="flat" />
                  <bdi>{row.sender ? (singleMetric ? row.sender : `${row.sender} · ${row.label}`) : row.label}</bdi>
                </span>
                <span className="tnum dumbbell-values">
                  <strong>
                    {earlierText} → {laterText}
                  </strong>
                  <span className="dumbbell-meta">
                    {" "}
                    · {direction} · n={formatNumber(row.earlierSampleSize)}, {formatNumber(row.laterSampleSize)}
                  </span>
                </span>
              </div>
              <div
                className="dumbbell-track"
                role="img"
                aria-label={`${row.sender ?? row.label}: earlier ${earlierText} (${formatNumber(row.earlierSampleSize)} events), later ${laterText} (${formatNumber(row.laterSampleSize)} events), ${direction}`}
              >
                <div className="dumbbell-axis" />
                <div className="dumbbell-span" style={{ left: `${Math.min(earlier, later).toFixed(1)}%`, width: `${Math.abs(later - earlier).toFixed(1)}%` }} />
                <div className={`dumbbell-dot${shapeClass}`} style={{ left: `${earlier.toFixed(1)}%` }} title={`Earlier (${earlySpan}): ${earlierText}`} />
                <div className={`dumbbell-dot later${shapeClass}`} style={{ left: `${later.toFixed(1)}%` }} title={`Later (${lateSpan}): ${laterText}`} />
              </div>
            </div>
          )
        })}
      </div>
    </FigureBox>
  )
}

/** One stacked bar over every participant, with a legend that names each person and their exact count. */
export function ShareBar({
  title,
  total,
  unit,
  items,
  tones,
}: {
  title: string
  total: number
  unit: string
  items: { sender: string; value: number; share: number | null }[]
  tones: ToneMap
}) {
  if (total <= 0) {
    return (
      <div className="share-block">
        <div className="dumbbell-top">
          <span className="share-title">{title}</span>
          <span className="tnum muted">0 observed in export</span>
        </div>
      </div>
    )
  }
  const aria = `${title}: ${items.map((item) => `${item.sender} ${formatNumber(item.value)} of ${formatNumber(total)}`).join(", ")}`
  return (
    <div className="share-block">
      <div className="dumbbell-top">
        <span className="share-title">{title}</span>
        <span className="tnum muted">
          {formatNumber(total)} {unit}
        </span>
      </div>
      <div className="share-bar" role="img" aria-label={aria}>
        {items
          .filter((item) => item.value > 0)
          .map((item, index) => (
            <div
              key={item.sender}
              className="share-seg"
              style={{ width: `${((item.value / total) * 100).toFixed(1)}%`, background: toneFor(tones, item.sender, index).color }}
              title={`${item.sender}: ${formatNumber(item.value)} (${Math.round((item.value / total) * 100)}%)`}
            />
          ))}
      </div>
      <div className="dumbbell-legend legend-flush">
        {items.map((item, index) => (
          <span key={item.sender} className="legend-item tnum">
            <ParticipantMark tone={toneFor(tones, item.sender, index)} className="flat" />
            <bdi>{item.sender}</bdi>:{" "}
            {item.share !== null ? (
              <>
                <strong>{formatPercent(item.share)}</strong> ({formatNumber(item.value)})
              </>
            ) : (
              <>
                <strong>{formatNumber(item.value)}</strong> ({Math.round((item.value / total) * 100)}%)
              </>
            )}
          </span>
        ))}
      </div>
    </div>
  )
}

/**
 * Carried contact: the four constructs the read checks, each with its exact
 * denominator and every participant, not just the first two.
 */
export function CarriedContactFigure({ analysis, tones }: { analysis: DescriptiveChatAnalysis; tones: ToneMap }) {
  const summaries = analysis.relationshipDynamics.participantSummaries
  if (!summaries.length) return null
  const sum = (pick: (summary: (typeof summaries)[number]) => number) => summaries.reduce((total, summary) => total + pick(summary), 0)
  const followUps = summaries.filter((summary) => summary.followUpRate !== null && summary.followUpRelevantTurnCount > 0)
  const totalMessages = sum((summary) => summary.messageCount)
  const bars = (title: string, pick: (summary: (typeof summaries)[number]) => number) => (
    <ShareBar
      title={title}
      total={sum(pick)}
      unit="total"
      items={summaries.map((summary) => ({ sender: summary.sender, value: pick(summary), share: null }))}
      tones={tones}
    />
  )

  return (
    <FigureBox
      title="Contact-maintenance constructs"
      range={`${formatNumber(summaries.length)} participants`}
      caption={`Shows the four constructs checked by the contact-maintenance read with exact event denominators. Total message volume (${formatNumber(totalMessages)} msgs): ${summaries.map((summary) => `${summary.sender} ${formatNumber(summary.messageCount)}`).join(", ")}.`}
    >
      {bars("Conversation thread starts", (summary) => summary.threadStarts)}
      {bars("Restarts after 24h+ pauses", (summary) => summary.reconnectionCount)}
      {followUps.length > 0 ? (
        <div className="share-block">
          <div className="dumbbell-top">
            <span className="share-title">Follow-up rate before a reply</span>
            <span className="tnum muted">Per-sender turn rate</span>
          </div>
          <div className="dumbbell-legend legend-flush">
            {followUps.map((summary, index) => (
              <span key={summary.sender} className="legend-item tnum">
                <ParticipantMark tone={toneFor(tones, summary.sender, index)} className="flat" />
                <bdi>{summary.sender}</bdi>: <strong>{formatPercent(summary.followUpRate)}</strong> ({formatNumber(summary.followUpCount)} of{" "}
                {formatNumber(summary.followUpRelevantTurnCount)} turns)
              </span>
            ))}
          </div>
        </div>
      ) : null}
      {bars("Conversation turn share", (summary) => summary.turnCount)}
    </FigureBox>
  )
}

function rankText(note: QuietRankNote): string {
  switch (note.kind) {
    case "ranked":
      return `Longer than ${formatNumber(note.longerThanCount)} of ${formatNumber(note.comparableCount)} comparable completed day-plus (24h+) pauses.`
    case "under_day":
      return `Not ranked: elapsed time (${formatDuration(note.minutesSoFar)}) is under 24h; ranking compares only quiet stretches of 24h or longer against earlier completed day-plus pauses (${formatNumber(note.comparableCount)} in this export).`
    case "too_few":
      return `Not ranked: ranking requires at least ${formatNumber(MIN_COMPARABLE_FOR_RANK)} earlier completed day-plus (24h+) pauses (this export has ${formatNumber(note.comparableCount)}).`
  }
}

function median(values: number[]): number | null {
  if (!values.length) return null
  const sorted = [...values].sort((left, right) => left - right)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2)
}

/**
 * Right-censored quiet. The right panel is time elapsed since the file's last
 * message as of a named clock; the export cannot show whether silence continued
 * after its cutoff. Completed day-plus pauses stay on the left, never mixed with
 * the open stretch or with the all-gaps median.
 */
export function OngoingQuietFigure({ analysis, read, clock }: { analysis: DescriptiveChatAnalysis; read: RelationshipRead; clock: ReportClock }) {
  const quiet = read.ongoingQuiet
  if (!quiet) return null
  const dynamics = analysis.relationshipDynamics
  const endDate = formatDate(analysis.overview.endedAt)
  const endDateTime = formatDateTimeWithYear(analysis.overview.endedAt)
  const rankable = isOngoingQuietRankable(quiet)
  const stale = isStaleExportContext(quiet, clock)
  const reference = resolveReferenceClock(clock)
  const stretches = completedQuietStretches(dynamics.turns)
  const durations = stretches.map((stretch) => stretch.durationMinutes)
  const longestAll = analysis.silenceSummary.longestSilenceMinutes ?? dynamics.pauseSummary.longestPauses[0]?.durationMinutes ?? null
  const medianAll = dynamics.pauseSummary.medianInterMessageGapMinutes
  const note = rankText(quietRankNote(quiet))
  const allGaps = medianAll !== null ? ` Separate all-gap reference (all observed gaps, including short back-and-forth replies): median ${formatMinutes(medianAll)}, longest ${formatMinutes(longestAll)}.` : ""
  const aria = `${stale ? "Elapsed time since export cutoff" : "Completed day-plus pauses vs ongoing quiet"}: ${stretches.length} completed day-plus pauses, export stops ${endDateTime}, ${formatDuration(quiet.minutesSoFar)} elapsed as of ${reference.label}. ${note}`

  return (
    <FigureBox
      title={stale ? "Export cutoff vs elapsed time since last message" : "Completed 24h+ pauses vs open quiet"}
      range={`Export stops ${endDate}`}
      caption={
        <>
          <strong>{stale ? "Conditional on export cutoff:" : "Right-censored:"}</strong> The file stops on {endDate}. The elapsed figure measures time since its
          last message. The export cannot establish whether silence continued after that date. {note}
          {allGaps}
        </>
      }
    >
      <div className="clock-note tnum">
        <strong>Measured as of {reference.label}</strong> · Last exported message: {endDateTime}
      </div>
      <div className="quiet-track" role="img" aria-label={aria}>
        <div className="quiet-past">
          <div className="small muted">Completed day-plus pauses in export</div>
          {stretches.length > 0 ? (
            <>
              <div className="tnum strong">Longest 24h+ pause: {formatMinutes(Math.max(...durations))}</div>
              <div className="tnum small muted">
                Typical (median) 24h+ pause: {formatMinutes(median(durations))} · n={formatNumber(stretches.length)}
              </div>
            </>
          ) : (
            <>
              <div className="tnum strong">0 completed pauses ≥ 24h</div>
              <div className="tnum small muted">Longest of all observed gaps: {formatMinutes(longestAll)}</div>
            </>
          )}
        </div>
        <div className="quiet-cutoff-edge" title={`Export stops ${endDate}`} aria-hidden="true" />
        <div className={`quiet-open${rankable ? "" : " unranked"}`}>
          <div className="small semibold">Elapsed since the last exported message</div>
          <div className="tnum strong">
            {formatDuration(quiet.minutesSoFar)} {stale ? "since cutoff" : "so far"}
          </div>
          <div className="small">After cutoff · no observations</div>
        </div>
      </div>
    </FigureBox>
  )
}

/** A completed unusual pause: history that already ended inside the export, never an open quiet. */
export function CompletedPauseFigure({ analysis, read }: { analysis: DescriptiveChatAnalysis; read: RelationshipRead }) {
  const stretches = completedQuietStretches(analysis.relationshipDynamics.turns)
  const endDate = formatDate(analysis.overview.endedAt)

  if (stretches.length >= 2) {
    const latest = stretches[stretches.length - 1]
    const earlier = stretches.slice(0, -1)
    const durations = earlier.map((stretch) => stretch.durationMinutes)
    const longerThan = earlier.filter((stretch) => stretch.durationMinutes < latest.durationMinutes).length
    const span = `${formatDateTime(latest.startedAt)} → ${formatDateTime(latest.endedAt)}`
    return (
      <FigureBox
        title="Most recent completed 24h+ pause vs earlier history"
        range={`Ended inside export (stops ${endDate})`}
        caption={
          <>
            <strong>Completed historical pause:</strong> Longer than {formatNumber(longerThan)} of {formatNumber(earlier.length)} earlier completed day-plus
            (24h+) pauses. Because this stretch already ended inside the export, it is history — not an ongoing quiet.
          </>
        }
      >
        <div
          className="quiet-track"
          role="img"
          aria-label={`Completed unusual pause: ${formatMinutes(latest.durationMinutes)} (${span}), restarted by ${latest.restartedBy}, longer than ${longerThan} of ${earlier.length} earlier day-plus pauses.`}
        >
          <div className="quiet-past">
            <div className="small muted">Earlier completed 24h+ pauses (n={formatNumber(earlier.length)})</div>
            <div className="tnum strong">
              Typical {formatMinutes(median(durations))} · Longest {formatMinutes(Math.max(...durations))}
            </div>
            <div className="small muted">Historical baseline</div>
          </div>
          <div className="quiet-cutoff-edge" aria-hidden="true" />
          <div className="quiet-past quiet-done">
            <div className="small semibold">Completed pause (already ended)</div>
            <div className="tnum strong">{formatMinutes(latest.durationMinutes)}</div>
            <div className="tnum small">
              {span} · next message by <bdi>{latest.restartedBy}</bdi>
            </div>
          </div>
        </div>
      </FigureBox>
    )
  }

  const facts = read.evidence.slice(0, 3)
  if (!facts.length) return null
  return (
    <FigureBox
      title="Completed unusual pause (historical)"
      range={`Export stops ${endDate}`}
      caption="Already ended inside this export; historical timing measurement rather than an open quiet."
    >
      <p className="folio-sub">{facts[0]}</p>
      {facts[2] ? <p className="folio-sub">{facts[2]}</p> : null}
    </FigureBox>
  )
}
