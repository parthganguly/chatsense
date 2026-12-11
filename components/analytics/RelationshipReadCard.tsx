import type { ReactNode } from "react"
import type { RelationshipRead } from "@chatsense/core"
import { Caveat } from "@/components/analytics/folio"
import { ParticipantMark, type ParticipantTone } from "@/components/analytics/participants"
import { REPORT_HEADING_ID } from "@/components/navigation/navigationTypes"

const detailsLabel: Record<RelationshipRead["detailsSection"], string> = {
  overview: "Inspect observed counts below ↓",
  changes: "Inspect period comparisons in Changes →",
  people: "Inspect contact balance in People →",
  rhythm: "Inspect pauses & quiet in Rhythm →",
}

export type ReadEvidenceItem = { text: string; tone: ParticipantTone | null }

/**
 * The Read: one answer-shaped statement, its state-matched figure, the counted
 * evidence and the limitation. Headline and summary come from the core
 * RelationshipRead for every state.
 */
export function RelationshipReadCard({
  read,
  stateTag,
  clockNote,
  figure,
  evidence,
  questions,
  onOpenEvidence,
}: {
  read: RelationshipRead
  stateTag: string
  clockNote?: ReactNode
  figure: ReactNode
  evidence: ReadEvidenceItem[]
  questions: ReactNode
  onOpenEvidence: (section: RelationshipRead["detailsSection"]) => void
}) {
  return (
    <section aria-label="Relationship read">
      <div className="read-meta-row">
        <span>{stateTag}</span>
        <span className={`conf-pill${read.confidence === "limited" ? " limited" : ""}`}>{read.confidenceLabel}</span>
      </div>
      {clockNote}
      <h1 id={REPORT_HEADING_ID} className="read-h1" tabIndex={-1}>
        {read.headline}
      </h1>
      <p className="read-summary">{read.summary}</p>

      {figure}

      {evidence.length > 0 ? (
        <div className="folio-card">
          <div className="folio-row folio-row-head">
            <strong className="muted small">Observed evidence behind this read</strong>
          </div>
          <ul className="evidence-list">
            {evidence.map((item) => (
              <li key={item.text} className="evidence-item">
                <ParticipantMark tone={item.tone} />
                <span>
                  <bdi>{item.text}</bdi>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {read.historicalNote ? (
        <Caveat>
          <p>
            <strong>Historical context:</strong> {read.historicalNote}
          </p>
        </Caveat>
      ) : null}

      {questions}

      <Caveat>
        <p>{read.limitation}</p>
        {read.stalenessNote ? <p className="caveat-muted">{read.stalenessNote}</p> : null}
      </Caveat>

      <div className="read-cta">
        <button type="button" id="btn-read-details" className="btn-paper" onClick={() => onOpenEvidence(read.detailsSection)}>
          <span>{detailsLabel[read.detailsSection]}</span>
        </button>
      </div>
    </section>
  )
}
