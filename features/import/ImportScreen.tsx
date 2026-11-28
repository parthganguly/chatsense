"use client"

import { useEffect, useRef } from "react"
import { BrandMark } from "@/components/navigation/DesktopRail"
import {
  ONBOARDING_CANNOT_TELL,
  ONBOARDING_DEMO,
  ONBOARDING_EXPORT_STEPS,
  ONBOARDING_LEAD,
  ONBOARDING_PRIVACY,
  ONBOARDING_PROMISE,
  ONBOARDING_WHAT_YOU_SEE,
} from "./onboardingCopy"

export const IMPORT_HEADING_ID = "import-heading"

/**
 * Private arrival: what the app does, what it cannot say, and where the data
 * goes, before anything is chosen. The file picker itself lives at the app
 * root so a share or a "choose another file" action reaches the same input.
 */
export function ImportScreen({
  error,
  isLoading,
  loadingName,
  focusNonce,
  onChooseFile,
  onDemoImport,
  onCancel,
  onDismissError,
}: {
  error: string | null
  isLoading: boolean
  loadingName: string
  /** Bumped after Clear or Cancel; moves focus to the heading once per change. */
  focusNonce: number
  onChooseFile: () => void
  onDemoImport: () => void
  onCancel: () => void
  onDismissError: () => void
}) {
  const headingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (focusNonce > 0) headingRef.current?.focus()
  }, [focusNonce])

  return (
    <div className="import-shell">
      <header>
        <BrandMark />
      </header>

      <main id="main-content">
        <h1 id={IMPORT_HEADING_ID} ref={headingRef} className="serif-h1" tabIndex={-1}>
          {ONBOARDING_PROMISE}
        </h1>
        <p className="lead">{ONBOARDING_LEAD}</p>

        <section aria-label="Import actions">
          {isLoading ? (
            <div className="status-card" role="status">
              <div className="loading-row">
                <div className="spinner" aria-hidden="true" />
                <div className="loading-text">
                  <div className="strong">Reading export locally…</div>
                  <div className="folio-sub break-any">
                    <bdi>{loadingName || "Analyzing timestamps and senders in memory"}</bdi>
                  </div>
                </div>
              </div>
              <div className="status-actions">
                <button type="button" className="btn-pill" onClick={onCancel}>
                  Cancel
                </button>
              </div>
            </div>
          ) : null}

          <div role="alert" aria-live="assertive" aria-atomic="true">
            {error ? (
              <div className="error-banner">
                <div className="error-banner-head">
                  <strong>Could not read that export</strong>
                  <button type="button" className="btn-pill btn-compact" onClick={onDismissError}>
                    Dismiss
                  </button>
                </div>
                <p>{error}</p>
                <div className="error-actions">
                  <button type="button" className="btn-pill-ink" onClick={onChooseFile}>
                    Select another file
                  </button>
                  <button type="button" className="btn-pill" onClick={onDemoImport}>
                    {ONBOARDING_DEMO.button}
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          <div className="action-stack">
            <button type="button" className="btn-ink" disabled={isLoading} onClick={onChooseFile}>
              <span>Choose WhatsApp export</span>
              <small>ZIP or TXT</small>
            </button>
            <button type="button" className="btn-paper" disabled={isLoading} onClick={onDemoImport}>
              <span>{ONBOARDING_DEMO.button}</span>
              <small>Committed synthetic example</small>
            </button>
          </div>
          <p className="demo-note">{ONBOARDING_DEMO.note}</p>
        </section>

        <dl className="colophon">
          <div className="col-row">
            <dt>{ONBOARDING_WHAT_YOU_SEE.title}</dt>
            <dd>
              {ONBOARDING_WHAT_YOU_SEE.intro}
              <ul className="col-list">
                {ONBOARDING_WHAT_YOU_SEE.bullets.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
            </dd>
          </div>
          <div className="col-row">
            <dt>{ONBOARDING_CANNOT_TELL.title}</dt>
            <dd>
              {ONBOARDING_CANNOT_TELL.lines.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </dd>
          </div>
          <div className="col-row">
            <dt>{ONBOARDING_PRIVACY.title}</dt>
            <dd>
              {ONBOARDING_PRIVACY.lines.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </dd>
          </div>
        </dl>

        <details className="fold">
          <summary>{ONBOARDING_EXPORT_STEPS.title}</summary>
          <div className="fold-body">
            <ol className="steps-ol">
              {ONBOARDING_EXPORT_STEPS.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <p className="folio-sub">{ONBOARDING_EXPORT_STEPS.note}</p>
          </div>
        </details>

        <p className="import-footer folio-sub">No upload. No account. Patterns are observations, not proof of intent.</p>
      </main>
    </div>
  )
}
