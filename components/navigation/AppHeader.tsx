"use client"

import { useLayoutEffect, useRef } from "react"
import { formatNumber } from "@/utils/formatting"

/**
 * Sticky top folio bar for phones and tablets. It carries the source, message
 * count and the date the file stops, the current section, Back (when there is
 * somewhere to go back to), the section switcher and Clear. No bottom bar: at
 * 200% text a bottom bar would starve the reading area.
 */
export function AppHeader({
  sourceName,
  messageCount,
  stopDate,
  title,
  backLabel,
  onBack,
  onOpenSections,
  onClear,
}: {
  sourceName: string
  messageCount: number
  stopDate: string
  title: string
  backLabel: string | null
  onBack: () => void
  onOpenSections: () => void
  onClear: () => void
}) {
  const headerRef = useRef<HTMLElement>(null)

  // Publish the sticky header's real height so deep evidence jumps and
  // keyboard focus clear the bar cleanly at 390px and at 200% large text.
  useLayoutEffect(() => {
    const root = document.documentElement
    const header = headerRef.current
    if (!header) return

    const syncOffset = () => {
      const height = Math.ceil(header.getBoundingClientRect().height)
      root.style.setProperty("--report-sticky-offset", height > 0 ? `${height + 8}px` : "0px")
    }

    syncOffset()
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(syncOffset) : null
    observer?.observe(header)
    window.addEventListener("resize", syncOffset)

    return () => {
      observer?.disconnect()
      window.removeEventListener("resize", syncOffset)
      root.style.setProperty("--report-sticky-offset", "0px")
    }
  }, [backLabel, title])

  return (
    <header ref={headerRef} className="topbar">
      <div className="topbar-left">
        {backLabel ? (
          <button type="button" className="btn-pill-ink topbar-btn" onClick={onBack}>
            ← {backLabel}
          </button>
        ) : null}
        <div className="topbar-meta">
          <p className="kicker-loc" title={sourceName}>
            <bdi>{sourceName}</bdi> · <span className="tnum">{formatNumber(messageCount)} msgs</span> · stops {stopDate}
          </p>
          <p className="top-title">{title}</p>
        </div>
      </div>
      <div className="topbar-actions">
        <button type="button" id="btn-open-sections-top" className="btn-pill topbar-btn" aria-haspopup="dialog" onClick={onOpenSections}>
          All sections
        </button>
        <button type="button" className="btn-pill topbar-btn" aria-label="Clear chat and return to import" onClick={onClear}>
          Clear
        </button>
      </div>
    </header>
  )
}
