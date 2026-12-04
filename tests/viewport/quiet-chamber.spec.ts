import { readFileSync } from "node:fs"
import path from "node:path"
import { expect, test, type Page } from "@playwright/test"

// Quiet Chamber (#47) essentials: the export cutoff date is a first-class
// destination, both color themes follow the system, and Cancel discards a
// pending import without touching an open report. Synthetic fixtures only.
const FIXTURE = path.join(process.cwd(), "tests", "viewport", "fixtures", "stage8a-v1", "s8a-v1-c1-pattern-change.txt")
const FROZEN_NOW_MS = 1778182200000 // export end + 1h (see fixtures/stage8a-v1/cards.json)

test.use({ locale: "en-US", timezoneId: "UTC" })

// Holds Blob#text (the TXT import read) until the test releases it, so Cancel
// can be pressed while an import is genuinely pending.
async function installReadGate(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __gate: Promise<void> | null; __release: () => void }
    w.__gate = null
    const original = Blob.prototype.text
    Blob.prototype.text = async function (this: Blob) {
      if (w.__gate) await w.__gate
      return original.call(this)
    }
  })
  return {
    hold: () =>
      page.evaluate(() => {
        const w = window as unknown as { __gate: Promise<void> | null; __release: () => void }
        w.__gate = new Promise<void>((resolve) => (w.__release = resolve))
      }),
    release: () => page.evaluate(() => (window as unknown as { __release: () => void }).__release()),
  }
}

test("the export cutoff date jumps to the daily inspector and Back returns", async ({ page }) => {
  await page.clock.setFixedTime(FROZEN_NOW_MS)
  await page.goto("/")
  await page.locator("input[type=file]").setInputFiles({ name: "WhatsApp Chat with Synthetic Example.txt", mimeType: "text/plain", buffer: readFileSync(FIXTURE) })
  const cutoff = page.getByRole("button", { name: /File stops May 7/ })
  await expect(cutoff).toBeVisible({ timeout: 30_000 })
  await cutoff.click()

  await expect(page.getByRole("tab", { name: "Rhythm", exact: true })).toHaveAttribute("aria-selected", "true")
  const inspector = page.locator("#daily-inspector")
  await expect(inspector).toBeInViewport()
  await expect(inspector).toBeFocused()
  await expect(inspector.getByText("The file stops here. Dates after May 7, 2026 are absent — not zero.")).toBeVisible()
  await expect(inspector.getByText("Text table of all", { exact: false })).toBeAttached()

  await page.getByRole("button", { name: /^← Overview/ }).click()
  await expect(page.getByRole("tab", { name: "Overview", exact: true })).toHaveAttribute("aria-selected", "true")
  await expect(cutoff).toBeFocused()
})

test("replacing an export refreshes the cutoff button accessibility node", async ({ page }) => {
  await page.clock.setFixedTime(FROZEN_NOW_MS)
  await page.goto("/")
  const input = page.locator("input[type=file]")
  const cutoff = page.locator("#btn-boundary-stop")
  await input.setInputFiles(FIXTURE)
  await expect(cutoff).toHaveAccessibleName("File stops May 7", { timeout: 30_000 })
  const originalButton = await cutoff.evaluateHandle((button) => button)

  await input.setInputFiles(path.join(path.dirname(FIXTURE), "s8a-v1-c2-carried-balanced.txt"))
  await expect(cutoff).toHaveAccessibleName("File stops Mar 29", { timeout: 30_000 })
  expect(await originalButton.evaluate((button) => button.isConnected)).toBe(false)
})

for (const scheme of [
  { name: "light", colorScheme: "light", background: "rgb(245, 243, 238)" },
  { name: "dark", colorScheme: "dark", background: "rgb(21, 20, 18)" },
] as const) {
  test(`${scheme.name} system theme paints the Quiet Chamber ground`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme.colorScheme })
    await page.goto("/")
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(scheme.background)
    expect(await page.locator('meta[name="theme-color"]').evaluateAll((els) => els.map((el) => el.getAttribute("media")))).toEqual([
      "(prefers-color-scheme: light)",
      "(prefers-color-scheme: dark)",
    ])
  })
}

test("Cancel discards a pending first import and returns focus to the heading", async ({ page }) => {
  const gate = await installReadGate(page)
  await page.goto("/")
  await gate.hold()
  await page.locator("input[type=file]").setInputFiles(FIXTURE)
  const status = page.getByRole("status").filter({ hasText: "Reading export locally" })
  await expect(status).toBeVisible()
  await status.getByRole("button", { name: "Cancel" }).click()
  await expect(status).toHaveCount(0)
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused()

  await gate.release()
  await page.waitForTimeout(500)
  await expect(page.getByRole("tablist")).toHaveCount(0)
  await expect(page.locator('section[aria-label="Relationship read"]')).toHaveCount(0)
})

async function installShareBridge(page: Page) {
  await page.addInitScript(() => {
    const listeners: Record<string, (payload: unknown) => void> = {}
    const releases: string[] = []
    ;(window as unknown as { emitShare: (event: string, payload: unknown) => void }).emitShare = (event, payload) => listeners[event]?.(payload)
    ;(window as unknown as { shareReleases: string[] }).shareReleases = releases
    ;(window as unknown as { Capacitor: unknown }).Capacitor = {
      PluginHeaders: [
        {
          name: "SharedFile",
          methods: [
            { name: "addListener", rtype: "callback" },
            { name: "removeListener", rtype: "promise" },
            { name: "getPendingSharedFile", rtype: "promise" },
            { name: "releaseSharedFile", rtype: "promise" },
          ],
        },
      ],
      nativeCallback: (_plugin: string, _method: string, options: { eventName: string }, cb: (payload: unknown) => void) => {
        listeners[options.eventName] = cb
        return Promise.resolve(options.eventName)
      },
      nativePromise: (_plugin: string, method: string, options?: { id?: string }) => {
        if (method === "releaseSharedFile" && options?.id) releases.push(options.id)
        return Promise.resolve({})
      },
    }
  })
}

test("Cancel on a pending warm import keeps the open report", async ({ page }) => {
  const gate = await installReadGate(page)
  await installShareBridge(page)
  await page.route("**/shared-test.txt", (route) => route.fulfill({ contentType: "text/plain", body: readFileSync(FIXTURE) }))
  await page.goto("/")
  await page.getByRole("button", { name: "Try demo export" }).click()
  await expect(page.getByRole("tab", { name: "Overview", exact: true })).toBeVisible()

  await gate.hold()
  await page.evaluate(() =>
    (window as unknown as { emitShare: (e: string, p: unknown) => void }).emitShare("sharedFileAvailable", {
      id: "warm-1",
      name: "WhatsApp Chat with Someone Else.txt",
      uri: "/shared-test.txt",
    }),
  )
  const status = page.getByRole("status").filter({ hasText: "Opening new export locally" })
  await expect(status).toBeVisible()
  await status.getByRole("button", { name: "Cancel" }).click()
  await expect(status).toHaveCount(0)

  await gate.release()
  await expect.poll(() => page.evaluate(() => (window as unknown as { shareReleases: string[] }).shareReleases)).toContain("warm-1")
  await expect(page.getByText("Demo export (synthetic)", { exact: false }).first()).toBeVisible()
  await expect(page.getByText("Someone Else", { exact: false })).toHaveCount(0)
  await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveCount(0)
})

test("Clear discards a warm share still being transferred and releases its cached handle", async ({ page }) => {
  await installShareBridge(page)
  let finishTransfer!: () => void
  const transfer = new Promise<void>((resolve) => {
    finishTransfer = resolve
  })
  await page.route("**/held-shared-export.txt", async (route) => {
    await transfer
    await route.fulfill({ contentType: "text/plain", body: readFileSync(FIXTURE) })
  })
  await page.goto("/")
  await page.getByRole("button", { name: "Try demo export" }).click()
  await page.getByRole("tab", { name: "Rhythm" }).click()

  const requested = page.waitForRequest("**/held-shared-export.txt")
  await page.evaluate(() => {
    (window as unknown as { emitShare: (e: string, p: unknown) => void }).emitShare("sharedFileAvailable", {
      id: "clear-during-transfer",
      name: "Synthetic pending export.txt",
      uri: "/held-shared-export.txt",
    })
  })
  await requested
  try {
    await expect(page.getByRole("status").filter({ hasText: "Opening new export locally" })).toBeVisible()
    await page.getByRole("button", { name: "Clear chat and return to import" }).click()
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused()
  } finally {
    finishTransfer()
  }

  await expect.poll(() => page.evaluate(() => (window as unknown as { shareReleases: string[] }).shareReleases)).toEqual([
    "clear-during-transfer",
  ])
  await page.goForward()
  await expect(page.getByRole("tablist")).toHaveCount(0)
  await expect(page.getByText("Synthetic pending export.txt")).toHaveCount(0)
})
