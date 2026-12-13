import { type DescriptiveChatAnalysis, type RelationshipRead } from "@chatsense/core"
import { Caveat, Disclosure, FolioCard, FolioRow, StatGrid, StatTile } from "@/components/analytics/folio"
import { NarrativeFindingRow } from "@/components/analytics/NarrativeFindingRow"
import { buildToneMap, matchSentenceTone, ParticipantMark } from "@/components/analytics/participants"
import { RelationshipReadCard } from "@/components/analytics/RelationshipReadCard"
import { TakeawayCard } from "@/components/analytics/TakeawayCard"
import { CarriedContactFigure, CompletedPauseFigure, CutoffElapsedFigure, PeriodShiftFigure } from "@/components/charts/ReadFigures"
import { DAILY_INSPECTOR_ID } from "@/components/charts/RhythmFigures"
import {
  CHANGES_NOT_COMPARED_ID,
  OVERVIEW_TOTALS_ID,
  REPORT_HEADING_ID,
  type EvidenceJump,
  type ReportTab,
} from "@/components/navigation/navigationTypes"
import {
  isElapsedTimeRead,
  primaryShift,
  type ReportClock,
} from "./readModel"
import { ScopeComparisonPreview } from "./ScopeComparisonPreview"
import {
  calendarSpanDays,
  formatDate,
  formatDateRange,
  formatMinutes,
  formatNumber,
  formatPercent,
} from "@/utils/formatting"

function stateTagFor(read: RelationshipRead, elapsedTimeRead: boolean): string {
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
      return elapsedTimeRead ? "Export cutoff" : "Completed unusual pause"
    case "insufficient_evidence":
      return "Limited evidence"
  }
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
  const isGroup = participants.length > 2
  const elapsedTimeRead = isElapsedTimeRead(read)

  const { adaptiveWindows, pauseSummary, earlyLate, recentPrior } = analysis.relationshipDynamics
  const eligible = adaptiveWindows.filter((window) => window.eligible)
  // Respect the core's choice even when it came from the shorter comparison.
  const mode = primaryShift(analysis.relationshipDynamics)?.mode ?? (earlyLate.available || !recentPrior.available ? "earlyLate" : "recentPrior")
  const comparison = analysis.relationshipDynamics[mode]
  const withheld = comparison.changes.filter((change) => change.evidenceState !== "sufficient")

  let figure = null
  if (read.state === "pattern_change") figure = <PeriodShiftFigure analysis={analysis} tones={tones} />
  else if (read.state === "carried_contact") figure = <CarriedContactFigure analysis={analysis} tones={tones} />
  else if (read.state === "unusual_silence") {
    figure = elapsedTimeRead ? <CutoffElapsedFigure analysis={analysis} read={read} clock={clock} /> : <CompletedPauseFigure analysis={analysis} read={read} />
  } else {
    figure = (
      <FolioCard pad recessed>
        <p className="strong">{isGroup ? "Activity in this group" : "Why no pattern read is claimed"}</p>
        <p className="folio-sub">
          This export contains <strong className="tnum">{formatNumber(overview.messageCount)}</strong> {overview.messageCount === 1 ? "message" : "messages"} across{" "}
          <strong className="tnum">{formatNumber(overview.activeDays)}</strong> active {overview.activeDays === 1 ? "day" : "days"} and{" "}
          <strong className="tnum">{formatNumber(replyDynamics.replyCount)}</strong> observed sender {replyDynamics.replyCount === 1 ? "switch" : "switches"}.
          {!isGroup && " ChatSense requires larger samples before summarizing a pattern change or contact balance."}
        </p>
      </FolioCard>
    )
  }

  const evidence = read.evidence.map((text) => ({ text, tone: matchSentenceTone(text, tones) }))

  return (
    <>
      <div className="record-summary">
        <div className="boundary-bar">
          <div id={REPORT_HEADING_ID} className="tnum" tabIndex={-1}>
            <strong>{formatDateRange(overview.startedAt, overview.endedAt, { includeYear: true })}</strong>
            <div>Active on {formatNumber(overview.activeDays)} of {formatNumber(spanDays)} {spanDays === 1 ? "day" : "days"}</div>
          </div>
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

        <nav aria-label="Explore this export" className="export-index tnum">
          <button type="button" id="explore-people" className="export-index-wide" onClick={() => onJump({ dest: "people", targetId: "people-shares", triggerId: "explore-people" })}>
            <span>
              <strong>{formatNumber(overview.messageCount)} {overview.messageCount === 1 ? "message" : "messages"} by person</strong>
              <span className="sender-list">
                {participants.length <= 4 ? participants.map((person) => (
                  <span key={person.sender}>
                    <ParticipantMark tone={tones.get(person.sender) ?? null} className="inline" />
                    <bdi>{person.sender}</bdi> {formatNumber(person.messageCount)}
                  </span>
                )) : `${formatNumber(participants.length)} participants`}
              </span>
            </span>
            <span aria-hidden="true">→</span>
          </button>
          <div className="export-index-pair">
            <button type="button" id="explore-changes" onClick={() => onJump({ dest: "changes", targetId: REPORT_HEADING_ID, triggerId: "explore-changes", mode })}>
              <span>
                <strong>Compare periods</strong>
                {formatNumber(eligible.length)} of {formatNumber(adaptiveWindows.length)} {adaptiveWindows.length === 1 ? "window" : "windows"} eligible
              </span>
              <span aria-hidden="true">→</span>
            </button>
            <button type="button" id="explore-pauses" onClick={() => onJump({ dest: "rhythm", targetId: "recorded-pauses", triggerId: "explore-pauses" })}>
              <span>
                <strong>Pauses and restarts</strong>
                {formatNumber(pauseSummary.longPauseCount)} completed {pauseSummary.longPauseCount === 1 ? "pause" : "pauses"} (24h+)
              </span>
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </nav>
      </div>
      {isGroup && read.state !== "insufficient_evidence" ? (
        <Caveat warn>
          <p>
            <strong>Group chat ({formatNumber(participants.length)} participants).</strong> A change of sender can’t tell us who the message was for.
            Reply timing is approximate.
          </p>
        </Caveat>
      ) : null}

      <ScopeComparisonPreview analysis={analysis} read={read} tones={tones} onJump={onJump} />

      <div className="overview-read">
        <RelationshipReadCard
          read={read}
          stateTag={`Selected by ChatSense · ${stateTagFor(read, elapsedTimeRead)}`}
          figure={figure}
          evidence={evidence}
          withheld={withheld.length ? (
            <button
              type="button"
              id="see-withheld"
              className="withheld-link"
              onClick={() => onJump({ dest: "changes", targetId: CHANGES_NOT_COMPARED_ID, triggerId: "see-withheld", mode })}
            >
              {comparison.label} · {formatNumber(withheld.length)} of {formatNumber(comparison.changes.length)} measures couldn’t be compared →
            </button>
          ) : null}
          onOpenEvidence={(section: ReportTab) =>
            onJump({ dest: section, targetId: section === "overview" ? OVERVIEW_TOTALS_ID : REPORT_HEADING_ID, triggerId: "btn-read-details", mode: section === "changes" ? mode : undefined })
          }
        />
      </div>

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
