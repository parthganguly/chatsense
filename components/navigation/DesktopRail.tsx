import { formatNumber } from "@/utils/formatting"
import { REPORT_TABS, type ReportTab } from "./navigationTypes"

export function BrandMark() {
  return (
    <div className="brand-mark">
      <span className="mark-dots" aria-hidden="true">
        <span className="mark-dot-a" />
        <span className="mark-dot-b" />
      </span>
      <span className="brand-name">ChatSense</span>
    </div>
  )
}

/** Persistent left rail from 880px: brand, source summary, sections, Clear. */
export function DesktopRail({
  sourceName,
  messageCount,
  participantCount,
  span,
  activeTab,
  onSelect,
  onForecast,
  onReplace,
  onClear,
}: {
  sourceName: string
  messageCount: number
  participantCount: number
  span: string
  activeTab: ReportTab
  onSelect: (tab: ReportTab) => void
  onForecast: () => void
  onReplace: () => void
  onClear: () => void
}) {
  return (
    <aside className="desktop-rail" aria-label="Report navigation">
      <BrandMark />
      <div className="rail-source">
        <div className="rail-source-name" title={sourceName}>
          <bdi>{sourceName}</bdi>
        </div>
        <div className="tnum">
          {formatNumber(messageCount)} messages · {formatNumber(participantCount)} people
        </div>
        <div className="tnum muted">{span}</div>
      </div>
      <nav className="rail-nav" aria-label="Sections">
        {REPORT_TABS.map((tab) => (
          <button key={tab.id} type="button" className="rail-link" aria-current={tab.id === activeTab ? "page" : undefined} onClick={() => onSelect(tab.id)}>
            <span>{tab.label}</span>
          </button>
        ))}
        <button type="button" className="rail-link rail-sub" onClick={onForecast}>
          <span>Forecasting research gate</span>
        </button>
      </nav>
      <div className="rail-footer">
        <button type="button" className="btn-pill open-export" onClick={onReplace}>
          Replace export
        </button>
        <button type="button" className="btn-pill rail-clear" aria-label="Clear chat and return to import" onClick={onClear}>
          Clear chat
        </button>
      </div>
    </aside>
  )
}
