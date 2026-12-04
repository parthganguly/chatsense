import { formatDuration, type DescriptiveChatAnalysis, type RelationshipRead } from "@chatsense/core"
import { Caveat, Disclosure, FolioCard, FolioRow, StatGrid, StatTile, Badge } from "@/components/analytics/folio"
import { NarrativeFindingRow } from "@/components/analytics/NarrativeFindingRow"
import { buildToneMap, matchSentenceTone } from "@/components/analytics/participants"
import { RelationshipReadCard } from "@/components/analytics/RelationshipReadCard"
import { TakeawayCard } from "@/components/analytics/TakeawayCard"
import { CarriedContactFigure, CompletedPauseFigure, OngoingQuietFigure, PeriodShiftFigure } from "@/components/charts/ReadFigures"
import { DAILY_INSPECTOR_ID } from "@/components/charts/RhythmFigures"
import {
  CHANGES_NOT_COMPARED_ID,
  OVERVIEW_TOTALS_ID,
  REPORT_HEADING_ID,
  type EvidenceJump,
  type ReportTab,
} from "@/components/navigation/navigationTypes"
import {
  isOngoingUnusualSilence,
  isStaleExportContext,
  primaryShift,
  resolveReferenceClock,
  type ReportClock,
} from "./readModel"
import {
  calendarSpanDays,
  formatDate,
  formatDateRange,
  formatDateTimeWithYear,
  formatMetricValue,
  formatMinutes,
  formatNumber,
  formatPercent,
} from "@/utils/formatting"

function stateTagFor(read: RelationshipRead, ongoingUnusual: boolean, stale: boolean): string {
  switch (read.state) {
    case "pattern_change":
      return "Observed pattern change"
    case "carried_contact":
      return read.carriedContactLabel === "balanced"
        ? "Shared contact balance"
        : read.carriedContactLabel === "mixed"
          ? "Mixed contact picture"
          : "Contact-maintenance lean"
    case "unusual_silence":
      return ongoingUnusual ? (stale ? "Time since export stopped · unusual silence status" : "Ongoing quiet vs history") : "Completed unusual pause"
    case "insufficient_evidence":
      return "Limited evidence"
  }
}

function questionTitle(metric: string): string {
  switch (metric) {
    case "median_reply_minutes":
      return "Did reply timing change?"
    case "messages_per_active_day":
      return "Did daily message volume change?"
    case "turn_share":
      return "Did conversation turn balance change?"
    case "thread_start_share":
      return "Did who starts threads change?"
    case "reconnection_share":
      return "Did who restarts after pauses change?"
    case "follow_up_rate":
      return "Did follow-up pacing change?"
    default:
      return "What measurably changed?"
  }
}

/**
 * Two questions on the first screen, with equal weight: what the data supports,
 * and what was examined but could not be compared.
 */
function PairedQuestions({ read, analysis, onJump }: { read: RelationshipRead; analysis: DescriptiveChatAnalysis; onJump: (jump: EvidenceJump) => void }) {
  if (read.state === "insufficient_evidence") return null
  const earlyLate = analysis.relationshipDynamics.earlyLate.changes
  const uncomparedRestarts = earlyLate.filter((change) => change.metric === "reconnection_share" && change.evidenceState === "insufficient")
  const uncompared = earlyLate.filter((change) => change.evidenceState === "insufficient")
  const cards = []

  if (read.state === "pattern_change") {
    const shift = primaryShift(analysis.relationshipDynamics)
    cards.push(
      <button
        key="shift"
        type="button"
        id="q-primary-shift"
        className="q-card"
        onClick={() => onJump({ dest: "changes", targetId: REPORT_HEADING_ID, triggerId: "q-primary-shift", mode: shift?.mode ?? "earlyLate" })}
      >
        <div className="q-head">
          <span className="q-title">{shift ? questionTitle(shift.rows[0].metric) : questionTitle("")}</span>
          <Badge kind="p0">Measured shift</Badge>
        </div>
        <p className="q-body">{read.summary}</p>
        <div className="q-foot">
          <span>Open early-vs-late &amp; recent-vs-prior evidence</span>
          <span aria-hidden="true">→</span>
        </div>
      </button>,
    )
  }

  if (uncomparedRestarts.length > 0) {
    const sample = uncomparedRestarts[0]
    const missing = sample.earlierValue === null || sample.laterValue === null
    cards.push(
      <button
        key="restarts"
        type="button"
        id="q-restarts-insuff"
        className="q-card insuff"
        onClick={() => onJump({ dest: "changes", targetId: CHANGES_NOT_COMPARED_ID, triggerId: "q-restarts-insuff", mode: "earlyLate" })}
      >
        <div className="q-head">
          <span className="q-title">Did who restarted the chat change?</span>
          <Badge kind={missing ? "unavail" : "insuff"}>{missing ? "Unavailable" : "Too few events"}</Badge>
        </div>
        <p className="q-body tnum">
          {missing
            ? `Not compared. Restarts after a 24h+ pause were not observed in one or both periods (earlier: ${formatMetricValue(sample.metric, sample.earlierValue)}, later: ${formatMetricValue(sample.metric, sample.laterValue)}; n=${formatNumber(sample.earlierSampleSize)}, ${formatNumber(sample.laterSampleSize)}).`
            : `Not compared. The earlier period contains ${formatNumber(sample.earlierSampleSize)} ${sample.earlierSampleSize === 1 ? "restart" : "restarts"} after a 24h+ pause, and the later period contains ${formatNumber(sample.laterSampleSize)} — below the comparison floor.`}
        </p>
        <div className="q-foot">
          <span>Inspect sample floor in Changes</span>
          <span aria-hidden="true">→</span>
        </div>
      </button>,
    )
  } else if (uncompared.length > 0 && read.state !== "pattern_change") {
    cards.push(
      <button
        key="other"
        type="button"
        id="q-other-insuff"
        className="q-card insuff"
        onClick={() => onJump({ dest: "changes", targetId: CHANGES_NOT_COMPARED_ID, triggerId: "q-other-insuff", mode: "earlyLate" })}
      >
        <div className="q-head">
          <span className="q-title">Were all period comparisons testable?</span>
          <Badge kind="insuff">{formatNumber(uncompared.length)} not compared</Badge>
        </div>
        <p className="q-body">Some metrics (such as {uncompared[0].label.toLowerCase()}) had too few observed events or missing periods to compare safely.</p>
        <div className="q-foot">
          <span>Inspect uncompared rows in Changes</span>
          <span aria-hidden="true">→</span>
        </div>
      </button>,
    )
  }

  return cards.length ? (
    <div className="q-pair" role="group" aria-label="Key questions for this read">
      {cards}
    </div>
  ) : null
}

export function OverviewScreen({
  analysis,
  relationshipRead: read,
  clock,
  onJump,
}: {
  analysis: DescriptiveChatAnalysis
  relationshipRead: RelationshipRead
  clock: ReportClock
  onJump: (jump: EvidenceJump) => void
}) {
  const { overview, replyDynamics, narrative, participants } = analysis
  const tones = buildToneMap(participants.map((participant) => participant.sender))
  const spanDays = calendarSpanDays(overview.startedAt, overview.endedAt) ?? 0
  const stopDate = formatDate(overview.endedAt, { includeYear: false })
  const stopDateYear = formatDate(overview.endedAt)
  const stopDateTime = formatDateTimeWithYear(overview.endedAt)
  const isGroup = participants.length > 2

  const quiet = read.ongoingQuiet
  const ongoingUnusual = isOngoingUnusualSilence(read)
  const stale = isStaleExportContext(quiet, clock)
  const reference = resolveReferenceClock(clock)

  // When the read leans on elapsed time since the last exported message, the
  // wording names that cutoff and the measurement clock. The core's numbers
  // are untouched; its limitation and staleness lines render verbatim below.
  const headline =
    ongoingUnusual ? `Time since last exported message (${stopDateYear}) exceeds earlier pauses in this file.` : read.headline
  const summary =
    ongoingUnusual && quiet
      ? `Export stops ${stopDateYear}. Measured from the file's last message to ${reference.label}, ${formatDuration(quiet.minutesSoFar)} has elapsed — longer than ${formatNumber(quiet.longerThanCount)} of the ${formatNumber(quiet.comparableCount)} earlier day-plus quiet stretches recorded in this file. Messages after the cutoff are outside this export.`
      : read.summary

  let figure = null
  if (read.state === "pattern_change") figure = <PeriodShiftFigure analysis={analysis} tones={tones} />
  else if (read.state === "carried_contact") figure = <CarriedContactFigure analysis={analysis} tones={tones} />
  else if (read.state === "unusual_silence") {
    figure = ongoingUnusual ? <OngoingQuietFigure analysis={analysis} read={read} clock={clock} /> : <CompletedPauseFigure analysis={analysis} read={read} />
  } else {
    figure = (
      <FolioCard pad recessed>
        <p className="strong">Why no pattern read is claimed</p>
        <p className="folio-sub">
          This export contains <strong className="tnum">{formatNumber(overview.messageCount)}</strong> {overview.messageCount === 1 ? "message" : "messages"} across{" "}
          <strong className="tnum">{formatNumber(overview.activeDays)}</strong> active {overview.activeDays === 1 ? "day" : "days"} and{" "}
          <strong className="tnum">{formatNumber(replyDynamics.replyCount)}</strong> observed sender {replyDynamics.replyCount === 1 ? "switch" : "switches"}. ChatSense
          requires larger samples before summarizing a pattern change or contact balance.
        </p>
      </FolioCard>
    )
  }

  const evidence = read.evidence.map((line) => {
    const scoped =
      ongoingUnusual && quiet && /^No messages appear after /.test(line)
        ? `The last exported message was ${stopDateTime}. ${formatDuration(quiet.minutesSoFar)} elapsed by ${reference.label}. This file contains no observations after its cutoff.`
        : line
    return { text: scoped, tone: matchSentenceTone(scoped, tones) }
  })

  return (
    <>
      <div className="boundary-bar">
        <span className="tnum">
          <strong>{formatDateRange(overview.startedAt, overview.endedAt, { includeYear: true })}</strong> · {formatNumber(overview.messageCount)} msgs ·{" "}
          {formatNumber(overview.activeDays)} of {formatNumber(spanDays)} active {spanDays === 1 ? "day" : "days"}
        </span>
        {/* Give legacy WebViews a fresh accessibility node when the cutoff changes. */}
        <button
          key={stopDate}
          type="button"
          id="btn-boundary-stop"
          className="boundary-stop"
          onClick={() => onJump({ dest: "rhythm", targetId: DAILY_INSPECTOR_ID, triggerId: "btn-boundary-stop" })}
        >
          <span>File stops {stopDate}</span>
          <span aria-hidden="true">→</span>
        </button>
      </div>

      {isGroup ? (
        <Caveat warn>
          <p>
            <strong>Group chat ({formatNumber(participants.length)} participants):</strong> Two-person relationship reads are not claimed for groups. Sender-switch
            reply timing and paths are approximate.
          </p>
        </Caveat>
      ) : null}

      {stale && quiet ? (
        <Caveat warn>
          <p>
            <strong>{clock.kind === "demo" ? "Committed demo export" : "Older export"} — file stops {stopDateYear}:</strong> Any elapsed figure (
            {formatDuration(quiet.minutesSoFar)}) counts time from the last exported message ({stopDateTime}) to {reference.label}. It does not mean silence
            continued after the export stopped.
          </p>
        </Caveat>
      ) : null}

      <RelationshipReadCard
        read={read}
        stateTag={stateTagFor(read, ongoingUnusual, stale)}
        headline={headline}
        summary={summary}
        figure={figure}
        evidence={evidence}
        questions={<PairedQuestions read={read} analysis={analysis} onJump={onJump} />}
        onOpenEvidence={(section: ReportTab) =>
          onJump({ dest: section, targetId: section === "overview" ? OVERVIEW_TOTALS_ID : REPORT_HEADING_ID, triggerId: "btn-read-details" })
        }
      />

      <section aria-labelledby={OVERVIEW_TOTALS_ID} className="totals-section">
        <h2 id={OVERVIEW_TOTALS_ID} className="section-h2" tabIndex={-1}>
          Observed totals &amp; reply timing
        </h2>
        <TakeawayCard takeaway={narrative.takeaways.overview} />

        <StatGrid>
          <StatTile label="Messages" value={formatNumber(overview.messageCount)} note={`${formatNumber(overview.avgMessagesPerActiveDay)}/active day`} />
          <StatTile label="Participants" value={formatNumber(overview.participantCount)} note={isGroup ? "Group export" : "Direct export"} />
          <StatTile label="Active days" value={`${formatNumber(overview.activeDays)} / ${formatNumber(spanDays)}`} note="Calendar span" />
          <StatTile label="Total words" value={formatNumber(overview.totalWords)} note={`${formatNumber(analysis.threadCount)} threads`} />
          <StatTile label="Sender switches" value={formatNumber(replyDynamics.replyCount)} note="Observed replies" />
          <StatTile label="Median reply" value={formatMinutes(replyDynamics.medianReplyMinutes)} note={`Avg ${formatMinutes(replyDynamics.avgReplyMinutes)}`} />
        </StatGrid>

        <FolioCard>
          <FolioRow heading main={<strong className="muted small">Observed reply-window rates (base: {formatNumber(replyDynamics.replyCount)} sender switches)</strong>} />
          <FolioRow main="Quick replies (under 5 min)" value={formatPercent(replyDynamics.quickReplyRate)} />
          <FolioRow main="Within 1 hour" value={formatPercent(replyDynamics.withinOneHourRate)} />
          <FolioRow main="Within 6 hours" value={formatPercent(replyDynamics.withinSixHoursRate)} />
          <FolioRow main="Within 24 hours" value={formatPercent(replyDynamics.withinDayRate)} />
        </FolioCard>

        <Disclosure summary="Evidence-backed summary, definitions & limitations">
          <p>
            <strong>{narrative.headline}</strong>
          </p>
          <p>{narrative.summary}</p>
          <div className="finding-list">
            {narrative.findings.map((finding) => (
              <NarrativeFindingRow key={finding.id} finding={finding} />
            ))}
          </div>
          <p className="folio-sub">
            <strong>Definitions:</strong> An <em>observed sender switch</em> is a message sent by a different participant than the immediately preceding message.{" "}
            <em>Reply timing</em> measures elapsed time across those switches.
          </p>
          <ul className="col-list">
            {narrative.limitations.map((limitation) => (
              <li key={limitation}>{limitation}</li>
            ))}
          </ul>
          <p className="folio-sub">{narrative.guardrail}</p>
        </Disclosure>
      </section>
    </>
  )
}
