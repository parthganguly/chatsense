import type { DescriptiveChatAnalysis } from "@chatsense/core"
import { Caveat, FigureBox, FolioRow } from "@/components/analytics/folio"
import { NarrativeSection } from "@/components/analytics/NarrativeSection"
import { buildToneMap, ParticipantMark, toneAt, toneFor, type ToneMap } from "@/components/analytics/participants"
import { TakeawayCard } from "@/components/analytics/TakeawayCard"
import { ShareBar } from "@/components/charts/ReadFigures"
import { formatDecimal, formatFollowUpFrequency, formatMinutes, formatNumber, formatPercent } from "@/utils/formatting"

/** Counted sender switches (previous sender to next sender): approximate in groups. */
function ReplyEdges({ analysis, tones }: { analysis: DescriptiveChatAnalysis; tones: ToneMap }) {
  // Core edges point from responder to previous sender. Display chronology.
  const edges = [...analysis.replyEdges].sort((left, right) => right.count - left.count)
  if (!edges.length) return null
  const isGroup = analysis.participants.length > 2
  const total = edges.reduce((sum, edge) => sum + edge.count, 0)
  return (
    <>
      <h3 className="section-h3">{isGroup ? "Approximate group sender-switch paths" : "Observed sender-switch pairs"}</h3>
      <p className="section-lead">
        {isGroup
          ? "In group chats, WhatsApp exports do not link quote-replies reliably. Each row counts consecutive sender switches (previous sender → next sender) and is an approximation, not proof of who addressed whom."
          : "Counts consecutive sender switches observed in this export (previous sender → next sender)."}
      </p>
      <div className="folio-card">
        {edges.map(({ from: next, to: previous, count }, index) => (
          <FolioRow
            key={JSON.stringify([previous, next])}
            main={
              <>
                <ParticipantMark tone={toneFor(tones, previous, 0)} className="inline" />
                <strong>
                  <bdi>{previous}</bdi>
                </strong>
                <span className="muted"> → </span>
                <ParticipantMark tone={toneFor(tones, next, index + 1)} className="inline" />
                <strong>
                  <bdi>{next}</bdi>
                </strong>
              </>
            }
            value={
              <>
                {formatNumber(count)} of {formatNumber(total)} <span className="muted weak">({total > 0 ? Math.round((count / total) * 100) : 0}%)</span>
              </>
            }
          />
        ))}
      </div>
    </>
  )
}

export function PeopleScreen({ analysis }: { analysis: DescriptiveChatAnalysis }) {
  const { participants } = analysis
  const summaries = new Map(analysis.relationshipDynamics.participantSummaries.map((summary) => [summary.sender, summary]))
  const tones = buildToneMap(participants.map((participant) => participant.sender))
  const isGroup = participants.length > 2
  const totalMessages = participants.reduce((sum, participant) => sum + participant.messageCount, 0)
  const totalTurns = analysis.relationshipDynamics.participantSummaries.reduce((sum, summary) => sum + summary.turnCount, 0)

  return (
    <>
      <TakeawayCard heading="People & contact balance" takeaway={analysis.narrative.takeaways.people} />

      {isGroup ? (
        <Caveat warn>
          <p>
            <strong>Group chat caveat ({formatNumber(participants.length)} participants):</strong> Reply timing and sender-switch paths are approximate because
            group exports do not reliably record who each message addressed.
          </p>
        </Caveat>
      ) : null}

      <FigureBox
        id="people-shares"
        tabIndex={-1}
        title="Who contributes"
        range={`${formatNumber(participants.length)} ${participants.length === 1 ? "person" : "people"}`}
        after={null}
      >
        <ShareBar
          title="Turn share"
          unit="turns"
          total={totalTurns || totalMessages}
          tones={tones}
          items={participants.map((participant) => {
            const summary = summaries.get(participant.sender)
            return { sender: participant.sender, value: summary?.turnCount ?? participant.messageCount, share: summary?.turnShare ?? participant.messageShare }
          })}
        />
        <ShareBar
          title="Message share"
          unit="messages"
          total={totalMessages}
          tones={tones}
          items={participants.map((participant) => ({ sender: participant.sender, value: participant.messageCount, share: participant.messageShare }))}
        />
      </FigureBox>

      {participants.map((participant, index) => {
        const summary = summaries.get(participant.sender)
        const tone = tones.get(participant.sender) ?? toneAt(index)
        return (
          <article key={participant.sender} className="folio-card" aria-label={participant.sender}>
            <FolioRow
              heading
              main={
                <span className="person-name">
                  <ParticipantMark tone={tone} className="flat" />
                  <strong>
                    <bdi>{participant.sender}</bdi>
                  </strong>
                </span>
              }
              value={`${formatNumber(participant.messageCount)} msgs (${formatPercent(participant.messageShare)})`}
            />
            <FolioRow
              main="Word count & turns"
              value={`${formatNumber(participant.wordCount)} words · ${formatNumber(summary?.turnCount ?? participant.messageCount)} turns (${formatPercent(summary?.turnShare ?? participant.messageShare)})`}
            />
            <FolioRow
              main="Average turn shape"
              value={`${summary?.messagesPerTurn != null ? `${formatDecimal(summary.messagesPerTurn)} msgs/turn` : "—"} · ${summary?.wordsPerTurn != null ? `${formatDecimal(summary.wordsPerTurn)} words/turn` : "—"}`}
            />
            <FolioRow
              main="Conversation thread starts"
              value={`${formatNumber(summary?.threadStarts ?? participant.initiationCount)} of ${formatNumber(analysis.threadCount)} (${formatPercent(summary?.threadStartShare)})`}
            />
            <FolioRow
              main="Median observed reply"
              value={
                <>
                  {formatMinutes(summary?.medianReplyMinutes ?? participant.medianReplyMinutes)}
                  <span className="muted weak"> (n={formatNumber(summary?.replySampleCount ?? participant.replyCount)})</span>
                </>
              }
            />
            <FolioRow
              main="Follow-ups before a reply"
              value={
                <>
                  {formatFollowUpFrequency(summary)}
                  {summary?.medianFollowUpDelayMinutes != null ? (
                    <div className="folio-sub">Median delay {formatMinutes(summary.medianFollowUpDelayMinutes)}</div>
                  ) : null}
                </>
              }
            />
            <FolioRow
              main="Observed restarts after 24h+ pauses"
              value={analysis.relationshipDynamics.pauseSummary.longPauseCount
                ? `${formatNumber(summary?.reconnectionCount)} of ${formatNumber(analysis.relationshipDynamics.pauseSummary.longPauseCount)} (${formatPercent(summary?.reconnectionShare)})`
                : "No 24h+ pauses"}
            />
          </article>
        )
      })}

      <ReplyEdges analysis={analysis} tones={tones} />

      <NarrativeSection title="Contact maintenance" section={analysis.narrative.sections.people} guardrail={analysis.narrative.guardrail} />
      <Caveat>
        <p>{analysis.narrative.takeaways.people.guardrail}</p>
      </Caveat>
    </>
  )
}
