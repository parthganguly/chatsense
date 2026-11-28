import { useRef, useState, type KeyboardEvent } from "react"
import { REPORT_TABS, type ReportTab } from "./navigationTypes"

export const REPORT_PANEL_ID = "report-panel"
export const tabButtonId = (tab: ReportTab) => `report-tab-${tab}`

/**
 * Chapter pills for phones and tablets (the desktop rail takes over from 880px).
 * Manual-activation tabs: one tab stop (roving tabindex); arrows, Home and End
 * move focus; Enter or Space (native button click) selects.
 */
export function ChapterTabs({ activeTab, onSelect }: { activeTab: ReportTab; onSelect: (tab: ReportTab) => void }) {
  const [focusedTab, setFocusedTab] = useState(activeTab)
  const [syncedActive, setSyncedActive] = useState(activeTab)
  const buttons = useRef<Partial<Record<ReportTab, HTMLButtonElement | null>>>({})

  // A selection made elsewhere (evidence jump, Back) takes the single tab stop with it.
  if (syncedActive !== activeTab) {
    setSyncedActive(activeTab)
    setFocusedTab(activeTab)
  }

  const moveFocus = (event: KeyboardEvent, index: number) => {
    const last = REPORT_TABS.length - 1
    const next =
      event.key === "ArrowRight" ? (index === last ? 0 : index + 1)
      : event.key === "ArrowLeft" ? (index === 0 ? last : index - 1)
      : event.key === "Home" ? 0
      : event.key === "End" ? last
      : null
    if (next === null) return
    event.preventDefault()
    setFocusedTab(REPORT_TABS[next].id)
    buttons.current[REPORT_TABS[next].id]?.focus()
  }

  return (
    <div className="chapter-bar" role="tablist" aria-label="Report sections">
      {REPORT_TABS.map(({ id, label }, index) => (
        <button
          key={id}
          ref={(element) => {
            buttons.current[id] = element
          }}
          id={tabButtonId(id)}
          type="button"
          role="tab"
          className="chap-btn"
          aria-selected={activeTab === id}
          aria-controls={REPORT_PANEL_ID}
          tabIndex={focusedTab === id ? 0 : -1}
          onClick={() => onSelect(id)}
          onFocus={() => setFocusedTab(id)}
          onKeyDown={(event) => moveFocus(event, index)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
