import { describeReport, getImportErrorMessage, type AnalysisRequest, type AnalysisResult } from "./analyzeImport"

self.onmessage = ({ data }: MessageEvent<AnalysisRequest>) => {
  let result: AnalysisResult
  try {
    result = { report: describeReport(data.text, data.referenceNowMs) }
  } catch (error) {
    result = { error: getImportErrorMessage(error) }
  }
  // The result contains summaries and counts. The worker discards raw messages.
  self.postMessage(result)
}
