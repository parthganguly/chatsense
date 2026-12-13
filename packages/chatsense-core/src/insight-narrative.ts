import {
  NARRATIVE_BALANCED_MAX_TOP_SHARE_PCT,
  NARRATIVE_HIGH_FOLLOW_UP_RATE_PCT,
  NARRATIVE_MAINTENANCE_MIN_FOLLOW_UP_RELEVANT_TURNS,
  NARRATIVE_MAINTENANCE_MIN_RECONNECTIONS,
  NARRATIVE_MAINTENANCE_MIN_THREAD_STARTS,
  NARRATIVE_MAINTENANCE_UNEVEN_SHARE_MIN_PCT,
  NARRATIVE_MAX_NOTABLE_CHANGE_FINDINGS,
  NARRATIVE_MAX_PRIMARY_FINDINGS,
  NARRATIVE_REQUIRED_GUARDRAIL,
  NARRATIVE_TAKEAWAY_STRONG_EVIDENCE_MULTIPLIER,
  NOTABLE_FOLLOW_UP_RATE_ABS_PCT,
  NOTABLE_MESSAGES_PER_ACTIVE_DAY_RELATIVE_PCT,
  NOTABLE_RECONNECTION_SHARE_ABS_PCT,
  NOTABLE_REPLY_LATENCY_RELATIVE_MULTIPLIER,
  NOTABLE_THREAD_START_SHARE_ABS_PCT,
  NOTABLE_TURN_SHARE_ABS_PCT,
} from "./contract"
import type {
  ActivitySummary,
  ConversationOverview,
  ParticipantInsight,
  ReplyDynamics,
} from "./chat-analyzer"
import type { ForecastingResearchReport } from "./forecasting"
import type { HumanTakeaway, TakeawayConfidence } from "./human-takeaway"
import type {
  DynamicsComparison,
  MetricChange,
  ParticipantDynamicsSummary,
  PauseReconnectionSummary,
  RelationshipDynamics,
} from "./relationship-dynamics"

export type NarrativeCategory =
  | "balance"
  | "maintenance"
  | "reconnection"
  | "reply_timing"
  | "activity_change"
  | "rhythm"
  | "forecasting_gate"
  | "data_quality"
  // Stage 6 first-pass aliases remain valid for downstream consumers.
  | "change"
  | "comparison_context"
  | "participation"
  | "pause_reconnection"
  | "activity"

export type NarrativeEvidenceLevel = "threshold_crossed" | "descriptive" | "limited"
export type NarrativeSectionKey = "overview" | "changes" | "people" | "rhythm"

export interface NarrativeEvidence {
  label: string
  value: string
  detail: string | null
}

export interface NarrativeFinding {
  id: string
  category: NarrativeCategory
  evidenceLevel: NarrativeEvidenceLevel
  title: string
  summary: string
  evidence: NarrativeEvidence[]
}

export interface NarrativeSection {
  id: NarrativeSectionKey
  headline: string
  summary: string
  findings: NarrativeFinding[]
}

export interface InsightNarrative {
  // Backward-compatible Overview aliases.
  headline: string
  summary: string
  findings: NarrativeFinding[]
  sections: Record<NarrativeSectionKey, NarrativeSection>
  // Stage 6.2: one plain-language takeaway per tab, rendered above the
  // evidence narrative. Derived from the same computed values as the findings.
  takeaways: Record<NarrativeSectionKey, HumanTakeaway>
  guardrail: string
  limitations: string[]
}

interface DescriptiveNarrativeInput {
  overview: ConversationOverview
  participants: ParticipantInsight[]
  replies: ReplyDynamics
  activity: ActivitySummary
  relationshipDynamics: RelationshipDynamics
}

export interface NarrativeInput extends DescriptiveNarrativeInput {
  forecastingResearch: ForecastingResearchReport
}

export function buildInsightNarrative(input: NarrativeInput): InsightNarrative {
  return addForecastingFinding(buildDescriptiveNarrative(input), input.forecastingResearch, input.overview.messageCount)
}

export function addForecastingFinding(narrative: InsightNarrative, research: ForecastingResearchReport, messageCount: number): InsightNarrative {
  if (!messageCount) return narrative
  const changes = narrative.sections.changes
  return {
    ...narrative,
    sections: {
      ...narrative.sections,
      changes: { ...changes, findings: [...changes.findings, forecastingGateFinding(research)] },
    },
  }
}

export function buildDescriptiveNarrative(input: DescriptiveNarrativeInput): InsightNarrative {
  if (input.overview.messageCount === 0) return emptyNarrative()

  const assessment = assessMaintenance(input.participants, input.relationshipDynamics)
  const maintenance = maintenanceFinding(assessment, input.overview, input.participants, input.relationshipDynamics)
  const balance = balanceFinding(input.participants, input.relationshipDynamics.participantSummaries)
  const pauseStory = pauseStoryFinding(input.relationshipDynamics.pauseSummary)
  const reconnection = reconnectionFinding(input.relationshipDynamics.pauseSummary)
  const replyTiming = replyFinding(input.replies)
  const activity = activityFinding(input.activity)
  const groupLimit = groupAttributionFinding(input.overview.participantCount)

  const overviewChanges = selectNotableChanges(input.relationshipDynamics).map((change) => changeFinding(change, "overview"))
  const comparisonContext = overviewChanges.length === 0 ? comparisonContextFinding(input.relationshipDynamics) : null
  const overviewCandidates: NarrativeFinding[] = maintenance.id === "maintenance:uneven" ? [maintenance] : []
  overviewCandidates.push(...overviewChanges)
  // A limited "no strong comparison" card must not outrank a maintenance finding
  // that carries real evidence; it stays ahead only of other limited findings.
  if (comparisonContext && comparisonContext.evidenceLevel !== "limited") overviewCandidates.push(comparisonContext)
  if (maintenance.id === "maintenance:balanced") overviewCandidates.push(maintenance)
  if (comparisonContext && comparisonContext.evidenceLevel === "limited") overviewCandidates.push(comparisonContext)
  if (maintenance.id === "maintenance:limited") overviewCandidates.push(maintenance)
  overviewCandidates.push(balance)
  if (reconnection) overviewCandidates.push(reconnection)
  if (replyTiming) overviewCandidates.push(replyTiming)
  if (activity) overviewCandidates.push(activity)

  const overviewFindings = uniqueFindings(overviewCandidates).slice(0, NARRATIVE_MAX_PRIMARY_FINDINGS)
  const overviewHeadline = narrativeHeadline(overviewChanges.length, input.relationshipDynamics, maintenance)
  const overviewLead = overviewFindings[0]?.summary ?? "Only a basic export summary is available."
  const overviewSection: NarrativeSection = {
    id: "overview",
    headline: overviewHeadline,
    summary: `Across ${formatCount(input.overview.messageCount)} ${pluralize("message", input.overview.messageCount)} on ${formatCount(input.overview.activeDays)} active ${pluralize("day", input.overview.activeDays)}, the clearest finding is: ${overviewLead}`,
    findings: overviewFindings,
  }

  const earlyChange = strongestNotableChange(input.relationshipDynamics.earlyLate)
  const recentChange = strongestNotableChange(input.relationshipDynamics.recentPrior)
  const changesFindings: NarrativeFinding[] = []
  if (earlyChange) changesFindings.push(changeFinding(earlyChange, "early_late"))
  if (recentChange) changesFindings.push(changeFinding(recentChange, "recent_prior"))
  if (!earlyChange && !recentChange) changesFindings.push(comparisonContextFinding(input.relationshipDynamics))
  const changesSection: NarrativeSection = {
    id: "changes",
    headline: earlyChange || recentChange ? "The strongest measured changes" : "No measured change crossed the threshold",
    summary: changesSummary(earlyChange, recentChange, input.relationshipDynamics),
    findings: changesFindings,
  }

  const peopleFindings = uniqueFindings([
    maintenance,
    balance,
    ...(reconnection ? [reconnection] : []),
    ...(groupLimit ? [groupLimit] : []),
  ]).slice(0, NARRATIVE_MAX_PRIMARY_FINDINGS)
  const peopleSection: NarrativeSection = {
    id: "people",
    headline: maintenance.title,
    summary: maintenance.summary,
    findings: peopleFindings,
  }

  const rhythmFindings = uniqueFindings([
    pauseStory,
    ...(reconnection ? [reconnection] : []),
    ...(activity ? [activity] : []),
  ]).slice(0, NARRATIVE_MAX_PRIMARY_FINDINGS)
  const rhythmSection: NarrativeSection = {
    id: "rhythm",
    headline: pauseStory.title,
    summary: `${pauseStory.summary} This is historical timing, not a live interpretation of silence.`,
    findings: rhythmFindings,
  }

  return {
    headline: overviewSection.headline,
    summary: overviewSection.summary,
    findings: overviewSection.findings,
    sections: {
      overview: overviewSection,
      changes: changesSection,
      people: peopleSection,
      rhythm: rhythmSection,
    },
    takeaways: buildTakeaways(input, assessment, earlyChange, recentChange),
    guardrail: NARRATIVE_REQUIRED_GUARDRAIL,
    limitations: [
      "Message content is not interpreted; only timestamps, senders, counts, and derived timing patterns are used.",
      "Nothing in this summary predicts what anyone will do next or recommends how to respond.",
      ...(input.overview.participantCount > 2
        ? ["In group chats, sender-switch reply paths approximate a reply to the immediately previous sender."]
        : []),
    ],
  }
}

function selectNotableChanges(dynamics: RelationshipDynamics): MetricChange[] {
  const selected = new Map<string, MetricChange>()
  for (const comparison of [dynamics.recentPrior, dynamics.earlyLate]) {
    for (const change of sortedNotableChanges(comparison)) {
      const key = `${change.metric}:${change.sender ?? "conversation"}`
      if (!selected.has(key)) selected.set(key, change)
    }
  }
  return [...selected.values()].slice(0, NARRATIVE_MAX_NOTABLE_CHANGE_FINDINGS)
}

function strongestNotableChange(comparison: DynamicsComparison): MetricChange | null {
  return sortedNotableChanges(comparison)[0] ?? null
}

function sortedNotableChanges(comparison: DynamicsComparison): MetricChange[] {
  return comparison.changes
    .filter((change) => change.notable && change.evidenceState === "sufficient")
    .sort((left, right) => {
      const scoreDifference = changeStrength(right) - changeStrength(left)
      if (scoreDifference !== 0) return scoreDifference
      if (left.metric !== right.metric) return left.metric.localeCompare(right.metric)
      return (left.sender ?? "").localeCompare(right.sender ?? "")
    })
}

function changeStrength(change: MetricChange): number {
  const absolute = Math.abs(change.absoluteDifference ?? 0)
  const relative = Math.abs(change.relativeDifferencePct ?? 0)
  if (change.metric === "messages_per_active_day") return relative / NOTABLE_MESSAGES_PER_ACTIVE_DAY_RELATIVE_PCT
  if (change.metric === "turn_share") return absolute / NOTABLE_TURN_SHARE_ABS_PCT
  if (change.metric === "thread_start_share") return absolute / NOTABLE_THREAD_START_SHARE_ABS_PCT
  if (change.metric === "reconnection_share") return absolute / NOTABLE_RECONNECTION_SHARE_ABS_PCT
  if (change.metric === "follow_up_rate") return absolute / NOTABLE_FOLLOW_UP_RATE_ABS_PCT
  if (change.metric === "median_reply_minutes") {
    const earlier = typeof change.earlierValue === "number" ? change.earlierValue : 0
    const later = typeof change.laterValue === "number" ? change.laterValue : 0
    if (earlier <= 0 || later <= 0) return 0
    return Math.max(later / earlier, earlier / later) / NOTABLE_REPLY_LATENCY_RELATIVE_MULTIPLIER
  }
  return 0
}

function changeFinding(change: MetricChange, scope: string): NarrativeFinding {
  const subject = change.sender ? `${change.sender}'s ${change.label.toLowerCase()}` : change.label
  const earlier = formatMetricValue(change, change.earlierValue)
  const later = formatMetricValue(change, change.laterValue)
  const isTimingDirection = change.direction === "faster" || change.direction === "slower"
  const movement = change.direction === "stable"
    ? "was stable"
    : `${isTimingDirection ? "became " : ""}${change.direction} from ${earlier} to ${later}`

  return {
    id: `change:${scope}:${change.metric}:${change.sender ?? "conversation"}`,
    category: categoryForChange(change),
    evidenceLevel: "threshold_crossed",
    title: `${subject} ${isTimingDirection ? "became " : ""}${change.direction}`,
    summary: `${subject} ${movement} across the compared periods, crossing the predefined notable-change threshold.`,
    evidence: [
      {
        label: change.earlierPeriod.label,
        value: earlier,
        detail: periodDetail(change.earlierPeriod.start, change.earlierPeriod.end),
      },
      {
        label: change.laterPeriod.label,
        value: later,
        detail: periodDetail(change.laterPeriod.start, change.laterPeriod.end),
      },
      {
        label: "Evidence samples",
        value: `${formatCount(change.earlierSampleSize)} / ${formatCount(change.laterSampleSize)}`,
        detail: "Earlier / later",
      },
    ],
  }
}

function categoryForChange(change: MetricChange): NarrativeCategory {
  if (change.metric === "median_reply_minutes") return "reply_timing"
  if (change.metric === "messages_per_active_day") return "activity_change"
  if (change.metric === "reconnection_share") return "reconnection"
  if (change.metric === "thread_start_share" || change.metric === "follow_up_rate") return "maintenance"
  return "balance"
}

function comparisonContextFinding(dynamics: RelationshipDynamics): NarrativeFinding {
  const available = [dynamics.recentPrior, dynamics.earlyLate].filter((comparison) => comparison.available)
  if (available.length > 0) {
    const comparison = available[0]
    return {
      id: "comparison:no-notable-change",
      category: "data_quality",
      evidenceLevel: "descriptive",
      title: "No measured shift crossed the threshold",
      summary: "No measured change crossed the predefined threshold in the available period comparison.",
      evidence: comparisonEvidence(comparison),
    }
  }

  const reason = dynamics.recentPrior.unavailableReason ?? dynamics.earlyLate.unavailableReason
  return {
    id: "comparison:limited",
    category: "data_quality",
    evidenceLevel: "limited",
    title: "A strong over-time comparison is not available",
    summary: "The export supports a descriptive snapshot, but not a strong comparison across time.",
    evidence: [{ label: "Evidence status", value: "Limited", detail: reason }],
  }
}

function comparisonEvidence(comparison: DynamicsComparison): NarrativeEvidence[] {
  return [
    {
      label: comparison.earlierPeriod.label,
      value: `${formatCount(comparison.earlierPeriod.messageCount)} ${pluralize("message", comparison.earlierPeriod.messageCount)}`,
      detail: periodDetail(comparison.earlierPeriod.start, comparison.earlierPeriod.end),
    },
    {
      label: comparison.laterPeriod.label,
      value: `${formatCount(comparison.laterPeriod.messageCount)} ${pluralize("message", comparison.laterPeriod.messageCount)}`,
      detail: periodDetail(comparison.laterPeriod.start, comparison.laterPeriod.end),
    },
  ]
}

interface MaintenanceAssessment {
  state: "uneven" | "balanced" | "limited"
  limitedReason: string | null
  volumeBalanced: boolean
  topMessage: ParticipantInsight | null
  topTurn: ParticipantDynamicsSummary | null
  leader: ParticipantDynamicsSummary | null
  leaderPhrases: string[]
  leaderPlainPhrases: string[]
  threadStartsTotal: number
  reconnectionsTotal: number
}

function assessMaintenance(
  participants: ParticipantInsight[],
  dynamics: RelationshipDynamics,
): MaintenanceAssessment {
  const base: MaintenanceAssessment = {
    state: "limited",
    limitedReason: null,
    volumeBalanced: false,
    topMessage: null,
    topTurn: null,
    leader: null,
    leaderPhrases: [],
    leaderPlainPhrases: [],
    threadStartsTotal: dynamics.participantSummaries.reduce((total, participant) => total + participant.threadStarts, 0),
    reconnectionsTotal: dynamics.pauseSummary.longPauseCount,
  }

  if (participants.length < 2 || dynamics.participantSummaries.length < 2) {
    return { ...base, limitedReason: "At least two participants are needed for a maintenance comparison." }
  }

  const topMessage = [...participants].sort((left, right) => right.messageShare - left.messageShare)[0]
  const topTurn = [...dynamics.participantSummaries].sort((left, right) => right.turnShare - left.turnShare)[0]
  const volumeBalanced =
    topMessage.messageShare <= NARRATIVE_BALANCED_MAX_TOP_SHARE_PCT &&
    topTurn.turnShare <= NARRATIVE_BALANCED_MAX_TOP_SHARE_PCT

  const ranked = dynamics.participantSummaries
    .map((participant) => ({
      participant,
      score: maintenanceScore(participant, base.threadStartsTotal, base.reconnectionsTotal),
    }))
    .sort((left, right) => right.score - left.score || left.participant.sender.localeCompare(right.participant.sender))
  const strongest = ranked[0]

  if (strongest.score >= 1) {
    const participant = strongest.participant
    const leaderPhrases: string[] = []
    const leaderPlainPhrases: string[] = []
    if (
      base.threadStartsTotal >= NARRATIVE_MAINTENANCE_MIN_THREAD_STARTS &&
      participant.threadStartShare >= NARRATIVE_MAINTENANCE_UNEVEN_SHARE_MIN_PCT
    ) {
      leaderPhrases.push(`started ${participant.threadStartShare}% of threads`)
      leaderPlainPhrases.push("started more of the conversation threads")
    }
    if (
      base.reconnectionsTotal >= NARRATIVE_MAINTENANCE_MIN_RECONNECTIONS &&
      participant.reconnectionShare >= NARRATIVE_MAINTENANCE_UNEVEN_SHARE_MIN_PCT
    ) {
      leaderPhrases.push(
        `sent the first message after ${participant.reconnectionCount} of ${base.reconnectionsTotal} pauses of at least 24 hours`,
      )
      leaderPlainPhrases.push("more often sent the first message after long pauses")
    }
    if (
      participant.followUpRelevantTurnCount >= NARRATIVE_MAINTENANCE_MIN_FOLLOW_UP_RELEVANT_TURNS &&
      (participant.followUpRate ?? 0) >= NARRATIVE_HIGH_FOLLOW_UP_RATE_PCT
    ) {
      leaderPhrases.push(`followed up before a reply in ${participant.followUpRate}% of relevant turns`)
      leaderPlainPhrases.push("more often followed up before a reply")
    }
    return {
      ...base,
      state: "uneven",
      volumeBalanced,
      topMessage,
      topTurn,
      leader: participant,
      leaderPhrases,
      leaderPlainPhrases,
    }
  }

  const hasMaintenanceEvidence =
    base.threadStartsTotal >= NARRATIVE_MAINTENANCE_MIN_THREAD_STARTS ||
    base.reconnectionsTotal >= NARRATIVE_MAINTENANCE_MIN_RECONNECTIONS ||
    dynamics.participantSummaries.some(
      (participant) =>
        participant.followUpRelevantTurnCount >= NARRATIVE_MAINTENANCE_MIN_FOLLOW_UP_RELEVANT_TURNS,
    )
  if (!hasMaintenanceEvidence) {
    return {
      ...base,
      volumeBalanced,
      topMessage,
      topTurn,
      limitedReason: "Too few thread starts, long-pause restarts, or relevant follow-up turns.",
    }
  }

  return { ...base, state: "balanced", volumeBalanced, topMessage, topTurn }
}

function maintenanceFinding(
  assessment: MaintenanceAssessment,
  overview: ConversationOverview,
  participants: ParticipantInsight[],
  dynamics: RelationshipDynamics,
): NarrativeFinding {
  if (assessment.state === "limited") {
    return limitedMaintenanceFinding(
      dynamics,
      assessment.limitedReason ?? "Too few thread starts, long-pause restarts, or relevant follow-up turns.",
    )
  }

  if (assessment.state === "uneven" && assessment.leader) {
    return {
      id: "maintenance:uneven",
      category: "maintenance",
      evidenceLevel: "descriptive",
      title: assessment.volumeBalanced ? "Balanced volume, uneven contact maintenance" : "Contact maintenance is uneven",
      summary: `${assessment.volumeBalanced ? "Message volume and turn share were relatively balanced, while" : "In the observed maintenance measures,"} ${assessment.leader.sender} ${joinPhrases(assessment.leaderPhrases)}.`,
      evidence: maintenanceEvidence(assessment.leader, participants, overview.messageCount),
    }
  }

  return {
    id: "maintenance:balanced",
    category: "maintenance",
    evidenceLevel: "descriptive",
    title: assessment.volumeBalanced
      ? "Contribution and contact maintenance were relatively balanced"
      : "Observed contact maintenance was relatively balanced",
    summary: assessment.volumeBalanced
      ? "Contribution and the available contact-maintenance measures were both relatively balanced in this export."
      : "The available thread-start, restart, and follow-up measures did not concentrate above the narrative threshold for one participant.",
    evidence: balancedMaintenanceEvidence(participants, dynamics.participantSummaries),
  }
}

function maintenanceScore(
  participant: ParticipantDynamicsSummary,
  threadStarts: number,
  reconnections: number,
): number {
  const scores: number[] = []
  if (threadStarts >= NARRATIVE_MAINTENANCE_MIN_THREAD_STARTS) {
    scores.push(participant.threadStartShare / NARRATIVE_MAINTENANCE_UNEVEN_SHARE_MIN_PCT)
  }
  if (reconnections >= NARRATIVE_MAINTENANCE_MIN_RECONNECTIONS) {
    scores.push(participant.reconnectionShare / NARRATIVE_MAINTENANCE_UNEVEN_SHARE_MIN_PCT)
  }
  if (
    participant.followUpRelevantTurnCount >= NARRATIVE_MAINTENANCE_MIN_FOLLOW_UP_RELEVANT_TURNS &&
    participant.followUpRate !== null
  ) {
    scores.push(participant.followUpRate / NARRATIVE_HIGH_FOLLOW_UP_RATE_PCT)
  }
  return Math.max(0, ...scores)
}

function maintenanceEvidence(
  participant: ParticipantDynamicsSummary,
  participants: ParticipantInsight[],
  messageCount: number,
): NarrativeEvidence[] {
  const messageShare = participants.find((candidate) => candidate.sender === participant.sender)?.messageShare ?? 0
  return [
    { label: "Message share", value: `${messageShare}%`, detail: `${formatCount(messageCount)} total messages` },
    { label: "Turn share", value: `${participant.turnShare}%`, detail: `${participant.turnCount} turns` },
    {
      label: "Thread starts",
      value: `${participant.threadStarts} (${participant.threadStartShare}%)`,
      detail: "First message after a 6h thread gap",
    },
    {
      label: "24h restarts",
      value: `${participant.reconnectionCount} (${participant.reconnectionShare}%)`,
      detail: "First message after a pause of at least 24h",
    },
    {
      label: "Follow-ups",
      value: formatCount(participant.followUpCount),
      detail: participant.followUpRate === null
        ? "Limited relevant turns"
        : `${participant.followUpRate}% of relevant turns`,
    },
  ]
}

function balancedMaintenanceEvidence(
  participants: ParticipantInsight[],
  summaries: ParticipantDynamicsSummary[],
): NarrativeEvidence[] {
  return summaries.slice(0, 4).map((summary) => {
    const messageShare = participants.find((participant) => participant.sender === summary.sender)?.messageShare ?? 0
    return {
      label: summary.sender,
      value: `${messageShare}% messages / ${summary.turnShare}% turns`,
      detail: `${summary.threadStartShare}% thread starts; ${summary.reconnectionCount} restarts`,
    }
  })
}

function limitedMaintenanceFinding(dynamics: RelationshipDynamics, reason: string): NarrativeFinding {
  return {
    id: "maintenance:limited",
    category: "maintenance",
    evidenceLevel: "limited",
    title: "Contact-maintenance evidence is limited",
    summary: "This export does not contain enough maintenance events for a stable participant comparison.",
    evidence: [
      {
        label: "Observed events",
        value: `${dynamics.turns.filter((turn) => turn.startsThread).length} threads / ${dynamics.pauseSummary.longPauseCount} restarts`,
        detail: reason,
      },
    ],
  }
}

function balanceFinding(
  participants: ParticipantInsight[],
  summaries: ParticipantDynamicsSummary[],
): NarrativeFinding {
  if (participants.length < 2 || summaries.length < 2) {
    return {
      id: "balance:limited",
      category: "balance",
      evidenceLevel: "limited",
      title: "Participant balance is unavailable",
      summary: "At least two participants are needed for a balance comparison.",
      evidence: [{ label: "Participants", value: formatCount(participants.length), detail: null }],
    }
  }
  const topMessage = [...participants].sort((left, right) => right.messageShare - left.messageShare)[0]
  const topTurn = [...summaries].sort((left, right) => right.turnShare - left.turnShare)[0]
  const balanced =
    topMessage.messageShare <= NARRATIVE_BALANCED_MAX_TOP_SHARE_PCT &&
    topTurn.turnShare <= NARRATIVE_BALANCED_MAX_TOP_SHARE_PCT
  return {
    id: balanced ? "balance:balanced" : "balance:uneven",
    category: "balance",
    evidenceLevel: "descriptive",
    title: balanced ? "Message and turn shares are relatively balanced" : "Contribution is uneven in this export",
    summary: balanced
      ? `No participant exceeded ${NARRATIVE_BALANCED_MAX_TOP_SHARE_PCT}% of message volume or conversation turns.`
      : `${topMessage.sender} had the largest message share at ${topMessage.messageShare}%; ${topTurn.sender} had the largest turn share at ${topTurn.turnShare}%.`,
    evidence: [
      { label: "Top message share", value: `${topMessage.messageShare}%`, detail: topMessage.sender },
      { label: "Top turn share", value: `${topTurn.turnShare}%`, detail: topTurn.sender },
    ],
  }
}

function pauseStoryFinding(summary: PauseReconnectionSummary): NarrativeFinding {
  if (summary.latestGapMinutes === null) {
    return {
      id: "rhythm:limited",
      category: "rhythm",
      evidenceLevel: "limited",
      title: "Pause evidence is limited",
      summary: "At least two valid messages are needed to describe inter-message gaps.",
      evidence: [{ label: "Observed gaps", value: "0", detail: null }],
    }
  }
  const longest = summary.longestPauses[0]
  const percentileText = summary.latestGapPercentile === null
    ? "There are not enough earlier gaps to rank the latest gap."
    : `The latest gap was as long as or longer than ${summary.latestGapPercentile}% of earlier gaps in this export.`
  return {
    id: "rhythm:pause-story",
    category: "rhythm",
    evidenceLevel: "descriptive",
    title: "Observed pauses in context",
    summary: `The longest observed pause lasted ${formatDuration(longest?.durationMinutes ?? null)}. ${percentileText}`,
    evidence: [
      { label: "Median gap", value: formatDuration(summary.medianInterMessageGapMinutes), detail: "Between consecutive messages" },
      { label: "Longest pause", value: formatDuration(longest?.durationMinutes ?? null), detail: null },
      { label: "Pauses at least 24h", value: formatCount(summary.longPauseCount), detail: null },
      {
        label: "Latest gap",
        value: formatDuration(summary.latestGapMinutes),
        detail: summary.latestGapPercentile === null
          ? "Percentile unavailable"
          : `${formatOrdinal(summary.latestGapPercentile)} percentile`,
      },
    ],
  }
}

function reconnectionFinding(summary: PauseReconnectionSummary): NarrativeFinding | null {
  if (summary.latestGapMinutes === null) return null
  if (summary.longPauseCount === 0) {
    return {
      id: "reconnection:none",
      category: "reconnection",
      evidenceLevel: "descriptive",
      title: "No pause reached 24 hours",
      summary: "No first-message-after-24h restart was available to attribute in this export.",
      evidence: [{ label: "24h pauses", value: "0", detail: "Historical export gaps" }],
    }
  }
  const top = summary.reconnectingParticipants[0]
  return {
    id: "reconnection:observed",
    category: "reconnection",
    evidenceLevel: "descriptive",
    title: `${formatCount(summary.longPauseCount)} ${pluralize("restart", summary.longPauseCount)} after 24-hour pauses`,
    summary: top
      ? `${top.sender} sent the first message after ${top.count} of ${summary.longPauseCount} observed pauses of at least 24 hours.`
      : `${summary.longPauseCount} pauses of at least 24 hours were observed.`,
    evidence: summary.reconnectingParticipants.slice(0, 4).map((participant) => ({
      label: participant.sender,
      value: `${participant.count} (${participant.share}%)`,
      detail: "First messages after 24h pauses",
    })),
  }
}

function replyFinding(replies: ReplyDynamics): NarrativeFinding | null {
  if (replies.replyCount === 0) return null
  return {
    id: "replies:historical-timing",
    category: "reply_timing",
    evidenceLevel: "descriptive",
    title: "Historical sender-switch timing",
    summary: `${replies.withinOneHourRate}% of observed sender-switch replies arrived within 1 hour, and ${replies.withinDayRate}% within 24 hours.`,
    evidence: [
      {
        label: "Median reply",
        value: formatDuration(replies.medianReplyMinutes),
        detail: `${formatCount(replies.replyCount)} observed ${pluralize("reply", replies.replyCount)}`,
      },
      { label: "Within 6 hours", value: `${replies.withinSixHoursRate}%`, detail: "Historical share" },
    ],
  }
}

function activityFinding(activity: ActivitySummary): NarrativeFinding | null {
  if (activity.recentTrend === "not_enough_data") return null
  const change = activity.recentVsPriorPct
  return {
    id: "activity:recent-week",
    category: "activity_change",
    evidenceLevel: "descriptive",
    title: `Recent message activity is ${activity.recentTrend}`,
    summary: change === null
      ? `Recent message activity is ${activity.recentTrend} compared with the preceding seven days.`
      : `Recent message activity is ${activity.recentTrend}, with a ${Math.abs(change)}% difference from the preceding seven days.`,
    evidence: [
      { label: "Recent trend", value: capitalize(activity.recentTrend), detail: "Latest 7 days versus prior 7 days" },
      { label: "Relative difference", value: change === null ? "Unavailable" : `${change}%`, detail: null },
    ],
  }
}

function forecastingGateFinding(forecasting: ForecastingResearchReport): NarrativeFinding {
  const oneHour = forecasting.tasks.replyWithinHorizon["60"]
  const promotion = oneHour?.promotion
  const evaluated = oneHour?.metrics.candidate.evaluatedCount ?? 0
  const reason = promotion?.reasons[0] ?? forecasting.summary.reasons[0] ?? "No promotion evidence is available."
  return {
    id: "forecasting:blocked",
    category: "forecasting_gate",
    evidenceLevel: "limited",
    title: "Forecasting remains blocked",
    summary: "This export and method have not earned product forecasting, so no live forecast is shown.",
    evidence: [
      {
        label: "Method gate",
        value: promotion?.methodGatePassed ? "Passed historically" : "Not passed",
        detail: reason,
      },
      { label: "Product promotion", value: forecasting.summary.productPromotion ? "Passed" : "Blocked", detail: null },
      { label: "Evaluated opportunities", value: formatCount(evaluated), detail: "1-hour reply research task" },
    ],
  }
}

function groupAttributionFinding(participantCount: number): NarrativeFinding | null {
  if (participantCount <= 2) return null
  return {
    id: "data-quality:group-attribution",
    category: "data_quality",
    evidenceLevel: "limited",
    title: "Group attribution is approximate",
    summary: "Sender-switch paths attribute each message to the immediately previous sender and do not resolve quoted replies or side threads.",
    evidence: [{ label: "Participants", value: formatCount(participantCount), detail: "Group export" }],
  }
}

function changesSummary(
  early: MetricChange | null,
  recent: MetricChange | null,
  dynamics: RelationshipDynamics,
): string {
  if (early && recent) {
    return "The strongest lifetime-period change and the strongest recent-period change are summarized before the full evidence cards."
  }
  if (early) return "One early-versus-late measure crossed its predefined threshold; no recent-prior measure did."
  if (recent) return "One recent-prior measure crossed its predefined threshold; no early-versus-late measure did."
  return comparisonContextFinding(dynamics).summary
}

function narrativeHeadline(
  notableCount: number,
  dynamics: RelationshipDynamics,
  maintenance: NarrativeFinding,
): string {
  if (maintenance.id === "maintenance:uneven") return maintenance.title
  if (notableCount > 0) return "This export shows measurable changes over time"
  if (dynamics.earlyLate.available || dynamics.recentPrior.available) {
    return "No measured change crossed the notable threshold"
  }
  return "This export supports a descriptive snapshot"
}

function uniqueFindings(findings: NarrativeFinding[]): NarrativeFinding[] {
  const seen = new Set<string>()
  return findings.filter((finding) => {
    if (seen.has(finding.id)) return false
    seen.add(finding.id)
    return true
  })
}

function formatMetricValue(change: MetricChange, value: MetricChange["earlierValue"]): string {
  if (value === null) return "unavailable"
  if (typeof value === "string") return value
  if (change.metric === "median_reply_minutes") return formatDuration(value)
  if (["turn_share", "thread_start_share", "reconnection_share", "follow_up_rate"].includes(change.metric)) {
    return `${value}%`
  }
  return String(value)
}

function periodDetail(start: string | null, end: string | null): string | null {
  if (!start || !end) return null
  return start === end ? start : `${start} to ${end}`
}

function formatDuration(minutes: number | null): string {
  if (minutes === null) return "Unavailable"
  if (minutes < 60) return `${Math.round(minutes)}m`
  if (minutes < 1440) return `${round(minutes / 60, 1)}h`
  return `${round(minutes / 1440, 1)}d`
}

function formatCount(value: number): string {
  return new Intl.NumberFormat("en-US").format(value)
}

function capitalize(value: string): string {
  return value ? `${value[0].toUpperCase()}${value.slice(1)}` : value
}

function pluralize(noun: string, count: number): string {
  return count === 1 ? noun : `${noun}s`
}

function joinPhrases(phrases: string[]): string {
  if (phrases.length <= 1) return phrases[0] ?? "had the highest observed maintenance share"
  if (phrases.length === 2) return `${phrases[0]} and ${phrases[1]}`
  return `${phrases.slice(0, -1).join(", ")}, and ${phrases.at(-1)}`
}

function formatOrdinal(value: number): string {
  const mod100 = value % 100
  if (mod100 >= 11 && mod100 <= 13) return `${value}th`
  const suffix = value % 10 === 1 ? "st" : value % 10 === 2 ? "nd" : value % 10 === 3 ? "rd" : "th"
  return `${value}${suffix}`
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

// --- Stage 6.2 human takeaways -------------------------------------------
// One plain-language read per tab, derived from the same computed values as
// the findings above. No new behavioral score, no content interpretation.

const TAKEAWAY_TITLES: Record<NarrativeSectionKey, string> = {
  overview: "What to notice",
  changes: "Did the pattern move?",
  people: "Who kept contact alive?",
  rhythm: "What silence looked like",
}

function buildTakeaways(
  input: DescriptiveNarrativeInput,
  assessment: MaintenanceAssessment,
  earlyChange: MetricChange | null,
  recentChange: MetricChange | null,
): Record<NarrativeSectionKey, HumanTakeaway> {
  const isGroup = input.overview.participantCount > 2
  return {
    overview: overviewTakeaway(input, assessment, earlyChange, recentChange),
    changes: changesTakeaway(input.relationshipDynamics, earlyChange, recentChange),
    people: peopleTakeaway(input, assessment, isGroup),
    rhythm: rhythmTakeaway(input.relationshipDynamics.pauseSummary),
  }
}

function maintenanceConfidence(assessment: MaintenanceAssessment): TakeawayConfidence {
  if (assessment.state === "limited") return "limited"
  const strongThreads =
    assessment.threadStartsTotal >=
    NARRATIVE_MAINTENANCE_MIN_THREAD_STARTS * NARRATIVE_TAKEAWAY_STRONG_EVIDENCE_MULTIPLIER
  const strongRestarts =
    assessment.reconnectionsTotal >=
    NARRATIVE_MAINTENANCE_MIN_RECONNECTIONS * NARRATIVE_TAKEAWAY_STRONG_EVIDENCE_MULTIPLIER
  return strongThreads || strongRestarts ? "strong" : "moderate"
}

function maintenanceBullets(
  input: DescriptiveNarrativeInput,
  assessment: MaintenanceAssessment,
): string[] {
  const bullets: string[] = []
  const pair = input.overview.participantCount === 2
  if (pair && input.participants.length === 2) {
    const shares = [input.participants[0].messageShare, input.participants[1].messageShare]
    const descriptor = Math.max(...shares) <= NARRATIVE_BALANCED_MAX_TOP_SHARE_PCT ? "close" : "uneven"
    bullets.push(`Message share was ${descriptor}: ${shares[0]}% / ${shares[1]}%.`)
  } else if (assessment.topMessage) {
    bullets.push(`The largest message share was ${assessment.topMessage.messageShare}% (${assessment.topMessage.sender}).`)
  } else {
    bullets.push(`${formatCount(input.overview.messageCount)} ${pluralize("message", input.overview.messageCount)} on ${formatCount(input.overview.activeDays)} active ${pluralize("day", input.overview.activeDays)}.`)
  }
  const summaries = input.relationshipDynamics.participantSummaries
  if (pair && summaries.length === 2 && assessment.threadStartsTotal > 0) {
    const shares = [summaries[0].threadStartShare, summaries[1].threadStartShare]
    const descriptor = Math.max(...shares) <= NARRATIVE_BALANCED_MAX_TOP_SHARE_PCT ? "close" : "uneven"
    bullets.push(`Thread starts were ${descriptor}: ${shares[0]}% / ${shares[1]}%.`)
  }
  if (assessment.leader && assessment.reconnectionsTotal > 0 && assessment.leader.reconnectionCount > 0) {
    bullets.push(
      `After long pauses, ${assessment.leader.sender} restarted ${assessment.leader.reconnectionCount} of ${assessment.reconnectionsTotal} times.`,
    )
  }
  return bullets.slice(0, 3)
}

function overviewTakeaway(
  input: DescriptiveNarrativeInput,
  assessment: MaintenanceAssessment,
  earlyChange: MetricChange | null,
  recentChange: MetricChange | null,
): HumanTakeaway {
  const title = TAKEAWAY_TITLES.overview
  const people = input.overview.participantCount === 2 ? "Both people" : "Participants"

  if (assessment.state === "uneven" && assessment.leader) {
    if (assessment.volumeBalanced) {
      return takeaway(title, {
        oneLineRead: "Message volume was even, while keeping contact going leaned one way.",
        whatThisMeans: `${people} contributed similar amounts. ${assessment.leader.sender} ${joinPhrases(assessment.leaderPlainPhrases)}.`,
        whyItLooksThatWay: maintenanceBullets(input, assessment),
        confidence: maintenanceConfidence(assessment),
        tone: "uneven",
      })
    }
    return takeaway(title, {
      oneLineRead: "One side carried more of the contact.",
      whatThisMeans: `${assessment.leader.sender} sent more overall and also ${joinPhrases(assessment.leaderPlainPhrases)}. Both message volume and keeping contact going leaned the same way.`,
      whyItLooksThatWay: maintenanceBullets(input, assessment),
      confidence: maintenanceConfidence(assessment),
      tone: "uneven",
    })
  }

  if (assessment.state === "balanced") {
    if (earlyChange || recentChange) {
      return takeaway(title, {
        oneLineRead: "Mostly balanced, with one measured shift.",
        whatThisMeans:
          "Nothing here points to one person carrying the contact, but at least one measured pattern moved between the compared periods. The Changes tab shows which one.",
        whyItLooksThatWay: [...maintenanceBullets(input, assessment), changeBullet(recentChange ?? earlyChange!)].slice(0, 3),
        confidence: maintenanceConfidence(assessment),
        tone: "changed",
      })
    }
    const comparisonAvailable =
      input.relationshipDynamics.earlyLate.available || input.relationshipDynamics.recentPrior.available
    return takeaway(title, {
      oneLineRead: comparisonAvailable ? "Mostly balanced and steady." : "Mostly balanced.",
      whatThisMeans: comparisonAvailable
        ? "Nothing here points to one person carrying the contact. Volume, turns, and the available upkeep measures stayed close to even, and no compared measure moved past its change threshold."
        : "Nothing here points to one person carrying the contact. This export does not support a reliable comparison between periods.",
      whyItLooksThatWay: maintenanceBullets(input, assessment),
      confidence: maintenanceConfidence(assessment),
      tone: "balanced",
    })
  }

  return takeaway(title, {
    oneLineRead: "There is not enough here to read a pattern yet.",
    whatThisMeans:
      "The export is too small or too sparse to say who kept contact moving or to compare periods. This is a snapshot, not a pattern.",
    whyItLooksThatWay: [
      `${formatCount(input.overview.messageCount)} ${pluralize("message", input.overview.messageCount)} on ${formatCount(input.overview.activeDays)} active ${pluralize("day", input.overview.activeDays)}.`,
      ...(assessment.limitedReason ? [assessment.limitedReason] : []),
    ],
    confidence: "limited",
    tone: "limited",
  })
}

function changesTakeaway(
  dynamics: RelationshipDynamics,
  earlyChange: MetricChange | null,
  recentChange: MetricChange | null,
): HumanTakeaway {
  const title = TAKEAWAY_TITLES.changes
  const primary = recentChange ?? earlyChange

  if (primary) {
    const bullets = [changeBullet(primary)]
    const secondary = primary === recentChange ? earlyChange : null
    if (secondary) bullets.push(changeBullet(secondary))
    return takeaway(title, {
      oneLineRead: changeOneLine(primary),
      whatThisMeans: secondary
        ? "The latest two eligible windows are compared here. The longer comparison can highlight a different person, measure or direction."
        : recentChange
          ? "This compares the last two eligible windows."
          : "This compares the first two eligible windows with the last two.",
      whyItLooksThatWay: bullets,
      confidence: earlyChange && recentChange ? "strong" : "moderate",
      tone: "changed",
    })
  }

  const available = [dynamics.recentPrior, dynamics.earlyLate].filter((comparison) => comparison.available)
  if (available.length > 0) {
    const comparison = available[0]
    return takeaway(title, {
      oneLineRead: "The pattern looks mostly steady in this export.",
      whatThisMeans: "None of the compared patterns changed enough to count as a clear shift.",
      whyItLooksThatWay: [
        `${comparison.earlierPeriod.label}: ${formatCount(comparison.earlierPeriod.messageCount)} ${pluralize("message", comparison.earlierPeriod.messageCount)}.`,
        `${comparison.laterPeriod.label}: ${formatCount(comparison.laterPeriod.messageCount)} ${pluralize("message", comparison.laterPeriod.messageCount)}.`,
      ],
      confidence: "moderate",
      tone: "stable",
    })
  }

  const reason = dynamics.recentPrior.unavailableReason ?? dynamics.earlyLate.unavailableReason
  return takeaway(title, {
    oneLineRead: "There is not enough evidence to compare periods.",
    whatThisMeans:
      "The export may span too little time, or its windows may have too few messages or active days.",
    whyItLooksThatWay: [reason ?? "No eligible comparison windows were found."],
    confidence: "limited",
    tone: "limited",
  })
}

function changeOneLine(change: MetricChange): string {
  if (change.metric === "messages_per_active_day") {
    return change.direction === "increased"
      ? "The later period became more active."
      : "The later period became less active."
  }
  if (change.metric === "median_reply_minutes") {
    return `Typical replies became ${change.direction === "slower" ? "slower" : "faster"} for ${change.sender}.`
  }
  if (change.metric === "thread_start_share") return `Starting new conversations shifted for ${change.sender}.`
  if (change.metric === "reconnection_share") return `Restarting after quiet periods shifted for ${change.sender}.`
  if (change.metric === "follow_up_rate") return `Following up before a reply shifted for ${change.sender}.`
  return `Share of the conversation shifted for ${change.sender}.`
}

function changeBullet(change: MetricChange): string {
  const earlier = formatMetricValue(change, change.earlierValue)
  const later = formatMetricValue(change, change.laterValue)
  if (change.metric === "median_reply_minutes") {
    return `Typical reply time moved from ${earlier} to ${later} for ${change.sender}.`
  }
  if (change.metric === "messages_per_active_day") {
    return `Activity moved from ${earlier} to ${later} messages per active day.`
  }
  const subjects: Partial<Record<MetricChange["metric"], string>> = {
    thread_start_share: "Share of thread starts",
    reconnection_share: "Share of restarts after long pauses",
    follow_up_rate: "Rate of following up before a reply",
    turn_share: "Share of conversation turns",
  }
  const subject = subjects[change.metric] ?? change.label
  return `${subject} moved from ${earlier} to ${later}${change.sender ? ` for ${change.sender}` : ""}.`
}

function peopleTakeaway(
  input: DescriptiveNarrativeInput,
  assessment: MaintenanceAssessment,
  isGroup: boolean,
): HumanTakeaway {
  const title = TAKEAWAY_TITLES.people
  const groupNote = isGroup
    ? " In group chats, attribution is approximate: each reply is credited to the immediately previous sender."
    : ""

  if (assessment.state === "uneven" && assessment.leader) {
    return takeaway(title, {
      oneLineRead: `Keeping contact alive leaned toward ${assessment.leader.sender}.`,
      whatThisMeans: `${assessment.leader.sender} ${joinPhrases(assessment.leaderPlainPhrases)}. ${
        assessment.volumeBalanced
          ? "Message volume stayed close to even, so the lean shows up in who kept contact alive rather than in who sent more."
          : "Message volume also leaned the same way."
      }${groupNote}`,
      whyItLooksThatWay: maintenanceBullets(input, assessment),
      confidence: maintenanceConfidence(assessment),
      tone: "uneven",
    })
  }

  if (assessment.state === "balanced") {
    return takeaway(title, {
      oneLineRead: "Contact maintenance looked fairly balanced.",
      whatThisMeans: `Thread starts and restarts after long pauses did not concentrate on one side of this export.${groupNote}`,
      whyItLooksThatWay: maintenanceBullets(input, assessment),
      confidence: maintenanceConfidence(assessment),
      tone: "balanced",
    })
  }

  return takeaway(title, {
    oneLineRead: "There were too few maintenance events to attribute.",
    whatThisMeans: `This export does not contain enough thread starts, restarts, or follow-ups to say who kept contact moving.${groupNote}`,
    whyItLooksThatWay: [
      `${formatCount(assessment.threadStartsTotal)} thread ${pluralize("start", assessment.threadStartsTotal)} and ${formatCount(assessment.reconnectionsTotal)} ${pluralize("restart", assessment.reconnectionsTotal)} were observed.`,
      ...(assessment.limitedReason ? [assessment.limitedReason] : []),
    ],
    confidence: "limited",
    tone: "limited",
  })
}

function rhythmTakeaway(summary: PauseReconnectionSummary): HumanTakeaway {
  const title = TAKEAWAY_TITLES.rhythm

  if (summary.latestGapMinutes === null) {
    return takeaway(title, {
      oneLineRead: "There is not enough timing history to read a rhythm.",
      whatThisMeans: "At least two valid messages are needed to describe gaps between messages.",
      whyItLooksThatWay: ["0 gaps between messages were observed."],
      confidence: "limited",
      tone: "limited",
    })
  }

  const longestBullet = `The longest pause was ${formatDuration(summary.longestPauses[0]?.durationMinutes ?? null)}; the typical gap was ${formatDuration(summary.medianInterMessageGapMinutes)}.`
  const latestNote =
    summary.latestGapPercentile !== null && summary.latestGapPercentile >= 90
      ? " The latest gap ranks near the top of this export's gaps."
      : ""

  if (summary.longPauseCount === 0) {
    return takeaway(title, {
      oneLineRead: "No full-day silence appeared in this export.",
      whatThisMeans: `Inside this export, the conversation never went a full day without a message.${latestNote}`,
      whyItLooksThatWay: ["0 pauses reached 24 hours.", longestBullet],
      confidence: "moderate",
      tone: "stable",
    })
  }

  const top = summary.reconnectingParticipants[0]
  const concentrated =
    top !== undefined &&
    top.count >= NARRATIVE_MAINTENANCE_MIN_RECONNECTIONS &&
    top.share >= NARRATIVE_MAINTENANCE_UNEVEN_SHARE_MIN_PCT
  const restartConfidence: TakeawayConfidence =
    summary.longPauseCount >= NARRATIVE_MAINTENANCE_MIN_RECONNECTIONS * NARRATIVE_TAKEAWAY_STRONG_EVIDENCE_MULTIPLIER
      ? "strong"
      : "moderate"

  if (concentrated) {
    return takeaway(title, {
      oneLineRead: "The quiet periods repeatedly ended the same way.",
      whatThisMeans: `${top.sender} sent the first message after ${top.count} of ${summary.longPauseCount} pauses of at least 24 hours. This was the most common way long pauses ended in this export.${latestNote}`,
      whyItLooksThatWay: [
        `After long pauses, ${top.sender} restarted ${top.count} of ${formatCount(summary.longPauseCount)} times.`,
        longestBullet,
      ],
      confidence: restartConfidence,
      tone: "caution",
    })
  }

  return takeaway(title, {
    oneLineRead: "There were long pauses, but restarts came from more than one side.",
    whatThisMeans: `Pauses of at least 24 hours appeared, and the first message afterward did not consistently come from one person.${latestNote}`,
    whyItLooksThatWay: [
      `${formatCount(summary.longPauseCount)} ${pluralize("pause", summary.longPauseCount)} reached 24 hours.`,
      longestBullet,
    ],
    confidence: restartConfidence,
    tone: "balanced",
  })
}

function takeaway(
  title: string,
  body: Omit<HumanTakeaway, "title" | "guardrail">,
): HumanTakeaway {
  return { title, guardrail: NARRATIVE_REQUIRED_GUARDRAIL, ...body }
}

function limitedTakeaways(): Record<NarrativeSectionKey, HumanTakeaway> {
  const empty = (sectionKey: NarrativeSectionKey, oneLineRead: string): HumanTakeaway =>
    takeaway(TAKEAWAY_TITLES[sectionKey], {
      oneLineRead,
      whatThisMeans: "Import a WhatsApp export with valid messages to build this local summary.",
      whyItLooksThatWay: ["No valid messages were imported."],
      confidence: "limited",
      tone: "limited",
    })
  return {
    overview: empty("overview", "Nothing to read yet."),
    changes: empty("changes", "Nothing to compare yet."),
    people: empty("people", "No participants to attribute yet."),
    rhythm: empty("rhythm", "No gaps to describe yet."),
  }
}

function emptySection(id: NarrativeSectionKey, headline: string): NarrativeSection {
  return {
    id,
    headline,
    summary: "Import a WhatsApp export with valid messages to build this local summary.",
    findings: [],
  }
}

function emptyNarrative(): InsightNarrative {
  const overview = emptySection("overview", "No behavioral summary is available yet")
  return {
    headline: overview.headline,
    summary: overview.summary,
    findings: overview.findings,
    sections: {
      overview,
      changes: emptySection("changes", "No change summary is available yet"),
      people: emptySection("people", "No maintenance summary is available yet"),
      rhythm: emptySection("rhythm", "No pause summary is available yet"),
    },
    takeaways: limitedTakeaways(),
    guardrail: NARRATIVE_REQUIRED_GUARDRAIL,
    limitations: [
      "Message content is not interpreted; only timestamps, senders, counts, and derived timing patterns are used.",
      "Nothing in this summary predicts what anyone will do next or recommends how to respond.",
    ],
  }
}
