import { useRef } from "react"
import * as Dialog from "@radix-ui/react-dialog"
import { tabButtonId } from "./ChapterTabs"
import { REPORT_TABS, type ReportTab } from "./navigationTypes"

/**
 * "All sections": a modal sheet. Radix supplies the focus trap, Escape and
 * inert background; focus returns to the opening button on close unless the
 * choice moved the reader somewhere that takes focus itself.
 */
export function SectionsDialog({
  open,
  onOpenChange,
  activeTab,
  onSelect,
  onForecast,
  onReplace,
  onClear,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  activeTab: ReportTab
  onSelect: (tab: ReportTab) => void
  onForecast: () => void
  onReplace: () => void
  onClear: () => void
}) {
  const opener = useRef<HTMLElement | null>(null)
  const focusAfterClose = useRef<string | false | null>(null)
  const choose = (action: () => void, focusId: string | false = false) => {
    focusAfterClose.current = focusId
    action()
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="modal-backdrop" />
        <Dialog.Content
          className="modal-sheet"
          aria-describedby={undefined}
          onOpenAutoFocus={() => {
            opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            const target = focusAfterClose.current
            if (target === null) opener.current?.focus({ preventScroll: true })
            else if (target) document.getElementById(target)?.focus({ preventScroll: true })
            opener.current = null
            focusAfterClose.current = null
          }}
        >
          <div className="modal-head">
            <Dialog.Title className="modal-title">All sections</Dialog.Title>
            <Dialog.Close className="btn-pill" aria-label="Close dialog">
              Close
            </Dialog.Close>
          </div>
          <div className="sheet-section">
            <p className="sheet-label">Report sections</p>
            <div className="sheet-nav-list">
              {REPORT_TABS.map((tab) => (
                <button key={tab.id} type="button" className="sheet-nav-btn" aria-current={tab.id === activeTab ? "page" : undefined} onClick={() => {
                  if (tab.id === activeTab) onOpenChange(false)
                  else choose(() => onSelect(tab.id), tabButtonId(tab.id))
                }}>
                  <span>{tab.label}</span>
                  <span className="sheet-nav-sub">{tab.subtitle}</span>
                </button>
              ))}
              <button type="button" className="sheet-nav-btn" onClick={() => choose(onForecast)}>
                <span>Forecasting research gate</span>
                <span className="sheet-nav-sub">In Changes</span>
              </button>
            </div>
          </div>
          <div className="sheet-footer">
            <button type="button" className="btn-pill open-export" onClick={() => {
              // Keep the picker inside the activation gesture, including in WebView.
              onOpenChange(false)
              onReplace()
            }}>
              Replace export
            </button>
            <button type="button" className="btn-pill sheet-clear" onClick={() => choose(onClear)}>
              Clear chat and return to import
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
