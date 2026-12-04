import { useCallback, useLayoutEffect, useRef } from "react"
import type { ForecastingPromotionDecision, ForecastingResearchReport } from "@chatsense/core"
import type { ResearchState } from "@/features/import/evaluateResearchInWorker"
import { Badge, FolioCard, StatGrid, StatTile } from "@/components/analytics/folio"
import { FORECASTING_ID } from "@/components/navigation/navigationTypes"
import { baselineLabel, formatForecastStatus, formatNumber, formatPromotionState } from "@/utils/formatting"

function Reasons({ reasons }: { reasons: string[] }) {
  return reasons.length ? (
    <ul className="col-list">
      {reasons.map((reason) => (
        <li key={reason}>{reason}</li>
      ))}
    </ul>
  ) : null
}

function TaskRow({ title, meta, promotion }: { title: string; meta: string; promotion: ForecastingPromotionDecision }) {
  return (
    <div className="folio-row folio-row-block">
      <div className="task-head">
        <strong>{title}</strong>
        <Badge kind={promotion.promoted ? "ok" : promotion.state === "not_applicable" ? "neutral" : "insuff"}>{formatPromotionState(promotion)}</Badge>
      </div>
      <div className="folio-sub tnum">{meta}</div>
      <Reasons reasons={promotion.reasons} />
    </div>
  )
}

/**
 * The research gate, restated plainly: ChatSense has no validated live
 * prediction. Every status, reason and count comes from the core's report; the
 * safety wording renders verbatim.
 */
export function ForecastingResearch({ research, onRequest, onCancel, importing }: {
  research: ResearchState
  onRequest: () => void
  onCancel: () => void
  importing: boolean
}) {
  const report = research.status === "ready" ? research.result : null
  const heading = useRef<HTMLHeadingElement>(null)
  const action = useRef<HTMLButtonElement | null>(null)
  const removedFocusedAction = useRef(false)
  const rememberAction = useCallback((node: HTMLButtonElement | null) => {
    // React detaches the ref before removing the button. Only restore the
    // reader's position if this particular action still held keyboard focus.
    if (!node) removedFocusedAction.current = action.current === document.activeElement
    action.current = node
  }, [])
  useLayoutEffect(() => {
    if (report && removedFocusedAction.current && document.activeElement === document.body) {
      heading.current?.focus({ preventScroll: true })
    }
    removedFocusedAction.current = false
  }, [report])

  const statusText = {
    idle: "There is no completed backtest for this export.",
    running: "Running the local backtest…",
    unavailable: "The local backtest could not finish. Research results are unavailable.",
    ready: "Local backtest complete.",
  }[research.status]
  return (
    <section aria-labelledby={FORECASTING_ID} className="forecast-section">
      <div className="forecast-head">
        <h2 ref={heading} id={FORECASTING_ID} className="section-h2" tabIndex={-1}>
          Forecasting research gate
        </h2>
        {report && (report.summary.productPromotion ? <Badge kind="ok">Promoted</Badge> : <Badge kind="warn">Not promoted · {formatForecastStatus(report.status)}</Badge>)}
      </div>
      <p role="status" className={report ? "sr-only" : "folio-sub"}>{statusText}</p>
      {report ? <ResearchDetails report={report} /> : (
        <>
          <p className="section-lead">ChatSense has no validated live prediction. You can run a local backtest of this export’s history.</p>
          {research.status === "running" ? (
            <button ref={rememberAction} type="button" className="btn-pill" onClick={onCancel}>Cancel backtest</button>
          ) : (
            <button ref={rememberAction} type="button" className="btn-pill" disabled={importing} onClick={onRequest}>
              {research.status === "unavailable" ? "Retry local backtest" : "Run local backtest"}
            </button>
          )}
        </>
      )}
    </section>
  )
}

function ResearchDetails({ report }: { report: ForecastingResearchReport }) {
  const { summary, validationEvidence: evidence, tasks, safety, opportunities } = report
  const reply = opportunities.reply
  const censoring = [
    reply.finalOpenTurns > 0 ? `Final open turn at export cutoff: ${formatNumber(reply.finalOpenTurns)} (right-censored)` : null,
    reply.groupApproximation ? "Group chat approximation: sender switches do not prove direct addressees" : null,
  ].filter((line): line is string => line !== null)

  const horizons: Array<[string, string]> = [
    ["60", "Reply within 1 hour"],
    ["360", "Reply within 6 hours"],
    ["1440", "Reply within 24 hours"],
  ]

  return (
    <>
      <p className="section-lead">
        ChatSense has no validated live prediction. Backtesting mechanics are audited locally against conservative gates; more messages in one export cannot by
        themselves clear real-world validation.
      </p>

      <StatGrid>
        <StatTile label="Reply opportunities" value={formatNumber(summary.replyOpportunityCount)} note="Observed turns" />
        <StatTile label="Observed replies" value={formatNumber(summary.observedReplyCount)} note="Completed responses" />
        <StatTile label="Completed windows" value={formatNumber(summary.completedActivityWindowCount)} note="Activity targets" />
      </StatGrid>

      <FolioCard pad>
        <strong>Overall promotion disposition</strong>
        <Reasons reasons={summary.reasons} />
        <p className="folio-sub tnum">
          Validation boundary: {evidence.provenance} · {formatNumber(evidence.conversationCount)} {evidence.conversationCount === 1 ? "conversation" : "conversations"} ·{" "}
          {formatNumber(evidence.independentConversationCount)} independent conversations · Real-world validation eligible:{" "}
          {evidence.realWorldValidationEligible ? "Yes" : "No"}.
        </p>
        {censoring.length ? <p className="folio-sub tnum">{censoring.join(" · ")}.</p> : null}
      </FolioCard>

      <FolioCard>
        {horizons.map(([key, title]) => {
          const task = tasks.replyWithinHorizon[key]
          return task ? (
            <TaskRow
              key={key}
              title={title}
              meta={`Eligible: ${formatNumber(task.eligibleCount)} · Right-censored: ${formatNumber(task.censoredCount)} · Best baseline: ${baselineLabel(task.bestBaselineKey)}`}
              promotion={task.promotion}
            />
          ) : null
        })}
        <TaskRow
          title="Conditional reply delay bucket"
          meta={`Observed responses: ${formatNumber(tasks.conditionalReplyDelayBucket.observedResponseCount)} · Evaluated: ${formatNumber(tasks.conditionalReplyDelayBucket.evaluatedCount)} · Best baseline: ${baselineLabel(tasks.conditionalReplyDelayBucket.bestBaselineKey)}`}
          promotion={tasks.conditionalReplyDelayBucket.promotion}
        />
        <TaskRow
          title="Next-window activity"
          meta={`Completed windows: ${formatNumber(tasks.nextWindowActivity.completedWindowCount)} · Evaluated: ${formatNumber(tasks.nextWindowActivity.evaluatedCount)} · Best baseline: ${baselineLabel(tasks.nextWindowActivity.bestBaselineKey)}`}
          promotion={tasks.nextWindowActivity.promotion}
        />
        <TaskRow title="Initiation & reconnection" meta="Audited but not implemented for promotion" promotion={tasks.initiationReconnection} />
      </FolioCard>

      <div className="caveat-block">
        <p>{safety.notValidated}</p>
        <p>{safety.noMotive}</p>
        <p className="caveat-muted">{safety.syntheticLimit}</p>
      </div>
    </>
  )
}
