import type { AdaptiveWindow, DescriptiveChatAnalysis, DynamicsComparison, MetricChange } from "@chatsense/core"
import { MIN_WINDOW_ACTIVE_DAYS, MIN_WINDOW_MESSAGES } from "@chatsense/core/contract"
import { Badge, Caveat, Disclosure, FolioCard, FolioRow, TextTable, type BadgeKind } from "@/components/analytics/folio"
import { NarrativeSection } from "@/components/analytics/NarrativeSection"
import { TakeawayCard } from "@/components/analytics/TakeawayCard"
import { CHANGES_NOT_COMPARED_ID, REPORT_HEADING_ID, type ComparisonMode } from "@/components/navigation/navigationTypes"
import {
  formatChangeDirection,
  formatDateRange,
  formatMetricValue,
  formatMinutes,
  formatNumber,
  formatPercent,
} from "@/utils/formatting"
import type { ResearchState } from "@/features/import/evaluateResearchInWorker"
import { MeasureComparison } from "./MeasureComparison"
import { includedDates, sampleNote } from "./comparisonPresentation"
import { ForecastingResearch } from "./ForecastingResearch"

function ChangeTitle({ change }: { change: MetricChange }) {
  return change.sender ? (
    <>
      <bdi>{change.sender}</bdi> · {change.label}
    </>
  ) : (
    <>{change.label}</>
  )
}

function directionKind(change: MetricChange): BadgeKind {
  if (change.direction === "faster" || change.direction === "increased") return "p0"
  if (change.direction === "slower" || change.direction === "decreased") return "p1"
  return "neutral"
}

function MeasuredRow({ change }: { change: MetricChange }) {
  return (
    <FolioRow
      main={<span className="row-title"><ChangeTitle change={change} /></span>}
      sub={`Sample: ${formatNumber(change.earlierSampleSize)} earlier, ${formatNumber(change.laterSampleSize)} later · ${change.explanation}`}
      value={
        <>
          <div>
            {formatMetricValue(change.metric, change.earlierValue)} → {formatMetricValue(change.metric, change.laterValue)}
          </div>
          {change.notable ? (
            <div className="row-badge">
              <Badge kind={directionKind(change)}>{formatChangeDirection(change.direction)}</Badge>
            </div>
          ) : null}
        </>
      }
    />
  )
}

// A value missing from a period is a different statement from a sample that is
// too small to compare, and the two never share a label.
function UncomparedRow({ change }: { change: MetricChange }) {
  const missing = change.earlierValue === null || change.laterValue === null
  return (
    <FolioRow
      recessed
      main={<span className="row-title"><ChangeTitle change={change} /></span>}
      sub={
        missing
          ? `Not observed in one or both periods (earlier: ${formatMetricValue(change.metric, change.earlierValue)}, later: ${formatMetricValue(change.metric, change.laterValue)}; n=${formatNumber(change.earlierSampleSize)}, ${formatNumber(change.laterSampleSize)}).`
          : `Sample below comparison floor: ${formatNumber(change.earlierSampleSize)} earlier, ${formatNumber(change.laterSampleSize)} later. ${sampleNote(change)}`
      }
      value={<Badge kind={missing ? "unavail" : "insuff"}>{missing ? "Unavailable" : "Too few events"}</Badge>}
    />
  )
}

function ComparisonBlock({ comparison, windows }: { comparison: DynamicsComparison; windows: AdaptiveWindow[] }) {
  if (!comparison.available) {
    return (
      <FolioCard pad recessed>
        <p className="strong">{comparison.label} unavailable</p>
        <p className="folio-sub">{comparison.unavailableReason ?? "Not enough eligible comparison windows in this export."}</p>
      </FolioCard>
    )
  }

  const { earlierPeriod: earlier, laterPeriod: later, changes } = comparison
  const notable = changes.filter((change) => change.evidenceState === "sufficient" && change.notable)
  const stable = changes.filter((change) => change.evidenceState === "sufficient" && !change.notable)
  const uncompared = changes.filter((change) => change.evidenceState !== "sufficient")
  const periodLine = (name: string, period: typeof earlier) => (
    <div className="folio-sub tnum period-line">
      <strong>{name}:</strong> {includedDates(period, windows)} ({formatNumber(period.messageCount)} msgs,{" "}
      {formatNumber(period.activeDays)} active days, {formatNumber(period.turnCount)} turns, {formatNumber(period.threadCount)} threads,{" "}
      {formatNumber(period.reconnectionCount)} restarts)
    </div>
  )

  return (
    <>
      <FolioCard pad>
        <div className="strong">{comparison.label} windows</div>
        {periodLine("Earlier", earlier)}
        {periodLine("Later", later)}
      </FolioCard>

      <h2 className="section-h2">Notable shifts ({formatNumber(notable.length)})</h2>
      {notable.length ? (
        <FolioCard>
          {notable.map((change) => (
            <MeasuredRow key={`${change.sender ?? "chat"}-${change.metric}`} change={change} />
          ))}
        </FolioCard>
      ) : (
        <FolioCard pad>
          <p className="folio-sub">No metric crossed the notable-change threshold between these two periods.</p>
        </FolioCard>
      )}

      <h2 className="section-h2">Below the notable-change threshold ({formatNumber(stable.length)})</h2>
      {stable.length ? (
        <FolioCard>
          {stable.map((change) => (
            <MeasuredRow key={`${change.sender ?? "chat"}-${change.metric}`} change={change} />
          ))}
        </FolioCard>
      ) : (
        <FolioCard pad>
          <p className="folio-sub">No additional measures met the sample minimums.</p>
        </FolioCard>
      )}

      <h2 id={CHANGES_NOT_COMPARED_ID} className="section-h2" tabIndex={-1}>
        Not compared — insufficient or unavailable ({formatNumber(uncompared.length)})
      </h2>
      <p className="section-lead">
        Distinguishes metrics that were not observed in a period (<em>Unavailable</em>) from metrics with too few events to compare reliably (<em>Too few events</em>).
      </p>
      {uncompared.length ? (
        <FolioCard>
          {uncompared.map((change) => (
            <UncomparedRow key={`${change.sender ?? "chat"}-${change.metric}`} change={change} />
          ))}
        </FolioCard>
      ) : (
        <FolioCard pad>
          <p className="folio-sub">Every tracked metric met comparison support in both periods.</p>
        </FolioCard>
      )}
    </>
  )
}

function AdaptiveWindows({ analysis }: { analysis: DescriptiveChatAnalysis }) {
  const { adaptiveWindows: windows } = analysis.relationshipDynamics
  if (!windows.length) return null
  return (
    <>
      <h2 className="section-h2">Adaptive export windows ({formatNumber(windows.length)})</h2>
      <FolioCard>
        {windows.map((window) => (
          <div key={window.index} className="folio-row folio-row-block">
            <div className="task-head">
              <strong className="tnum">
                Window {formatNumber(window.index + 1)} · {formatDateRange(window.start, window.end, { includeYear: true })}
              </strong>
              <span className="badge-pair">
                <Badge kind={window.partial ? "warn" : "neutral"}>{window.partial ? "Partial" : "Full"}</Badge>{" "}
                <Badge kind={window.eligible ? "ok" : "insuff"}>{window.eligible ? "Eligible" : "Below floor"}</Badge>
              </span>
            </div>
            <div className="folio-sub tnum">
              {formatNumber(window.messageCount)} msgs · {formatNumber(window.activeDays)} active days · {formatNumber(window.turnCount)} turns ·{" "}
              {formatNumber(window.threadCount)} threads · {formatNumber(window.reconnectionCount)} restarts
            </div>
            {window.participants.length ? (
              <TextTable
                summary="Participant breakdown"
                label={`Window ${formatNumber(window.index + 1)} participant breakdown`}
                columns={["Person", "Msgs", "Turn share", "Median reply", "Starts"]}
                rows={window.participants.map((person) => [
                  <bdi key="n">{person.sender}</bdi>,
                  formatNumber(person.messageCount),
                  formatPercent(person.turnShare),
                  `${formatMinutes(person.medianReplyMinutes)} (n=${formatNumber(person.replySampleCount)})`,
                  formatNumber(person.threadStarts),
                ])}
              />
            ) : null}
          </div>
        ))}
      </FolioCard>
    </>
  )
}

export function ChangesScreen({
  analysis,
  mode,
  onModeChange,
  selectedIndex,
  onSelect,
  research,
  onRequestResearch,
  onCancelResearch,
  importing,
}: {
  research: ResearchState
  onRequestResearch: () => void
  onCancelResearch: () => void
  importing: boolean
  analysis: DescriptiveChatAnalysis
  mode: ComparisonMode
  onModeChange: (mode: ComparisonMode) => void
  selectedIndex: number | null
  onSelect: (index: number) => void
}) {
  const dynamics = analysis.relationshipDynamics
  const comparison = dynamics[mode]
  const takeaway = analysis.narrative.takeaways.changes
  const eligible = dynamics.adaptiveWindows.filter((window) => window.eligible).length

  return (
    <>
      {dynamics.recentPrior.available || dynamics.earlyLate.available ? (
        <>
          <div className="read-meta-row changes-meta">{takeaway.title}</div>
          <h1 id={REPORT_HEADING_ID} tabIndex={-1} className="read-h1 changes-h1">Changes over time</h1>
          <MeasureComparison dynamics={dynamics} selectedIndex={selectedIndex} onSelect={onSelect} />
          <Disclosure summary="What ChatSense picked across all measures">
            <TakeawayCard takeaway={takeaway} />
          </Disclosure>
        </>
      ) : (
        <TakeawayCard heading="Changes over time" takeaway={takeaway} />
      )}
      <h2 className="section-h2">All measures by period</h2>
      <p className="section-lead">
        {formatNumber(eligible)} of {formatNumber(dynamics.adaptiveWindows.length)} windows qualify.
        Each covers up to {formatNumber(dynamics.windowSizeDays)} days and needs at least {formatNumber(MIN_WINDOW_MESSAGES)} messages
        on {formatNumber(MIN_WINDOW_ACTIVE_DAYS)} or more active days. Early vs late uses the first two and last two eligible windows.
        Recent vs prior compares the last two with each other.
      </p>

      <div className="seg-group" role="group" aria-label="Comparison period">
        <button type="button" id="mode-earlyLate" className="seg-btn" aria-pressed={mode === "earlyLate"} onClick={() => onModeChange("earlyLate")}>
          Early vs late
        </button>
        <button type="button" id="mode-recentPrior" className="seg-btn" aria-pressed={mode === "recentPrior"} onClick={() => onModeChange("recentPrior")}>
          Recent vs prior
        </button>
      </div>

      <ComparisonBlock comparison={comparison} windows={dynamics.adaptiveWindows} />
      <AdaptiveWindows analysis={analysis} />
      <ForecastingResearch research={research} onRequest={onRequestResearch} onCancel={onCancelResearch} importing={importing} />

      <NarrativeSection title="What changed?" section={analysis.narrative.sections.changes} guardrail={analysis.narrative.guardrail} />
      <Caveat>
        <p>{analysis.narrative.takeaways.changes.guardrail}</p>
      </Caveat>
    </>
  )
}
