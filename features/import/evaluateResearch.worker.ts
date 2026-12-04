import { evaluateForecastingInput, type ForecastingInput } from "@chatsense/core"

self.onmessage = ({ data }: MessageEvent<ForecastingInput>) => {
  self.postMessage(evaluateForecastingInput(data))
}
