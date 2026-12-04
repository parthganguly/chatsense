import {
  evaluateForecastingSteps,
  forecastingInputFromDynamics,
  type ForecastingResearchReport,
  type ForecastingContext,
  type RelationshipDynamics,
} from "@chatsense/core"
import { usesLegacyAndroidWebView } from "./analyzeInWorker"

export type ResearchState =
  | { status: "idle" | "running" | "unavailable" }
  | { status: "ready"; result: ForecastingResearchReport }

/** The report already contains all inputs. No text, File or import worker survives for this purpose. */
export function evaluateResearchInWorker(dynamics: RelationshipDynamics, signal: AbortSignal, context: ForecastingContext): Promise<ForecastingResearchReport> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason)
      return
    }

    let worker: Worker | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    const cleanup = () => {
      worker?.terminate()
      cancelAnimationFrame(frame)
      clearTimeout(timer)
      signal.removeEventListener("abort", onAbort)
    }
    const onAbort = () => {
      cleanup()
      reject(signal.reason)
    }
    const failed = () => {
      cleanup()
      reject(new Error("Local research evaluation unavailable."))
    }

    signal.addEventListener("abort", onAbort, { once: true })
    // Let the running state paint before projecting the input or starting a local evaluation.
    const frame = requestAnimationFrame(() => {
      timer = setTimeout(() => {
        try {
          const input = forecastingInputFromDynamics(dynamics, context)
          if (!usesLegacyAndroidWebView()) {
            try {
              worker = new Worker(new URL("./evaluateResearch.worker.ts", import.meta.url))
            } catch {
              // A runtime without worker construction can run the same deterministic steps.
            }
          }
          if (worker) {
            worker.onerror = (event) => {
              event.preventDefault()
              failed()
            }
            worker.onmessageerror = failed
            worker.onmessage = ({ data }: MessageEvent<ForecastingResearchReport>) => {
              cleanup()
              resolve(data)
            }
            worker.postMessage(input)
            return
          }

          const steps = evaluateForecastingSteps(input)
          const advance = () => {
            try {
              const result = steps.next()
              if (result.done) {
                cleanup()
                resolve(result.value)
              } else {
                timer = setTimeout(advance, 0)
              }
            } catch {
              failed()
            }
          }
          advance()
        } catch {
          failed()
        }
      }, 0)
    })
  })
}
