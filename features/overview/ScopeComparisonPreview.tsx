import type { DescriptiveChatAnalysis, MetricChange, RelationshipRead } from "@chatsense/core"
import { EARLY_LATE_MIN_ELIGIBLE_WINDOWS } from "@chatsense/core/contract"
import { ParticipantMark, type ToneMap } from "@/components/analytics/participants"
import { REPORT_HEADING_ID, type EvidenceJump } from "@/components/navigation/navigationTypes"
import { formatChangeDirection, formatMetricValue, formatNumber } from "@/utils/formatting"
import { buildScopeComparisonPreview } from "./readModel"

function ScopeCell({
  label,
  available,
  needsWindows,
  change,
}: {
  label: string
  available: boolean
  needsWindows: number
  change: MetricChange | null
}) {
  if (!available) {
    return (
      <span className="scope-cell">
        <span className="scope-cell-label">{label} </span>
        <strong className="scope-val scope-val-muted">Unavailable</strong>
        <span className="scope-meta">Needs {formatNumber(needsWindows)} windows</span>
      </span>
    )
  }
  if (!change || change.earlierValue === null || change.laterValue === null) {
    return (
      <span className="scope-cell">
        <span className="scope-cell-label">{label} </span>
        <strong className="scope-val scope-val-muted">Unavailable</strong>
        {change ? (
          <span className="scope-meta">
            n={formatNumber(change.earlierSampleSize)}, {formatNumber(change.laterSampleSize)}
          </span>
        ) : null}
      </span>
    )
  }
  if (change.evidenceState !== "sufficient") {
    return (
      <span className="scope-cell">
        <span className="scope-cell-label">{label} </span>
        <strong className="scope-val scope-val-muted">Too few events</strong>
        <span className="scope-meta">
          n={formatNumber(change.earlierSampleSize)}, {formatNumber(change.laterSampleSize)}
        </span>
      </span>
    )
  }
  return (
    <span className="scope-cell">
      <span className="scope-cell-label">{label} </span>
      <strong className="scope-val">
        {formatMetricValue(change.metric, change.earlierValue)} → {formatMetricValue(change.metric, change.laterValue)}
      </strong>
      <span className="scope-meta">
        {change.notable ? `${formatChangeDirection(change.direction)} · ` : ""}
        n={formatNumber(change.earlierSampleSize)}, {formatNumber(change.laterSampleSize)}
      </span>
    </span>
  )
}

/**
 * Symmetric two-scope evidence shown ahead of the automatic pattern-change
 * verdict so opposing date splits and the other participant's movement are
 * visible on the first screen.
 */
export function ScopeComparisonPreview({
  analysis,
  read,
  tones,
  onJump,
}: {
  analysis: DescriptiveChatAnalysis
  read: RelationshipRead
  tones: ToneMap
  onJump: (jump: EvidenceJump) => void
}) {
  const preview = buildScopeComparisonPreview(analysis, read)
  if (!preview) return null

  const footnote =
    preview.earlyAvailable && preview.recentAvailable
      ? `Late combines the two most recent eligible windows, which are compared on the right. Counts (n) are ${preview.unitPlural}. Open a row for dates.`
      : preview.recentAvailable
        ? `Only the last two eligible windows qualify; early vs late needs ${formatNumber(EARLY_LATE_MIN_ELIGIBLE_WINDOWS)}. Counts (n) are ${preview.unitPlural}. Open a row for dates.`
        : `Late combines the two most recent eligible windows; prior vs recent is unavailable. Counts (n) are ${preview.unitPlural}. Open a row for dates.`

  return (
    <section className="scope-preview tnum" aria-label={`${preview.metricLabel} across comparison scopes`}>
      <div className="scope-preview-top">
        <h2 className="scope-preview-title">{preview.metricLabel}</h2>
        <span className="scope-preview-tag">
          {preview.earlyAvailable && preview.recentAvailable ? "Two date splits" : "One split available"}
        </span>
      </div>

      <div className="scope-preview-head" aria-hidden="true">
        <span />
        <span>Early → late</span>
        <span>Prior → recent</span>
        <span />
      </div>

      <div className="scope-preview-list">
        {preview.rows.map((row, index) => {
          const triggerId = `explore-pair-${index}`
          const rowMode =
            row.early?.notable && preview.earlyAvailable
              ? "earlyLate"
              : row.recent?.notable && preview.recentAvailable
                ? "recentPrior"
                : preview.defaultMode
          return (
            <button
              key={row.sender ?? "conversation"}
              type="button"
              id={triggerId}
              className="scope-preview-row"
              onClick={() =>
                onJump({
                  dest: "changes",
                  targetId: REPORT_HEADING_ID,
                  triggerId,
                  mode: rowMode,
                  measureIndex: row.measureIndex,
                })
              }
            >
              <span className="scope-row-name">
                {row.sender ? (
                  <>
                    <ParticipantMark tone={tones.get(row.sender) ?? null} className="inline" />
                    <bdi>{row.sender}</bdi>
                  </>
                ) : (
                  "This chat"
                )}
              </span>
              <ScopeCell
                label="Early to late"
                available={preview.earlyAvailable}
                needsWindows={EARLY_LATE_MIN_ELIGIBLE_WINDOWS}
                change={row.early}
              />
              <ScopeCell
                label="Prior to recent"
                available={preview.recentAvailable}
                needsWindows={2}
                change={row.recent}
              />
              <span className="scope-row-arrow" aria-hidden="true">→</span>
            </button>
          )
        })}
      </div>

      <p className="scope-preview-note">{footnote}</p>
    </section>
  )
}
