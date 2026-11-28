import {
  NARRATIVE_TAKEAWAY_SAFETY_LINE,
  takeawayConfidenceLabel,
  type HumanTakeaway,
} from "@chatsense/core"
import { REPORT_HEADING_ID } from "@/components/navigation/navigationTypes"

/**
 * One plain-language takeaway per destination, rendered from the core's
 * HumanTakeaway verbatim. With `heading` it opens a destination (Changes,
 * People, Rhythm); without it, it sits inside the Overview totals under the
 * Read. Its evidence bullets fold away; the short safety line always shows.
 */
export function TakeawayCard({ takeaway, heading }: { takeaway: HumanTakeaway; heading?: string }) {
  return (
    <section aria-label={takeaway.title} className="takeaway">
      <div className="read-meta-row">
        <span>{takeaway.title}</span>
        <span className={`conf-pill${takeaway.confidence === "limited" ? " limited" : ""}`}>{takeawayConfidenceLabel(takeaway.confidence)}</span>
      </div>
      {heading ? (
        <h1 id={REPORT_HEADING_ID} className="read-h1" tabIndex={-1}>
          {heading}
        </h1>
      ) : null}
      <p className={heading ? "read-summary" : "section-lead strong-lead"}>{takeaway.oneLineRead}</p>
      <p className="section-lead">{takeaway.whatThisMeans}</p>
      <details className="fold fold-flush">
        <summary>What supports this</summary>
        <div className="fold-body">
          <ul className="col-list">
            {takeaway.whyItLooksThatWay.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </div>
      </details>
      <p className="takeaway-safety">{NARRATIVE_TAKEAWAY_SAFETY_LINE}</p>
    </section>
  )
}
