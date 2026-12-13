/**
 * Stage 7 onboarding copy for the import screen.
 *
 * Kept as plain data so tests/onboarding.ts can scan every string with the
 * shared forbidden-language patterns (explicit "does not prove ..." negations
 * excepted) and so the screen stays a pure renderer. The copy must describe
 * observable patterns only: no motive, emotion, advice, prediction, or
 * relationship-status claims.
 */

export const ONBOARDING_PROMISE = "Explore a WhatsApp export"

export const ONBOARDING_LEAD =
  "See counts by person, find pauses of a day or more and compare different periods."

export const ONBOARDING_WHAT_YOU_SEE = {
  title: "What you'll see",
  intro:
    "The report covers only the messages in the file.",
  bullets: [
    "Who sent the first message after a pause",
    "Dates and gaps between messages",
    "Changes between earlier and later periods",
    "Reply timing patterns for each person",
    "Counts and dates behind each comparison",
  ],
} as const

export const ONBOARDING_CANNOT_TELL = {
  title: "What this cannot tell you",
  lines: [
    "It shows patterns, not reasons. ChatSense uses timestamps, senders and counts of messages and words. It never reads minds or interprets message meaning.",
    "The file cannot tell you what happened after its last message.",
    "It does not suggest what to send, and it does not predict whether or when anyone replies.",
  ],
} as const

export const ONBOARDING_PRIVACY = {
  title: "Private by design",
  summary: "Runs offline on this device.",
  permission: "Import only chats you have permission to analyze.",
  lines: [
    "Analysis runs locally inside the app. There is no upload, no account, no server, and no tracking.",
    "Clear removes the report from this session. Your original file stays where you saved it.",
  ],
} as const

export const ONBOARDING_EXPORT_STEPS = {
  title: "How to export from WhatsApp",
  steps: [
    "Open the chat in WhatsApp",
    "Tap the menu (or More)",
    "Choose Export chat",
    "Pick Without media",
    "Save the .txt or ZIP file, then choose it here. On Android, you can also share it directly to ChatSense.",
  ],
  note: "ChatSense only needs the text file. Photos, audio and videos are unnecessary.",
} as const

export const ONBOARDING_DEMO = {
  button: "Try demo export",
  note: "Synthetic chat",
} as const
