import path from "node:path"
import { expect, test, type Page } from "@playwright/test"

const screening = path.resolve("tests/viewport/fixtures/issue-59/screening.txt")

test("export help and privacy are in reach before import, with one recovery path per action", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 600 })
  await page.goto("/")
  await expect(page.getByText(/Import only chats you have permission/)).toBeInViewport({ ratio: 1 })
  const help = page.getByText("How to export from WhatsApp")
  await expect(help).toBeInViewport({ ratio: 1 })
  await help.click()
  await expect(page.getByText(/On Android, you can also share/)).toBeVisible()
  await expect(page.getByText(/Pick Without media/)).toBeVisible()
  await page.locator('input[type="file"]').setInputFiles({ name: "empty.txt", mimeType: "text/plain", buffer: Buffer.from("invalid") })
  await expect(page.getByRole("button", { name: "Dismiss" })).toBeFocused()
  await expect(page.getByRole("button", { name: /Try demo export/ })).toHaveCount(1)
  await expect(page.getByRole("button", { name: "Select another file" })).toBeVisible()
  await expect(page.getByRole("button", { name: /Choose WhatsApp export/ })).toHaveCount(0)
})

async function replace(page: Page, desktop = false) {
  if (!desktop) await page.locator("#btn-open-sections-top").click()
  const picker = page.waitForEvent("filechooser")
  await page.getByRole("button", { name: "Replace export" }).click()
  return picker
}

test("replacement from a scrolled report keeps failures visible and commits only a successful import", async ({ page }) => {
  await page.goto("/")
  await page.getByRole("button", { name: "Try demo export" }).click()
  await page.getByRole("tab", { name: "People" }).click()
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  const picker = await replace(page)
  await picker.setFiles({ name: "bad.txt", mimeType: "text/plain", buffer: Buffer.from("invalid") })
  const alert = page.locator("#report-error-alert")
  await expect(alert).toContainText("Demo export (synthetic)")
  await expect(alert.getByRole("button", { name: "Dismiss import error" })).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole("tab", { name: "People" })).toHaveAttribute("aria-selected", "true")
  await alert.getByRole("button", { name: "Dismiss import error" }).click()
  await expect(page.locator("#view-heading")).toBeFocused()
  const retry = await replace(page)
  await retry.setFiles(screening)
  await expect(page.getByRole("tab", { name: "Overview" })).toHaveAttribute("aria-selected", "true")
  await expect(page.locator("#view-heading")).toBeFocused()
  await expect(page.locator(".topbar")).toContainText("screening.txt")
  await expect(page.getByText(/Demo export \(synthetic\)/)).toHaveCount(0)
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await expect(page.locator("input[type=file]")).toHaveValue("")
  await page.getByRole("button", { name: "Clear chat and return to import" }).click()
  await page.goForward()
  await expect(page.getByRole("tablist")).toHaveCount(0)
  await expect(page.locator("#import-heading")).toBeFocused()
})

test("desktop rail opens the same picker without clearing first", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 })
  await page.goto("/")
  await page.getByRole("button", { name: "Try demo export" }).click()
  const picker = await replace(page, true)
  await expect(page.locator(".rail-source")).toContainText("Demo export (synthetic)")
  await picker.setFiles(screening)
  await expect(page.locator(".rail-source")).toContainText("screening.txt")
})
