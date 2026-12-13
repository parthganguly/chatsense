import { readFileSync } from "node:fs"
import path from "node:path"
import { expect, test, type Page } from "@playwright/test"
import { NARRATIVE_HIGH_RISK_PATTERNS, NARRATIVE_SOFT_RISK_PATTERNS } from "../helpers/narrative-safety"

const fixture = path.join(process.cwd(), "tests/viewport/fixtures")
const reversal = readFileSync(path.join(fixture, "issue-61/window-reversal.txt"), "utf8").trim()
const screening = readFileSync(path.join(fixture, "issue-59/screening.txt"), "utf8")
test.use({ locale: "en-US", timezoneId: "UTC" })

async function load(page: Page, text: string) {
  await page.clock.setFixedTime(new Date("2026-04-30T18:00:00Z"))
  await page.goto("/")
  await page.locator("input[type=file]").setInputFiles({ name: "Synthetic.txt", mimeType: "text/plain", buffer: Buffer.from(text) })
  await expect(page.locator("#explore-people")).toBeVisible()
}

// Raw reference: each of four eligible weeks has ten Asha → Ravi switches,
// with gaps of 5, 5, 90 and 30 minutes respectively. No events in Apr 8–14.
test("one participant, opposite directions across windows, exact dates and support", async ({ page }) => {
  await load(page, reversal)
  await expect(page.locator(".read-summary").first()).toContainText("Some dates inside these ranges were excluded")
  await page.locator("#btn-read-details").click()
  const menu = page.getByLabel("Choose a measure")
  await expect(menu.locator("option:checked")).toHaveText("Ravi · Median reply timing")
  const results = page.locator(".measure-results")
  const longer = results.locator(".period-pair").first()
  const recent = results.locator(".period-pair").last()
  await expect(longer).toContainText("Slower")
  await expect(longer).toContainText("Apr 1–Apr 7, 2026 + Apr 15–Apr 21, 2026")
  await expect(longer.locator(".period-measure strong")).toHaveText(["5m", "1h"])
  await expect(longer.locator(".period-base")).toHaveText(["20 sender switches", "20 sender switches"])
  await expect(recent).toContainText("Faster")
  await expect(recent).toContainText("Apr 29–Apr 30, 2026 (partial)")
  await expect(recent.locator(".period-measure strong")).toHaveText(["1.5h", "30m"])
  await expect(recent.locator(".period-base")).toHaveText(["10 sender switches", "10 sender switches"])
  await expect(page.locator("#report-panel")).not.toContainText("The same kind of shift")
  await menu.selectOption({ label: "Asha · Median reply timing" })
  await expect(longer).toContainText("No notable shift")
  await expect(recent).toContainText("Slower")
  await menu.selectOption({ label: "Ravi · Reconnection share" })
  await expect(longer).toContainText("Too few events")
  await expect(longer).toContainText("At least 2 restarts needed in each period")
  await expect(longer.locator(".period-measure strong")).toHaveText(["Withheld", "Withheld"])
  await menu.selectOption({ label: "Messages per active day" })
  await expect(longer).toContainText("40 messages on 4 active days")
  await expect(recent).toContainText("20 messages on 2 active days")
  for (const { pattern } of [...NARRATIVE_HIGH_RISK_PATTERNS, ...NARRATIVE_SOFT_RISK_PATTERNS]) {
    expect(await page.locator(".measure-comparison").innerText()).not.toMatch(pattern)
  }
  expect(await page.evaluate(() => JSON.stringify(history.state))).not.toMatch(/Asha|Ravi|Synthetic.txt/)
  await page.goBack()
  await expect(page.locator("#btn-read-details")).toBeFocused()
  await page.locator("#btn-read-details").click()
  await expect(menu.locator("option:checked")).toHaveText("Ravi · Median reply timing")
})

test("a short comparison can qualify on its own and the evidence jump follows it", async ({ page }) => {
  await load(page, reversal.split("\n").slice(-40).join("\n"))
  await page.locator("#btn-read-details").click()
  await expect(page.locator("#mode-recentPrior")).toHaveAttribute("aria-pressed", "true")
  await expect(page.locator(".period-pair").first()).toContainText("Requires 4 eligible windows; found 2.")
  await expect(page.locator(".period-pair").last()).toContainText("10 sender switches")
  await page.goBack()
  await page.locator("#see-withheld").click()
  await expect(page.locator("#changes-insufficient")).toBeFocused()
  await expect(page.locator("#mode-recentPrior")).toHaveAttribute("aria-pressed", "true")
})

test("group participation and limits are reachable before the automatic read", async ({ page }) => {
  await load(page, screening)
  const people = page.locator("#explore-people")
  await expect(people).toBeInViewport({ ratio: 1 })
  for (const label of ["67 messages", "Len 26", "Rina 23", "Dev 18"]) await expect(people).toContainText(label)
  await expect(page.locator("#explore-changes")).toContainText("0 of 5 windows eligible")
  await expect(page.locator("#explore-pauses")).toContainText("15 completed pauses")
  for (const [link, target] of [["people", "people-shares"], ["changes", "view-heading"], ["pauses", "recorded-pauses"]]) {
    const opener = page.locator(`#explore-${link}`)
    await opener.click()
    await expect(page.locator(`#${target}`)).toBeFocused()
    if (link === "changes") await expect(page.locator("#compare-measure")).toHaveCount(0)
    await page.goBack()
    await expect(opener).toBeFocused()
  }
})

test("group fallback and chronological switches respect the recorded order", async ({ page }) => {
  await load(page, [
    "04/30/26, 09:00 - Asha: First",
    "04/30/26, 09:02 - Ravi: Second",
    "04/30/26, 09:04 - Dev: Third",
  ].join("\n"))
  await expect(page.getByRole("heading", { name: "Group participation" })).toBeVisible()
  await expect(page.locator("#report-panel")).not.toContainText("too short or too sparse")
  await page.locator("#explore-people").click()
  const rows = page.locator(".folio-card").filter({ hasText: "Asha → Ravi" })
  await expect(rows.locator(".folio-row-main")).toHaveText(["Asha → Ravi", "Ravi → Dev"])
  await expect(rows.locator(".folio-row-val")).toHaveText(["1 of 2 (50%)", "1 of 2 (50%)"])
})
