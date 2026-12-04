import { Capacitor } from "@capacitor/core"
import { describeImport, IMPORT_FALLBACK_MESSAGE, type AnalysisRequest, type AnalysisResult, type ImportedDescription } from "./analyzeImport"
import { ImportError } from "./readWhatsAppExport"

export function usesLegacyAndroidWebView(): boolean {
  if (Capacitor.getPlatform() !== "android") return false
  const chromiumVersion = navigator.userAgent.match(/\bChrome\/(\d+)/)
  return chromiumVersion !== null && Number(chromiumVersion[1]) <= 83
}

export function analyzeInWorker(request: AnalysisRequest, signal: AbortSignal): Promise<ImportedDescription> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason)
      return
    }

    // The stock Android 11 WebView accepts direct imports but does not
    // reliably return their worker result. Keep its original analysis path.
    const analyzeOnCurrentThread = () => {
      if (signal.aborted) {
        reject(signal.reason)
        return
      }
      try {
        resolve(describeImport(request.text, request.referenceNowMs))
      } catch (error) {
        reject(error)
      }
    }
    if (usesLegacyAndroidWebView()) {
      analyzeOnCurrentThread()
      return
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
