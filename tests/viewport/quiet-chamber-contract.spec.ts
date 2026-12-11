import { readFileSync } from "node:fs"
import path from "node:path"
import { expect, test } from "@playwright/test"

const fixtureDir = path.join(process.cwd(), "tests/viewport/fixtures/stage8a-v1")
const fixtureId = "s8a-v1-c1-pattern-change"
const referenceClock = (
  JSON.parse(readFileSync(path.join(fixtureDir, "cards.json"), "utf8")) as { id: string; frozenNowMs: number }[]
).find(({ id }) => id === fixtureId)!.frozenNowMs

test.use({ locale: "en-US", timezoneId: "UTC" })

test("the section sheet returns keyboard focus to each of its openers", async ({ page }) => {
  await page.goto("/")
  await page.getByRole("button", { name: "Try demo export" }).click()
  for (const id of ["btn-open-sections-top", "btn-open-sections-end"]) {
    const opener = page.locator(`#${id}`)
    await opener.focus()
    await page.keyboard.press("Enter")
    await expect(page.getByRole("dialog", { name: "All sections" })).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(opener).toBeFocused()
  }
})

test("history Back closes the section sheet before leaving a chapter", async ({ page }) => {
  await page.goto("/")
  await page.getByRole("button", { name: "Try demo export" }).click()
  await page.getByRole("tab", { name: "Rhythm", exact: true }).click()
  const opener = page.locator("#btn-open-sections-top")
  await opener.click()
  const sheet = page.getByRole("dialog", { name: "All sections" })
  await expect(sheet).toBeVisible()
  await page.goBack()
  await expect(sheet).toHaveCount(0)
  await expect(opener).toBeFocused()
  await expect(page.getByRole("tab", { name: "Rhythm", exact: true })).toHaveAttribute("aria-selected", "true")

  await opener.click()
  await sheet.getByRole("button", { name: /^People/ }).click()
  await expect(sheet).toHaveCount(0)
  await expect(page.getByRole("tab", { name: "People", exact: true })).toBeFocused()
  await page.goBack()
  await expect(sheet).toHaveCount(0)
  await expect(opener).toBeFocused()
  await expect(page.getByRole("tab", { name: "Rhythm", exact: true })).toHaveAttribute("aria-selected", "true")
})

test("an evidence trip distinguishes a recorded zero from dates beyond the export", async ({ page, baseURL }) => {
  const remoteRequests: string[] = []
  const localOrigin = new URL(baseURL!).origin
  page.on("request", (request) => {
    const url = new URL(request.url())
    if ((url.protocol === "http:" || url.protocol === "https:") && url.origin !== localOrigin) {
      remoteRequests.push(url.origin)
    }
  })
  await page.clock.setFixedTime(referenceClock)
  await page.goto("/")
  await page.locator('input[type="file"]').setInputFiles(path.join(fixtureDir, fixtureId + ".txt"))

  const cutoff = page.getByRole("button", { name: /file stops may 7/i })
  await expect(cutoff).toBeVisible({ timeout: 8_000 })
  await cutoff.click()
  const inspector = page.locator("#daily-inspector")
  await expect(inspector).toBeFocused()
  await expect.poll(async () => {
    const [panel, header] = await Promise.all([inspector.boundingBox(), page.locator(".topbar").boundingBox()])
    return panel && header ? Math.round(panel.y - header.y - header.height) : -Infinity
  }).toBeGreaterThanOrEqual(0)
  await expect(page.getByText(/elapsed time is under 24h, the minimum for comparison with completed day-plus pauses/i)).toBeAttached()
  await expect(page.getByText(/10 messages recorded on this date/i)).toBeVisible()
  await expect(page.getByRole("button", { name: /next recorded date/i })).toBeDisabled()

  await page.getByRole("button", { name: /apr 10.*0 messages recorded/i }).click()
  await expect(page.getByText(/0 messages recorded on this date/i)).toBeVisible()
  await page.goBack()
  await expect(cutoff).toBeFocused()
  expect(remoteRequests).toEqual([])
  expect(await page.evaluate(async () => ({
    local: localStorage.length,
    session: sessionStorage.length,
    databases: (await indexedDB.databases()).length,
    cookies: document.cookie,
  }))).toEqual({ local: 0, session: 0, databases: 0, cookies: "" })
})

test.describe("device-local calendar dates", () => {
  test.use({ timezoneId: "America/Los_Angeles" })

  test("the cutoff and daily keys survive a daylight-saving boundary", async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-03-10T18:00:00Z"))
    await page.goto("/")
    await page.locator('input[type="file"]').setInputFiles({
      name: "Synthetic daylight-saving export.txt",
      mimeType: "text/plain",
      buffer: Buffer.from([
        // Disambiguate month-first according to the unchanged WhatsApp parser.
        "02/28/2026, 09:00 - Asha: First recorded day",
        "03/07/2026, 09:00 - Asha: First day",
        "03/07/2026, 09:05 - Ravi: First reply",
        "03/09/2026, 09:00 - Asha: Last day",
        "03/09/2026, 09:05 - Ravi: Last reply",
      ].join("\n")),
    })
    await page.getByRole("button", { name: /file stops mar 9/i }).click({ timeout: 8_000 })
    const inspector = page.locator("#daily-inspector")
    await expect(inspector.getByText(/2 messages recorded on this date/i)).toBeVisible()
    await inspector.getByRole("button", { name: /mar 8.*0 messages recorded/i }).click()
    await expect(inspector.getByText(/0 messages recorded on this date/i)).toBeVisible()
  })
})
