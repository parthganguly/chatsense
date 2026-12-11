import path from "node:path"
import { expect, test, type Page } from "@playwright/test"

const fixture = path.join(process.cwd(), "tests/viewport/fixtures")
const screening = path.join(fixture, "issue-59/screening.txt")
const lastMessage = Date.parse("2026-11-29T12:11:00Z")
const day = 86_400_000
const absence = /(?:ongoing|open|current) quiet|quiet for at least|why this chat is quiet|so far|Older export/i

test.use({ locale: "en-US", timezoneId: "UTC" })

async function importExport(page: Page, now: number, file = screening) {
  await page.clock.setFixedTime(now)
  await page.goto("/")
  await page.locator("input[type=file]").setInputFiles(file)
  const panel = page.locator("#report-panel")
  await expect(panel).toBeVisible()
  return panel
}

for (const [label, offset] of [
  ["recent", 4 * day],
  ["a minute before the old threshold", 14 * day - 60_000],
  ["exactly at the old threshold", 14 * day],
  ["a minute after the old threshold", 14 * day + 60_000],
  ["older", 22 * day],
] as const) {
  test(`cutoff evidence stays bounded at export age: ${label}`, async ({ page }) => {
    const panel = await importExport(page, lastMessage + offset)
    await expect(panel.getByRole("heading", { name: "The export ends on Nov 29, 2026." })).toBeVisible()
    await expect(panel.getByText("This export includes no later messages.", { exact: false })).toBeVisible()
    await expect(panel.getByText(/last exported message: nov 29, 2026, 12:11 PM/i)).toBeVisible()
    await expect(panel.getByRole("button", { name: "File stops Nov 29" })).toBeVisible()
    await expect(panel).toContainText("9 of those first messages came from Rina")

    for (const screen of ["Overview", "Rhythm"]) {
      if (screen === "Rhythm") await page.getByRole("tab", { name: screen }).click()
      const figure = panel.getByRole("img", { name: /^Completed pauses and time since export cutoff/ })
      await expect(figure).toHaveAccessibleName(/15 completed day-plus pauses/)
      await expect(figure).toHaveAccessibleName(/cannot establish whether silence continued/)
      await expect(panel.getByText("Longest 24h+ pause: 2d")).toBeVisible()
      await expect(panel.getByText(/Typical \(median\) 24h\+ pause: 1\.9d · n=15/)).toBeVisible()
      await expect(panel).not.toContainText(absence)
    }
  })
}

test("a sparse five-week export withholds comparison and separates follow-up units", async ({ page }) => {
  const panel = await importExport(page, lastMessage + 11 * day)
  await expect(panel).toContainText("This export does not support a reliable comparison between periods.")
  await page.getByRole("tab", { name: "Changes" }).click()
  await expect(panel).toContainText("Requires 4 eligible windows; found 0.")
  await expect(panel.getByText("Below floor", { exact: true })).toHaveCount(5)
  for (const messages of [12, 14, 15]) {
    await expect(panel.getByText(new RegExp(`^${messages} msgs · 5 active days ·`)))
      .toHaveCount(messages === 15 ? 1 : 2)
  }
  await page.getByRole("button", { name: "Recent vs prior" }).click()
  await expect(panel).toContainText("Requires 2 eligible windows; found 0.")

  await page.getByRole("tab", { name: "People" }).click()
  await expect(panel.getByRole("article", { name: "Len" })).toContainText("4 follow-up events · 38% of 8 eligible turns")
  await expect(panel.getByRole("article", { name: "Rina" })).toContainText("0 follow-up events · 0% of 15 eligible turns")
})

test("a short export withholds comparison", async ({ page }) => {
  const panel = await importExport(page, Date.parse("2026-07-04T10:05:00Z"), path.join(fixture, "stage8a-v1/s8a-v1-c5-insufficient.txt"))
  await page.getByRole("tab", { name: "Changes" }).click()
  await expect(panel).toContainText("Requires 4 eligible windows; found 0.")
  await expect(panel).toContainText("The export may span too little time, or its windows may have too few messages or active days.")
})

test("single-event and unavailable follow-up rates remain distinct", async ({ page }) => {
  const panel = await importExport(page, Date.parse("2026-07-04T10:05:00Z"), path.join(process.cwd(), "fixtures/whatsapp/stage4_followup_15_min_boundary.txt"))
  await page.getByRole("tab", { name: "People" }).click()
  await expect(panel.getByRole("article", { name: "Asha" })).toContainText("1 follow-up event · 100% of 1 eligible turn")
  await expect(panel.getByRole("article", { name: "Ravi" })).toContainText("0 follow-up events · Turn rate unavailable")
})
