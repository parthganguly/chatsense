import assert from "node:assert/strict"
import type { OngoingQuiet, RelationshipRead } from "@chatsense/core"
import {
  isElapsedTimeRankable,
  isElapsedTimeRead,
  elapsedRankNote,
} from "../features/overview/readModel"
import { calendarSpanDays, formatCalendarKey, formatDate, formatFollowUpFrequency, toCalendarKey } from "../utils/formatting"

// Presentation gates for the quiet figure and calendar-date formatting. The
// numbers come from the core; these tests pin only what is shown or withheld.

const quiet = (minutesSoFar: number, comparableCount: number, longerThanCount = comparableCount): OngoingQuiet => ({
  minutesSoFar,
  sinceIso: "2026-03-29T18:15:00.000Z",
  comparableCount,
  longerThanCount,
})

function testRankNeedsBothGates() {
  assert.equal(isElapsedTimeRankable(quiet(1440, 5)), true)
  assert.equal(isElapsedTimeRankable(quiet(1439, 10)), false, "under 24h is never ranked")
  assert.equal(isElapsedTimeRankable(quiet(5000, 4)), false, "fewer than five comparable pauses is never ranked")
  assert.equal(isElapsedTimeRankable(null), false)
  assert.equal(elapsedRankNote(quiet(60, 10)).kind, "under_day")
  assert.equal(elapsedRankNote(quiet(5000, 4)).kind, "too_few")
  assert.equal(elapsedRankNote(quiet(5000, 10)).kind, "ranked")
}

function testOngoingVariantRequiresRank() {
  const read = (ongoingQuiet: OngoingQuiet | null, state: RelationshipRead["state"] = "unusual_silence") =>
    ({ state, ongoingQuiet }) as RelationshipRead
  assert.equal(isElapsedTimeRead(read(quiet(5000, 10, 10))), true)
  assert.equal(isElapsedTimeRead(read(quiet(5000, 10, 7))), false, "below the 80% share it is a completed pause")
  assert.equal(isElapsedTimeRead(read(quiet(5000, 10, 10), "pattern_change")), false)
  assert.equal(isElapsedTimeRead(read(null)), false)
}

function testFollowUpUnits() {
  const label = (followUpCount: number, followUpRate: number | null, followUpRelevantTurnCount: number) =>
    formatFollowUpFrequency({ followUpCount, followUpRate, followUpRelevantTurnCount })
  assert.equal(label(4, 38, 8), "4 follow-up events · 38% of 8 eligible turns")
  assert.equal(label(1, 100, 1), "1 follow-up event · 100% of 1 eligible turn")
  assert.equal(label(0, 0, 8), "0 follow-up events · 0% of 8 eligible turns")
  assert.equal(label(0, null, 0), "0 follow-up events · Turn rate unavailable")
  assert.equal(label(2, null, 8), "2 follow-up events · Turn rate unavailable")
  assert.equal(formatFollowUpFrequency(undefined), "Follow-up data unavailable")
}

function testCalendarKeysDoNotShift() {
  // A bare date is a calendar date: it must not be read as UTC midnight.
  assert.equal(formatCalendarKey("2026-03-01"), "Mar 1")
  assert.equal(formatCalendarKey("2026-03-01", { includeYear: true }), "Mar 1, 2026")
  assert.equal(formatDate("2026-12-31"), "Dec 31, 2026")
  assert.equal(toCalendarKey("2026-03-09"), "2026-03-09")
  assert.equal(toCalendarKey(""), null)
  assert.equal(calendarSpanDays("2026-04-01T09:00:00", "2026-05-07T18:30:00"), 37)
  assert.equal(calendarSpanDays("2026-03-07T09:00:00", "2026-03-07T21:00:00"), 1)
}

testRankNeedsBothGates()
testOngoingVariantRequiresRank()
testFollowUpUnits()
testCalendarKeysDoNotShift()
console.log("Quiet presentation tests passed.")
