"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { AppHeader } from "@/components/navigation/AppHeader"
import { ChapterTabs, REPORT_PANEL_ID, tabButtonId } from "@/components/navigation/ChapterTabs"
import { DesktopRail } from "@/components/navigation/DesktopRail"
import {
  FORECASTING_ID,
  REPORT_HEADING_ID,
  REPORT_TABS,
  tabLabel,
  type EvidenceJump,
  type ReportTab,
} from "@/components/navigation/navigationTypes"
import { SectionsDialog } from "@/components/navigation/SectionsDialog"
import { useReportNavigation } from "@/components/navigation/useReportNavigation"
import { ChangesScreen } from "@/features/changes/ChangesScreen"
import { ImportScreen } from "@/features/import/ImportScreen"
import { ImportError, WHATSAPP_EXPORT_ACCEPT } from "@/features/import/readWhatsAppExport"
import { useChatImport } from "@/features/import/useChatImport"
import { OverviewScreen } from "@/features/overview/OverviewScreen"
import { PeopleScreen } from "@/features/people/PeopleScreen"
import { RhythmScreen } from "@/features/rhythm/RhythmScreen"
import { sharedFileErrorMessage, subscribeToSharedFileBridge } from "@/platform/android/sharedFileBridge"
import { formatDate, formatDateRange } from "@/utils/formatting"

const focusSoon = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.focus({ preventScroll: true }))

export default function ChatSenseApp() {
  const nav = useReportNavigation()
  const [selectedMeasure, setSelectedMeasure] = useState<number | null>(null)
  const [selectedDay, setSelectedDay] = useState<string | null>(null)
  const [importFocus, setImportFocus] = useState(0)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Must stay stable: the import actions and bridge subscription depend on it.
  const { reset } = nav
  const handleImported = useCallback(() => {
    reset(true)
    setSelectedMeasure(null)
    setSelectedDay(null)
  }, [reset])
  const { analysis, relationshipRead, clock, research, requestResearch, cancelResearch, error, importFile, importFromSource, importDemo, isLoading, loadingName, messageCount, setError, cancel, clear, sourceName } =
    useChatImport(handleImported)

  // The shared-file listener lives at the root for the app's whole lifetime, so a
  // share is received whether a report is open or not.
  useEffect(() => {
    return subscribeToSharedFileBridge({
      onFile: (name, read) => importFromSource(name, async () => {
        try {
          return await read()
        } catch (error) {
          throw new ImportError(sharedFileErrorMessage(error instanceof Error ? { code: error.message } : {}))
        }
      }),
      onError: setError,
    })
  }, [importFromSource, setError])

  // A replacement can start while the reader is several screens down.
  // Wait for the section sheet to restore its scroll position before focusing.
  useEffect(() => {
    if (nav.view.sheet || (!error && !isLoading)) return
    const action = document.querySelector<HTMLButtonElement>(
      error ? ".error-banner-head button" : ".status-card button",
    )
    action?.focus({ preventScroll: true })
    action?.scrollIntoView({ block: "center" })
  }, [error, isLoading, nav.view.sheet])

  const openPicker = () => fileInputRef.current?.click()
  const fileInput = (
    <input
      ref={fileInputRef}
      type="file"
      accept={WHATSAPP_EXPORT_ACCEPT}
      hidden
      tabIndex={-1}
      aria-hidden="true"
      onChange={(event) => {
        const input = event.target
        const file = input.files?.[0]
        // Clear after taking the file so choosing the same file again fires onChange.
        input.value = ""
        if (file) void importFile(file)
      }}
    />
  )

  const clearChat = () => {
    reset(false)
    clear()
    setSelectedMeasure(null)
    setSelectedDay(null)
    setImportFocus((count) => count + 1)
  }

  const cancelImport = () => {
    cancel()
    // The Cancel button is about to unmount; keep focus somewhere meaningful.
    if (analysis) focusSoon(REPORT_HEADING_ID)
    else setImportFocus((count) => count + 1)
  }

  if (!analysis || !relationshipRead || !clock) {
    return (
      <>
        {fileInput}
        <ImportScreen
          error={error}
          isLoading={isLoading}
          loadingName={loadingName}
          focusNonce={importFocus}
          onChooseFile={openPicker}
          onDemoImport={importDemo}
          onCancel={cancelImport}
          onDismissError={() => {
            setError(null)
            setImportFocus((count) => count + 1)
          }}
        />
      </>
    )
  }

  const { view } = nav
  const { overview } = analysis
  const stopDate = formatDate(overview.endedAt, { includeYear: false })
  const backLabel = view.depth > 0 ? view.backLabel : null
  const nextTab = REPORT_TABS[(REPORT_TABS.findIndex((tab) => tab.id === view.dest) + 1) % REPORT_TABS.length]
  const selectTab = (tab: ReportTab) => {
    if (tab !== view.dest) nav.go(tab)
  }
  const jump = (target: EvidenceJump) => {
    if (typeof target.measureIndex === "number") setSelectedMeasure(target.measureIndex)
    else if (target.triggerId === "btn-read-details" && target.dest === "changes") setSelectedMeasure(null)
    nav.go(target.dest, { targetId: target.targetId, triggerId: target.triggerId, mode: target.mode })
  }
  const goForecast = () => nav.go("changes", { targetId: FORECASTING_ID })
  const selectDay = (day: string, focusId: string) => {
    setSelectedDay(day)
    focusSoon(focusId)
  }

  return (
    <>
      {fileInput}
      <div className="report-layout">
        <AppHeader
          sourceName={sourceName}
          messageCount={messageCount}
          stopDate={stopDate}
          title={tabLabel(view.dest)}
          backLabel={backLabel}
          onBack={nav.back}
          onOpenSections={() => nav.openSheet("btn-open-sections-top")}
          onClear={clearChat}
        />
        <DesktopRail
          sourceName={sourceName}
          messageCount={messageCount}
          participantCount={overview.participantCount}
          span={formatDateRange(overview.startedAt, overview.endedAt, { includeYear: true })}
          activeTab={view.dest}
          onSelect={selectTab}
          onForecast={goForecast}
          onReplace={openPicker}
          onClear={clearChat}
        />

        <main id="main-content" className="report-main">
          {isLoading ? (
            <div className="status-card" role="status">
              <div className="loading-row">
                <div className="spinner" aria-hidden="true" />
                <div className="loading-text">
                  <div className="strong">Opening new export locally…</div>
                  <div className="folio-sub break-any">
                    <bdi>{loadingName}</bdi>
                  </div>
                </div>
                <button type="button" className="btn-pill" onClick={cancelImport}>
                  Cancel
                </button>
              </div>
            </div>
          ) : null}

          <div id="report-error-alert" role="alert" aria-live="assertive" aria-atomic="true">
            {error ? (
              <div className="error-banner">
                <div className="error-banner-head">
                  <strong>Incoming export could not be opened</strong>
                  <button
                    type="button"
                    className="btn-pill btn-compact"
                    aria-label="Dismiss import error"
                    onClick={() => {
                      setError(null)
                      focusSoon(REPORT_HEADING_ID)
                    }}
                  >
                    Dismiss
                  </button>
                </div>
                <p>{error}</p>
                <p className="folio-sub kept-note">
                  Your current report for <bdi>{sourceName}</bdi> has been kept intact.
                </p>
                <div className="error-actions">
                  <button type="button" className="btn-pill-ink" onClick={openPicker}>
                    Choose another file
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          <ChapterTabs activeTab={view.dest} onSelect={selectTab} />

          <div id={REPORT_PANEL_ID} role="tabpanel" aria-labelledby={tabButtonId(view.dest)} tabIndex={0}>
            {view.dest === "overview" && <OverviewScreen analysis={analysis} relationshipRead={relationshipRead} clock={clock} onJump={jump} />}
            {view.dest === "changes" && <ChangesScreen
              analysis={analysis}
              mode={view.mode}
              selectedIndex={selectedMeasure}
              onSelect={setSelectedMeasure}
              onModeChange={nav.setMode}
              research={research}
              onRequestResearch={requestResearch}
              onCancelResearch={cancelResearch}
              importing={isLoading}
            />}
            {view.dest === "people" && <PeopleScreen analysis={analysis} />}
            {view.dest === "rhythm" && (
              <RhythmScreen analysis={analysis} relationshipRead={relationshipRead} clock={clock} selectedDay={selectedDay} onSelectDay={selectDay} />
            )}
          </div>

          <nav className="end-nav" aria-label="Continue reading">
            <button type="button" id="btn-open-sections-end" className="btn-pill" aria-haspopup="dialog" onClick={() => nav.openSheet("btn-open-sections-end")}>
              All sections
            </button>
            <button type="button" className="btn-pill-ink" onClick={() => nav.go(nextTab.id)}>
              Next: {nextTab.label} →
            </button>
          </nav>
        </main>
      </div>

      <SectionsDialog
        open={view.sheet}
        onOpenChange={(open) => {
          if (!open) nav.back()
        }}
        activeTab={view.dest}
        onSelect={selectTab}
        onForecast={goForecast}
        onReplace={openPicker}
        onClear={clearChat}
      />
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {nav.announcement}
      </div>
    </>
  )
}
