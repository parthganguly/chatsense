import type { ReactNode } from "react"
import type { RelationshipRead } from "@chatsense/core"
import { Caveat } from "@/components/analytics/folio"
import { ParticipantMark, type ParticipantTone } from "@/components/analytics/participants"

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
  figure,
  evidence,
  withheld,
  onOpenEvidence,
}: {
  read: RelationshipRead
  stateTag: string
  figure: ReactNode
  evidence: ReadEvidenceItem[]
  withheld: ReactNode
  onOpenEvidence: (section: RelationshipRead["detailsSection"]) => void
}) {
  return (
    <section aria-label="Relationship read">
      <div className="read-meta-row">
        <span>{stateTag}</span>
      </div>
      <h1 className="read-h1">
        {read.headline}
      </h1>
      <p className="read-summary">{read.summary}</p>

      <Caveat>
        <p>{read.limitation}</p>
        {read.stalenessNote ? <p className="caveat-muted">{read.stalenessNote}</p> : null}
      </Caveat>

      <div className="read-cta">
        <button type="button" id="btn-read-details" className="btn-paper" onClick={() => onOpenEvidence(read.detailsSection)}>
          <span>{detailsLabel[read.detailsSection]}</span>
        </button>
      </div>

      {figure}

      <div className="folio-card">
        <div className="folio-row folio-row-head">
          <strong className="muted small">Observed evidence behind this read</strong>
          <span className={`conf-pill${read.confidence === "limited" ? " limited" : ""}`}>{read.confidenceLabel}</span>
        </div>
        {evidence.length > 0 ? (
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
        ) : null}
      </div>

      {read.historicalNote ? (
        <Caveat>
          <p>
            <strong>Historical context:</strong> {read.historicalNote}
          </p>
        </Caveat>
      ) : null}

      {withheld}
    </section>
  )
}
