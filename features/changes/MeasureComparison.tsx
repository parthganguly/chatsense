import type { AdaptiveWindow, DynamicsComparison, MetricChange, RelationshipDynamics } from "@chatsense/core"
import { NARRATIVE_TAKEAWAY_SAFETY_LINE } from "@chatsense/core"
import { primaryShift } from "@/features/overview/readModel"
import { formatChangeDirection, formatMetricValue } from "@/utils/formatting"
import { includedDates, matchesMeasure, measureChoices, notableRuleNote, sampleNote, sampleText } from "./comparisonPresentation"

function PeriodPair({
  comparison,
  selected,
  windows,
}: {
  comparison: DynamicsComparison
  selected: MetricChange
  windows: AdaptiveWindow[]
}) {
  const row = comparison.changes.find((item) => matchesMeasure(item, selected))
  if (!comparison.available || !row) {
    return (
      <div className="period-pair">
        <div className="period-pair-title">
          <strong>{comparison.label}</strong>
          <span>Unavailable</span>
        </div>
        <div className="period-rule-note">{comparison.unavailableReason ?? "This measure isn’t available for these periods."}</div>
      </div>
    )
  }
  const supported = row.evidenceState === "sufficient"
  const missing = row.earlierValue === null || row.laterValue === null
  const outcome = !supported
    ? missing ? "Unavailable" : "Too few events"
    : row.notable ? formatChangeDirection(row.direction) : "No notable shift"
  return (
    <div className="period-pair">
      <div className="period-pair-title">
        <strong>{comparison.label}</strong>
        <span>{outcome}</span>
      </div>
      {(["earlier", "later"] as const).map((side) => {
        const period = comparison[`${side}Period`]
        const value = row[`${side}Value`]
        return (
          <div key={side} className="period-measure">
            <div>
              <span className="period-dates">{includedDates(period, windows)}</span>
              <div className="period-base">{sampleText(row.metric, row[`${side}SampleSize`], period)}</div>
            </div>
            <strong>{supported || value === null ? formatMetricValue(row.metric, value) : "Withheld"}</strong>
          </div>
        )
      })}
      {!supported ? <div className="period-rule-note">Not compared. {sampleNote(row)}</div> : null}
      {supported && !row.notable ? <div className="period-rule-note">{notableRuleNote(row.metric)}</div> : null}
    </div>
  )
}

/**
 * Both questions stay in view. Use the existing comparison rows, including
 * non-notable and withheld ones. The ranked lead alone loses the second scope.
 * The menu index lives only in the open report, never in a URL or history.
 */
export function MeasureComparison({
  dynamics,
  selectedIndex,
  onSelect,
}: {
  dynamics: RelationshipDynamics
  selectedIndex: number | null
  onSelect: (index: number) => void
}) {
  const { earlyLate, recentPrior, adaptiveWindows } = dynamics
  const choices = measureChoices(dynamics)
  const lead = primaryShift(dynamics)?.rows[0]
  const initial = lead ? choices.findIndex((item) => matchesMeasure(item, lead)) : 0
  const index = selectedIndex !== null && selectedIndex >= 0 && selectedIndex < choices.length ? selectedIndex : Math.max(0, initial)
  const selected = choices[index]
  if (!selected) return null

  const scopeNote =
    earlyLate.available && recentPrior.available
      ? "Only eligible windows count. The last two windows appear in both comparisons; matching directions are not independent confirmation."
      : "Only eligible windows count. Different date ranges can show different directions."

  return (
    <section className="measure-comparison" aria-label="Compare one measure">
      <div className="measure-picker">
        <label htmlFor="compare-measure">Choose a measure</label>
        <select
          id="compare-measure"
          autoComplete="off"
          value={index}
          onChange={(event) => onSelect(Number(event.currentTarget.value))}
        >
          {choices.map((item, i) => (
            <option key={i} value={i}>{item.sender ? `${item.sender} · ${item.label}` : item.label}</option>
          ))}
        </select>
      </div>
      <div aria-live="polite" aria-atomic="true" className="measure-results tnum">
        <p className="measure-definition">
          {selected.sender && <strong><bdi>{selected.sender}</bdi> · </strong>}
          {selected.explanation}
          {selected.metric === "median_reply_minutes" && dynamics.participantSummaries.length > 2
            ? " In a group, the intended recipient is unknown." : null}
        </p>
        <PeriodPair comparison={earlyLate} selected={selected} windows={adaptiveWindows} />
        <PeriodPair comparison={recentPrior} selected={selected} windows={adaptiveWindows} />
      </div>
      <p className="measure-scope-note">{scopeNote}</p>
      <p className="takeaway-safety">{NARRATIVE_TAKEAWAY_SAFETY_LINE}</p>
    </section>
  )
}
