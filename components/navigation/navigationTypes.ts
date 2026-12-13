export type ReportTab = "overview" | "changes" | "people" | "rhythm"
export type AppScreen = "import" | ReportTab
export type ComparisonMode = "earlyLate" | "recentPrior"

export const REPORT_TABS: ReadonlyArray<{ id: ReportTab; label: string; subtitle: string }> = [
  { id: "overview", label: "Overview", subtitle: "The Read & observed totals" },
  { id: "changes", label: "Changes", subtitle: "Period comparisons & forecast gate" },
  { id: "people", label: "People", subtitle: "Contact balance, timing & group paths" },
  { id: "rhythm", label: "Rhythm", subtitle: "Pauses, daily boundary & activity" },
]

export const tabLabel = (tab: ReportTab) => REPORT_TABS.find((item) => item.id === tab)?.label ?? tab

/** Where an evidence link goes, and what Back should be called when you return. */
export type EvidenceJump = {
  dest: ReportTab
  targetId: string
  triggerId: string
  mode?: ComparisonMode
  /** Preselected index in Changes' measure menu; kept in React state only, never in history. */
  measureIndex?: number
}

export const REPORT_HEADING_ID = "view-heading"
export const OVERVIEW_TOTALS_ID = "overview-totals"
export const CHANGES_NOT_COMPARED_ID = "changes-insufficient"
export const FORECASTING_ID = "forecasting-research"
