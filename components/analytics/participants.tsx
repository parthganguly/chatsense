import type { CSSProperties } from "react"

/**
 * Participant identity is never color alone: every person carries a color, a
 * geometric mark and their written name. Five colors cycle against three marks,
 * so the first fifteen participants get a distinct color+mark pair; beyond that
 * the name label is what tells people apart.
 */
export type ParticipantTone = {
  color: string
  soft: string
  shape: "circle" | "square" | "diamond"
}

const COLORS = [
  { color: "var(--p0)", soft: "var(--p0-soft)" },
  { color: "var(--p1)", soft: "var(--p1-soft)" },
  { color: "var(--p2)", soft: "var(--p2-soft)" },
  { color: "var(--p3)", soft: "var(--p3-soft)" },
  { color: "var(--p4)", soft: "var(--p4-soft)" },
]
const SHAPES: ParticipantTone["shape"][] = ["circle", "square", "diamond"]

export function toneAt(index: number): ParticipantTone {
  return { ...COLORS[index % COLORS.length], shape: SHAPES[index % SHAPES.length] }
}

export type ToneMap = Map<string, ParticipantTone>

export function buildToneMap(senders: string[]): ToneMap {
  return new Map(senders.map((sender, index) => [sender, toneAt(index)]))
}

export function toneFor(map: ToneMap, sender: string | null | undefined, fallbackIndex = 0): ParticipantTone {
  return (sender ? map.get(sender) : undefined) ?? toneAt(fallbackIndex)
}

/** The tone of the one participant a sentence names, or null if it names none or several. */
export function matchSentenceTone(sentence: string, map: ToneMap): ParticipantTone | null {
  const matched: ParticipantTone[] = []
  for (const [sender, tone] of map) {
    if (sender && sentence.includes(sender)) matched.push(tone)
  }
  return matched.length === 1 ? matched[0] : null
}

export function ParticipantMark({ tone, className = "" }: { tone: ParticipantTone | null; className?: string }) {
  const shapeClass = tone?.shape === "square" ? " shape-sq" : tone?.shape === "diamond" ? " shape-dia" : ""
  const style: CSSProperties = tone ? { background: tone.color } : {}
  return <span className={`ev-mark${shapeClass} ${className}`.trim()} style={style} aria-hidden="true" />
}

/** A person's name, isolated for mixed-direction text and allowed to break anywhere. */
export function Name({ children }: { children: string }) {
  return <bdi>{children}</bdi>
}
