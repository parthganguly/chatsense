import type { DescriptiveChatAnalysis, RelationshipRead } from "@chatsense/core"
import { Caveat, FolioCard, FolioRow, StatGrid, StatTile } from "@/components/analytics/folio"
import { NarrativeSection } from "@/components/analytics/NarrativeSection"
import { TakeawayCard } from "@/components/analytics/TakeawayCard"
import { CutoffElapsedFigure } from "@/components/charts/ReadFigures"
import { DailyActivityFigure, WeekdayAndHourlyFigures } from "@/components/charts/RhythmFigures"
import type { ReportClock } from "@/features/overview/readModel"
import { formatDate, formatDateTime, formatMinutes, formatNumber, formatOrdinal, formatPercent, formatTrend } from "@/utils/formatting"

export function RhythmScreen({
  analysis,
  relationshipRead: read,
  clock,
  selectedDay,
  onSelectDay,
}: {
  analysis: DescriptiveChatAnalysis
  relationshipRead: RelationshipRead
  clock: ReportClock
  selectedDay: string | null
  onSelectDay: (day: string, focusId: string) => void
}) {
  const pauses = analysis.relationshipDynamics.pauseSummary
  const silence = analysis.silenceSummary
  const activity = analysis.activity
  const lastTurn = analysis.relationshipDynamics.turns.at(-1)
  const endDate = formatDate(analysis.overview.endedAt)

  return (
    <>
      <TakeawayCard heading="Rhythm & pauses" takeaway={analysis.narrative.takeaways.rhythm} />

      {read.ongoingQuiet ? (
        <CutoffElapsedFigure analysis={analysis} read={read} clock={clock} />
      ) : (
        <FolioCard pad>
          <p className="strong">Export cutoff</p>
          <p className="folio-sub">
            {lastTurn?.openAtExportEnd
              ? `The final turn by ${lastTurn.sender} remained open when the export ended on ${endDate}. No following reply is recorded in this file (right-censored).`
              : `The last exported message was on ${endDate}. This export contains no observations after it.`}
          </p>
        </FolioCard>
      )}

      <h2 id="recorded-pauses" className="section-h2" tabIndex={-1}>Pauses inside the export</h2>
      <StatGrid>
        <StatTile label="Longest completed pause" value={formatMinutes(silence.longestSilenceMinutes)} note={`${formatNumber(pauses.longPauseCount)} pauses ≥ 24h`} />
        <StatTile
          label="Median (all observed gaps)"
          value={formatMinutes(pauses.medianInterMessageGapMinutes)}
          note={`All inter-message gaps · ${formatNumber(analysis.threadCount)} threads`}
        />
        <StatTile
          label="Latest completed gap"
          value={formatMinutes(pauses.latestGapMinutes)}
          note={pauses.latestGapPercentile !== null ? `${formatOrdinal(pauses.latestGapPercentile)} percentile` : "Percentile unavailable"}
        />
        <StatTile
          label="Recent 7d activity"
          value={activity.recentVsPriorPct !== null ? `${activity.recentVsPriorPct > 0 ? "+" : ""}${formatPercent(activity.recentVsPriorPct)}` : "—"}
          note={formatTrend(activity.recentTrend)}
        />
      </StatGrid>

      <FolioCard pad>
        <div className="strong">Extended completed silences</div>
        <div className="folio-sub tnum">
          {formatNumber(silence.unusualSilenceCount)} completed gaps exceeded this chat&apos;s {formatMinutes(silence.unusualSilenceThresholdMinutes)} threshold.
          {pauses.reconnectingParticipants.length ? (
            <>
              <br />
              Restarts after 24h+ pauses:{" "}
              {pauses.reconnectingParticipants.map((person, index) => (
                <span key={person.sender}>
                  {index > 0 ? " · " : ""}
                  <bdi>{person.sender}</bdi>: {formatNumber(person.count)} ({formatPercent(person.share)})
                </span>
              ))}
              .
            </>
          ) : null}
        </div>
      </FolioCard>

      <h2 className="section-h2">Ordered completed pauses</h2>
      <p className="section-lead">Longest completed pauses inside the export, with the first observed sender who followed each pause.</p>
      <FolioCard>
        {pauses.longestPauses.length ? (
          pauses.longestPauses.map((pause) => (
            <FolioRow
              key={`${pause.startedAt}-${pause.endedAt}`}
              main={<span className="row-title tnum">{formatMinutes(pause.durationMinutes)}</span>}
              sub={`${formatDateTime(pause.startedAt)} → ${formatDateTime(pause.endedAt)}`}
              value={
                <>
                  <div className="small muted weak">First observed sender</div>
                  <div>
                    <bdi>{pause.reconnectingSender ?? "Not recorded"}</bdi>
                  </div>
                </>
              }
            />
          ))
        ) : (
          <FolioRow main={<span className="folio-sub">No completed inter-message pauses recorded in this export.</span>} />
        )}
      </FolioCard>

      <h2 className="section-h2">Daily counts &amp; export stop</h2>
      <DailyActivityFigure analysis={analysis} selectedDay={selectedDay} onSelectDay={onSelectDay} />

      <h2 className="section-h2">Time of week &amp; hour of day</h2>
      <WeekdayAndHourlyFigures activity={activity} />

      <NarrativeSection title="Pause story" section={analysis.narrative.sections.rhythm} guardrail={analysis.narrative.guardrail} />
      <Caveat>
        <p>{analysis.narrative.takeaways.rhythm.guardrail}</p>
      </Caveat>
    </>
  )
}
