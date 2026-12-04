import type { NarrativeSection as NarrativeSectionData } from "@chatsense/core"
import { Disclosure } from "@/components/analytics/folio"
import { NarrativeFindingRow } from "@/components/analytics/NarrativeFindingRow"

/**
 * The plain-English findings behind a destination, kept as a closed disclosure
 * at its end so the reading column leads with the Read and the evidence.
 */
export function NarrativeSection({
  title,
  section,
  guardrail,
}: {
  title: string
  section: NarrativeSectionData
  guardrail: string
}) {
  return (
    <Disclosure summary={title}>
      <p>{section.summary}</p>
      <div className="finding-list">
        {section.findings.map((finding) => (
          <NarrativeFindingRow key={finding.id} finding={finding} />
        ))}
      </div>
      <p className="folio-sub">{guardrail}</p>
    </Disclosure>
  )
}
