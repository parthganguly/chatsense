import { readFileSync } from "node:fs"
import path from "node:path"
import { expect, test, type Page } from "@playwright/test"

const file = (name: string) => readFileSync(path.join(process.cwd(), "tests/viewport/fixtures", name), "utf8")
const april = file("issue-61/window-reversal.txt")
// Swap eight of ten 90-minute gaps with eight of ten 30-minute gaps.
// Daily endpoints, ordering and the pooled median stay fixed.
const twin = april.replace(/^(22|23|29|30)(\/04\/26, )(\d\d)(:30 - Ravi:)/gm,
  (match, day, date, hour, rest) => {
    if (Number(hour) >= 17) return match
    return day + date + String(Number(hour) + (Number(day) < 29 ? -1 : 1)).padStart(2, "0") + rest
  },
)
test.use({ locale: "en-US", timezoneId: "UTC" })

async function open(page: Page, text: string, now = "2026-04-30T18:00:00Z") {
  await page.clock.setFixedTime(new Date(now))
  await page.goto("/")
  await page.locator("input[type=file]").setInputFiles({ name: "Same.txt", mimeType: "text/plain", buffer: Buffer.from(text) })
  await expect(page.locator("#explore-people")).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
}

const person = (page: Page, name: string) => page.locator(".scope-preview-row").filter({ hasText: name })

test("same pooled result, opposite recent medians are visible before the automatic read", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 592 })
  let summary: string | undefined
  for (const [input, ravi, asha] of [
    [april, "1.5h → 30m", "30m → 1.5h"],
    [twin, "30m → 1.5h", "1.5h → 30m"],
  ]) {
    await open(page, input)
    const prior = await page.locator(".read-summary").first().innerText()
    if (summary !== undefined) expect(prior).toEqual(summary)
    summary = prior
    const r = person(page, "Ravi")
    const a = person(page, "Asha")
    await expect(r.locator(".scope-val")).toHaveText(["5m → 1h", ravi])
    await expect(a.locator(".scope-val")).toHaveText(["1.9h → 1.5h", asha])
    await expect(a.locator(".scope-meta").first()).toHaveText("n=19, 20")
    await expect(r.locator(".scope-meta").last()).toContainText(input === april ? "Faster" : "Slower")
    for (const row of [a, r]) {
      await expect(row).toBeInViewport({ ratio: 1 })
      await expect(row.locator(".scope-meta").last()).toContainText("n=10, 10")
      await expect(row).toHaveAccessibleName(/Early to late.*Prior to recent/i)
    }
    expect(await page.evaluate(() => document.querySelector(".scope-preview")!.getBoundingClientRect().bottom
      <= document.querySelector(".read-h1")!.getBoundingClientRect().top)).toBe(true)
    await page.getByRole("button", { name: "Clear chat and return to import" }).click()
  }
})

test("either person opens their own detail, keeping the other period control and the return target", async ({ page }) => {
  await open(page, file("stage8a-v1/s8a-v1-c1-pattern-change.txt"), "2026-05-07T19:30:00Z")
  const a = person(page, "Asha")
  const r = person(page, "Ravi")
  await expect(a.locator(".scope-meta").first()).toContainText("Faster")
  await expect(r.locator(".scope-meta").first()).toContainText("Slower")
  await a.focus()
  await page.keyboard.press("Enter")
  const menu = page.locator("#compare-measure option:checked")
  await expect(menu).toHaveText("Asha · Median reply timing")
  await expect(page.locator(".period-pair").last().locator(".period-measure strong")).toHaveText(["30m", "30m"])
  await page.locator("#mode-recentPrior").click()
  await page.getByRole("tab", { name: "Overview" }).click()
  await r.click()
  await expect(menu).toHaveText("Ravi · Median reply timing")
  await expect(page.locator("#mode-recentPrior")).toHaveAttribute("aria-pressed", "true")
  await expect(page.locator(".period-pair").last().locator(".period-measure strong")).toHaveText(["1.5h", "1.5h"])
  await page.goBack()
  await expect(r).toBeFocused()
  expect(await page.evaluate(() => JSON.stringify(history.state))).not.toMatch(/Ravi|Asha|Same.txt/)
})

test("a short input cannot borrow the longer comparison, even with large text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await open(page, april.trim().split("\n").slice(-40).join("\n"))
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%" })
  const r = person(page, "Ravi")
  await expect(r.locator(".scope-val")).toHaveText(["Unavailable", "1.5h → 30m"])
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  // A page can have no horizontal overflow while splitting the unit from its number.
  const cell = r.locator(".scope-cell").last()
  await expect(cell.locator(".scope-cell-label")).toBeVisible()
  expect(await cell.evaluate((node) => node.getBoundingClientRect().width)).toBeGreaterThan(190)
  await r.click()
  await expect(page.locator("#mode-recentPrior")).toHaveAttribute("aria-pressed", "true")
  await expect(page.locator("#compare-measure option:checked")).toHaveText("Ravi · Median reply timing")
})

test("three qualifying windows allow a recent comparison without a four-window result", async ({ page }) => {
  await open(page, april.trim().split("\n").slice(20).join("\n"))
  await expect(page.locator("#explore-changes")).toContainText("3 of")
  const r = person(page, "Ravi")
  await expect(r.locator(".scope-val")).toHaveText(["Unavailable", "1.5h → 30m"])
  await r.click()
  await expect(page.locator("#mode-recentPrior")).toHaveAttribute("aria-pressed", "true")
  await expect(page.locator(".period-pair").first()).toContainText("found 3")
})

test("a chat-wide 29.63% rate change rounds to the 30% threshold", async ({ page }) => {
  const input = [1, 2, 8, 9, 15, 16].flatMap((day) =>
    Array.from({ length: day < 15 ? 27 : 35 }, (_, i) =>
      `${String(day).padStart(2, "0")}/04/26, 09:${String(i).padStart(2, "0")} - ${i % 2 ? "Ravi" : "Asha"}: Test`,
    ),
  )
  await open(page, input.join("\n"), "2026-04-16T12:00:00Z")
  const row = page.locator(".scope-preview-row")
  await expect(row).toHaveCount(1)
  await expect(row.locator(".scope-row-name")).toHaveText("This chat")
  await expect(row.locator(".scope-val")).toHaveText(["Unavailable", "27/day → 35/day"])
  await expect(row.locator(".scope-meta").last()).toContainText("Increased")
  await row.click()
  await expect(page.locator("#compare-measure option:checked")).toHaveText("Messages per active day")
  await expect(page.locator(".period-pair").last().locator(".period-base")).toHaveText(["54 messages on 2 active days", "70 messages on 2 active days"])
  await expect(page.locator(".comparison-rule-line")).toContainText("rounds the percentage change")
})
