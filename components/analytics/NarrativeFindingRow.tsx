import type { NarrativeCategory, NarrativeFinding } from "@chatsense/core"

const categoryLabel: Record<NarrativeCategory, string> = {
  balance: "Balance",
  maintenance: "Contact maintenance",
  reconnection: "Restarts",
  reply_timing: "Reply timing",
  activity_change: "Activity change",
  rhythm: "Rhythm",
  forecasting_gate: "Forecasting gate",
  data_quality: "Evidence limit",
  change: "Measured change",
  comparison_context: "Comparison",
  participation: "Participation",
  pause_reconnection: "Pauses",
  activity: "Activity",
}

export function NarrativeFindingRow({ finding }: { finding: NarrativeFinding }) {
  return (
    <article className="finding">
      <p className="finding-kind">{categoryLabel[finding.category]}</p>
      <h3 className="finding-title">{finding.title}</h3>
      <p>{finding.summary}</p>
      <dl className="finding-evidence">
        {finding.evidence.map((item) => (
          <div key={`${finding.id}-${item.label}`}>
            <dt>{item.label}</dt>
            <dd className="tnum">{item.value}</dd>
            {item.detail ? <dd className="finding-detail">{item.detail}</dd> : null}
          </div>
        ))}
      </dl>
    </article>
  )
}
