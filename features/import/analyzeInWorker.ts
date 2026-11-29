import { analyzeReport, IMPORT_FALLBACK_MESSAGE, type AnalysisRequest, type AnalysisResult, type ReportAnalysis } from "./analyzeImport"
import { ImportError } from "./readWhatsAppExport"

export function analyzeInWorker(request: AnalysisRequest, signal: AbortSignal): Promise<ReportAnalysis> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason)
      return
    }

    // Some older Android WebViews can load the app but fail to load its
    // bundled worker. Keep their existing import path available.
    const analyzeOnCurrentThread = () => {
      if (signal.aborted) {
        reject(signal.reason)
        return
      }
      try {
        resolve(analyzeReport(request.text, request.referenceNowMs))
      } catch (error) {
        reject(error)
      }
    }
    let worker: Worker
    try {
      worker = new Worker(new URL("./analyzeExport.worker.ts", import.meta.url))
    } catch {
      analyzeOnCurrentThread()
      return
    }
    const cleanup = () => {
      worker.terminate()
      signal.removeEventListener("abort", onAbort)
    }
    const onAbort = () => {
      cleanup()
      reject(signal.reason)
    }
    worker.onerror = (event) => {
      event.preventDefault()
      cleanup()
      analyzeOnCurrentThread()
    }
    worker.onmessageerror = () => {
      cleanup()
      reject(new ImportError(IMPORT_FALLBACK_MESSAGE))
    }
    signal.addEventListener("abort", onAbort, { once: true })
    worker.onmessage = ({ data }: MessageEvent<AnalysisResult>) => {
      cleanup()
      if ("error" in data) reject(new ImportError(data.error))
      else resolve(data.report)
    }
    try {
      worker.postMessage(request)
    } catch (error) {
      cleanup()
      reject(error)
    }
  })
}
