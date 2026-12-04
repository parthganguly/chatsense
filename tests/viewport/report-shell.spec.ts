import { readFileSync } from "node:fs"
import path from "node:path"
import { expect, test, type Locator, type Page } from "@playwright/test"

// R2 #44 report-shell regression: evidence routing + focus, per-tab scroll,
// roving tabs, 320px/200% reflow, Clear chat, import errors, warm-share banner.
// Inputs are the committed synthetic Stage 8A stimuli; no personal export.
const DIR = path.join(process.cwd(), "tests", "viewport", "fixtures", "stage8a-v1")
const TABS = ["Overview", "Changes", "People", "Rhythm"] as const
const IMPORT_HEADING = "See observable communication patterns from a WhatsApp export."
// Each Read's evidence button routes to the destination that holds its evidence
// and focuses that destination's heading (the Overview totals heading for the
// "inspect observed counts below" case).
const CARDS = [
  { id: "s8a-v1-c1-pattern-change", frozenNowMs: 1778182200000, label: /^Inspect period comparisons in Changes/, tab: "Changes", heading: "view-heading" },
  { id: "s8a-v1-c4-unusual-silence", frozenNowMs: 0, label: /^Inspect pauses & quiet in Rhythm/, tab: "Rhythm", heading: "view-heading" },
  { id: "s8a-v1-c2-carried-balanced", frozenNowMs: 0, label: /^Inspect contact balance in People/, tab: "People", heading: "view-heading" },
  { id: "s8a-v1-c5-insufficient", frozenNowMs: 0, label: /^Inspect observed counts below/, tab: "Overview", heading: "overview-totals" },
]
for (const card of CARDS) {
  const meta = JSON.parse(readFileSync(path.join(DIR, "cards.json"), "utf8")).find((c: { id: string }) => c.id === card.id)
  card.frozenNowMs = meta.frozenNowMs
}

test.use({ locale: "en-US", timezoneId: "UTC" })

const tab = (page: Page, name: string) => page.getByRole("tab", { name, exact: true })
// The report scrolls the page itself (sticky top bar, no inner scroller).
const scrollTop = (page: Page) => page.evaluate(() => window.scrollY)
const setScroll = (page: Page, top: number) => page.evaluate((value) => window.scrollTo(0, value), top)
const activeId = (page: Page) => page.evaluate(() => document.activeElement?.id ?? "")

async function expectTouchTarget(control: Locator) {
  await expect(control).toBeVisible()
  const { width, height } = await control.evaluate((element) => {
    const box = element.getBoundingClientRect()
    return { width: box.width, height: box.height }
  })
  expect(width, "touch target width in CSS pixels").toBeGreaterThanOrEqual(44)
  expect(height, "touch target height in CSS pixels").toBeGreaterThanOrEqual(44)
}

async function importCard(page: Page, card: { id: string; frozenNowMs: number }) {
  await page.clock.setFixedTime(card.frozenNowMs)
  await page.goto("/")
  await page.locator("input[type=file]").setInputFiles({
    name: "WhatsApp Chat with Synthetic Example.txt",
    mimeType: "text/plain",
    buffer: readFileSync(path.join(DIR, `${card.id}.txt`)),
  })
  await expect(page.locator('section[aria-label="Relationship read"]')).toBeVisible({ timeout: 30_000 })
}

for (const card of CARDS) {
  test(`${card.id}: evidence button opens ${card.tab} evidence with focus`, async ({ page }) => {
    await importCard(page, card)
    // Leave a stale offset on the destination tab; the jump must not restore it.
    if (card.tab !== "Overview") {
      await tab(page, card.tab).click()
      await setScroll(page, 100000)
      await tab(page, "Overview").click()
    } else {
      await setScroll(page, 100000)
    }

    const button = page.locator("#btn-read-details")
    await expect(button).toHaveText(card.label)
    await expect(page.getByRole("link", { name: /Inspect/ })).toHaveCount(0)
    await button.click()

    await expect(tab(page, card.tab)).toHaveAttribute("aria-selected", "true")
    expect(await activeId(page)).toBe(card.heading)
    const heading = page.locator(`#${card.heading}`)
    await expect(heading).toBeInViewport()
    // The heading clears the sticky bar and sits fully inside the viewport.
    const fits = await heading.evaluate((el) => {
      const rect = el.getBoundingClientRect()
      const bar = document.querySelector(".topbar")!.getBoundingClientRect()
      return rect.top >= bar.bottom - 1 && rect.bottom <= window.innerHeight + 1
    })
    expect(fits, "heading sits below the sticky bar, inside the viewport").toBe(true)
    expect(await heading.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe("none")
    if (card.tab !== "Overview") {
      expect(await scrollTop(page), "destination offset was reset, not restored").toBeLessThan(2000)
    }
  })
}

test("each tab keeps its own scroll offset and starts at 0", async ({ page }) => {
  await importCard(page, CARDS[0])
  await setScroll(page, 600)
  const overviewTop = await scrollTop(page)
  expect(overviewTop).toBeGreaterThan(300)

  // The chapter pills scroll away with the page, so while scrolled the sticky bar's
  // "All sections" sheet is how a reader switches without losing their place.
  const switchTo = async (name: string) => {
    const opener = page.locator("#btn-open-sections-top")
    await expect(opener).toBeInViewport({ ratio: 1 })
    const rect = (await opener.boundingBox())!
    // A coordinate tap presses the sticky control in place. Locator clicks
    // scroll it into the document's padded reading area before dispatching.
    await page.touchscreen.tap(rect.x + rect.width / 2, rect.y + rect.height / 2)
    await page.getByRole("dialog").getByRole("button", { name: new RegExp(`^${name}`) }).click()
    await expect(tab(page, name)).toHaveAttribute("aria-selected", "true")
  }
  for (const name of ["Changes", "People", "Rhythm"]) {
    await switchTo(name)
    expect(await scrollTop(page), `${name} inherited Overview's offset`).toBe(0)
  }
  await switchTo("Changes")
  await setScroll(page, 300)
  await switchTo("Overview")
  expect(Math.abs((await scrollTop(page)) - overviewTop)).toBeLessThanOrEqual(1)
  await switchTo("Changes")
  expect(Math.abs((await scrollTop(page)) - 300)).toBeLessThanOrEqual(1)

  await page.getByRole("button", { name: "Clear chat and return to import" }).click()
  await page.locator("input[type=file]").setInputFiles(path.join(DIR, `${CARDS[0].id}.txt`))
  await expect(tab(page, "Overview")).toBeVisible({ timeout: 30_000 })
  expect(await scrollTop(page)).toBe(0)
  for (const name of ["Changes", "People", "Rhythm"]) {
    await tab(page, name).click()
    expect(await scrollTop(page), `${name} kept an offset across Clear chat`).toBe(0)
  }
})

test("tabs use roving tabindex and keyboard navigation", async ({ page }) => {
  await importCard(page, CARDS[0])
  const tabs = page.getByRole("tablist").getByRole("tab")
  await expect(tabs).toHaveText(TABS as unknown as string[])
  await expect(page.getByRole("tabpanel")).toBeVisible()
  await expect(tab(page, "Overview")).toHaveAttribute("tabindex", "0")
  await expect(tab(page, "Changes")).toHaveAttribute("tabindex", "-1")

  await tab(page, "Overview").focus()
  await page.keyboard.press("ArrowRight")
  await expect(tab(page, "Changes")).toBeFocused()
  await expect(tab(page, "Changes")).toHaveAttribute("tabindex", "0")
  await expect(tab(page, "Overview")).toHaveAttribute("tabindex", "-1")
  await expect(tab(page, "Overview")).toHaveAttribute("aria-selected", "true")
  await page.keyboard.press("Enter")
  await expect(tab(page, "Changes")).toHaveAttribute("aria-selected", "true")
  await page.keyboard.press("End")
  await expect(tab(page, "Rhythm")).toBeFocused()
  await page.keyboard.press("ArrowRight")
  await expect(tab(page, "Overview")).toBeFocused()
  await page.keyboard.press("ArrowLeft")
  await expect(tab(page, "Rhythm")).toBeFocused()
  await page.keyboard.press("Space")
  await expect(tab(page, "Rhythm")).toHaveAttribute("aria-selected", "true")
  await page.keyboard.press("Home")
  await expect(tab(page, "Overview")).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(tab(page, "Overview")).toHaveAttribute("aria-selected", "true")

  // Focus is not trapped: Tab from the selected tab enters the focusable active panel,
  // and Shift+Tab returns to the selected tab, then leaves the tablist backward.
  await page.keyboard.press("Tab")
  await expect(page.getByRole("tabpanel")).toBeFocused()
  await page.keyboard.press("Shift+Tab")
  await expect(tab(page, "Overview")).toBeFocused()
  await page.keyboard.press("Shift+Tab")
  expect(await page.evaluate(() => document.activeElement?.getAttribute("role"))).not.toBe("tab")
})

const boxesOverlap = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

for (const mode of [
  { name: "320px at 200% text", width: 320, height: 640, zoom: true },
  { name: "390px at 100% text", width: 390, height: 844, zoom: false },
]) {
  test(`reflow without overlap or overflow: ${mode.name}`, async ({ page }) => {
    await importCard(page, CARDS[0])
    await page.setViewportSize({ width: mode.width, height: mode.height })
    if (mode.zoom) await page.evaluate(() => (document.documentElement.style.fontSize = "200%"))
    if (mode.zoom) expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe("32px")

    for (const name of TABS) {
      await tab(page, name).click()
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow, `${name}: horizontal overflow`).toBeLessThanOrEqual(0)
      const mainOverflow = await page.evaluate(() => {
        const main = document.querySelector('[role="tabpanel"]')!
        return main.scrollWidth - main.clientWidth
      })
      expect(mainOverflow, `${name}: main overflows horizontally`).toBeLessThanOrEqual(0)

      const geometry = await page.evaluate(() => {
        const rect = (el: Element) => el.getBoundingClientRect().toJSON()
        const header = document.querySelector(".topbar")!
        const title = header.querySelector(".top-title")!
        const clear = header.querySelector('button[aria-label="Clear chat and return to import"]')!
        const meta = header.querySelector(".kicker-loc")!
        const lineHeight = parseFloat(getComputedStyle(meta).lineHeight)
        const tabs = [...document.querySelectorAll('[role="tab"]')].map((el) => {
          // The tab's own text: one line per label means no word was split mid-word.
          const range = document.createRange()
          range.selectNodeContents(el)
          return {
            rect: rect(el),
            clipped: el.scrollWidth > el.clientWidth + 1,
            labelLines: [range.getClientRects().length],
          }
        })
        const titleRange = document.createRange()
        titleRange.selectNodeContents(title)
        return {
          title: rect(title),
          clear: rect(clear),
          clearText: clear.textContent?.trim(),
          clearName: clear.getAttribute("aria-label"),
          metaLines: Math.round(rect(meta).height / lineHeight),
          metaText: meta.textContent ?? "",
          width: window.innerWidth,
          titleLines: titleRange.getClientRects().length,
          tabs,
        }
      })
      expect(geometry.clearText).toBe("Clear")
      expect(geometry.clearName).toBe("Clear chat and return to import")
      expect(geometry.metaText).toMatch(/ · 120 msgs · stops May 7$/)
      expect(geometry.metaLines, `${name}: metadata lines`).toBeLessThanOrEqual(2)
      expect(boxesOverlap(geometry.title as DOMRect, geometry.clear as DOMRect), `${name}: title/clear overlap`).toBe(false)
      expect(geometry.clear.right).toBeLessThanOrEqual(geometry.width + 0.5)
      expect(geometry.clear.left).toBeGreaterThanOrEqual(-0.5)
      expect(geometry.title.right).toBeLessThanOrEqual(geometry.width + 0.5)
      expect(geometry.titleLines, `${name}: title split across lines`).toBe(1)
      expect(geometry.title.left, `${name}: title inside viewport`).toBeGreaterThanOrEqual(-0.5)
      expect(geometry.tabs).toHaveLength(4)
      geometry.tabs.forEach((t, i) => {
        expect(t.labelLines, `tab ${i} label split`).toEqual([1])
        expect(t.rect.width, `tab ${i} width`).toBeGreaterThanOrEqual(44)
        expect(t.rect.height, `tab ${i} height`).toBeGreaterThanOrEqual(44)
        expect(t.rect.right, `tab ${i} inside viewport`).toBeLessThanOrEqual(geometry.width + 0.5)
        expect(t.clipped, `tab ${i} label clipped`).toBe(false)
        geometry.tabs.slice(i + 1).forEach((u) => expect(boxesOverlap(t.rect as DOMRect, u.rect as DOMRect)).toBe(false))
      })
    }

    // Hero eyebrow and pill wrap; no word is cut at the card's right edge.
    await tab(page, "Overview").click()
    const clipped = await page.evaluate(() => {
      const card = document.querySelector('section[aria-label="Relationship read"]')!
      const right = card.getBoundingClientRect().right
      return [...card.querySelectorAll("*")].some((el) => {
        // A chart's text table scrolls inside its own keyboard-focusable region (WCAG 1.4.10 exempts data tables).
        if (el.closest(".data-table-wrap")) return false
        return [...el.childNodes].some((node) => {
          if (node.nodeType !== Node.TEXT_NODE || !node.textContent?.trim()) return false
          const range = document.createRange()
          range.selectNodeContents(node)
          return [...range.getClientRects()].some((r) => r.right > right + 0.5)
        })
      })
    })
    expect(clipped).toBe(false)

    // Onboarding at the same size.
    await page.getByRole("button", { name: "Clear chat and return to import" }).click()
    await expect(page.getByRole("heading", { level: 1, name: IMPORT_HEADING })).toBeFocused()
    // Inspect the real text range and focus outline, not just the block box.
    const h1 = await page.evaluate(() => {
      const el = document.querySelector("h1")!
      const range = document.createRange()
      range.selectNodeContents(el)
      const rects = [...range.getClientRects()].map((r) => r.toJSON())
      const box = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      const off = parseFloat(cs.outlineOffset) || 0
      const w = parseFloat(cs.outlineWidth) || 0
      const grow = off + w
      return {
        rects,
        box: box.toJSON(),
        outline: { left: box.left - grow, right: box.right + grow, top: box.top - grow, bottom: box.bottom + grow },
        outlineStyle: cs.outlineStyle,
        width: window.innerWidth,
        height: window.innerHeight,
      }
    })
    // The heading is a sentence: every wrapped line stays inside the heading, the focus ring and the viewport.
    expect(h1.rects.length, "heading has text lines").toBeGreaterThan(0)
    for (const line of h1.rects) {
      expect(line.left, "text inside heading").toBeGreaterThanOrEqual(h1.box.left - 0.5)
      expect(line.right, "text inside heading").toBeLessThanOrEqual(h1.box.right + 0.5)
      expect(line.left, "text inside viewport").toBeGreaterThanOrEqual(-0.5)
      expect(line.right, "text inside viewport").toBeLessThanOrEqual(h1.width + 0.5)
      expect(line.right, "text inside focus outline").toBeLessThanOrEqual(h1.outline.right)
    }
    expect(h1.outlineStyle).not.toBe("none")
    expect(h1.outline.left, "outline inside viewport").toBeGreaterThanOrEqual(-0.5)
    expect(h1.outline.right, "outline inside viewport").toBeLessThanOrEqual(h1.width + 0.5)
    expect(h1.outline.top, "outline inside viewport").toBeGreaterThanOrEqual(-0.5)
    expect(h1.outline.bottom, "outline inside viewport").toBeLessThanOrEqual(h1.height + 0.5)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    // The brand mark (two participant dots) keeps its small intrinsic size and stays on screen.
    const mark = await page.evaluate(() => {
      const box = document.querySelector(".brand-mark .mark-dots")!.getBoundingClientRect()
      return { w: box.width, h: box.height, left: box.left, right: box.right }
    })
    expect(mark.w).toBeLessThan(120)
    expect(mark.h).toBeLessThan(120)
    expect(mark.left).toBeGreaterThanOrEqual(0)
    expect(mark.right).toBeLessThanOrEqual(mode.width)
  })
}

test("Clear chat returns to import with focus and persists nothing", async ({ page }) => {
  await importCard(page, CARDS[0])
  await expect(page.getByRole("button", { name: "Clear chat and return to import" })).toContainText("Clear")
  await expect(page.getByRole("button", { name: "Analyze another export" })).toHaveCount(0)
  await page.getByRole("button", { name: "Clear chat and return to import" }).click()
  await expect(page.getByRole("tablist")).toHaveCount(0)
  await expect(page.getByText("120 msgs")).toHaveCount(0)
  await expect(page.getByRole("heading", { level: 1, name: IMPORT_HEADING })).toBeFocused()
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0)
  expect(await page.locator("input[type=file]").inputValue()).toBe("")
  await page.getByRole("button", { name: "Try demo export" }).click()
  await expect(tab(page, "Overview")).toHaveAttribute("aria-selected", "true")
})

test("onboarding error is announced, input resets, same file can retry", async ({ page }) => {
  await page.goto("/")
  // Scoped: Next's own route announcer is also role=alert.
  const alert = page.getByRole("region", { name: "Import actions" }).getByRole("alert")
  await expect(alert).toHaveCount(1)
  await expect(alert).toHaveText("")
  await expect(alert).toHaveAttribute("aria-live", "assertive")

  await page.evaluate(() => {
    ;(window as unknown as { changes: number }).changes = 0
    document.querySelector("input[type=file]")!.addEventListener("change", () => ((window as unknown as { changes: number }).changes += 1))
  })
  const bad = { name: "notes.png", mimeType: "image/png", buffer: Buffer.from("not a chat") }
  await page.locator("input[type=file]").setInputFiles(bad)
  await expect(alert).not.toHaveText("")
  const dismiss = alert.getByRole("button", { name: "Dismiss", exact: true })
  await expectTouchTarget(dismiss)
  await expectTouchTarget(alert.getByRole("button", { name: "Select another file" }))
  await expectTouchTarget(alert.getByRole("button", { name: "Try demo export" }))
  expect(await page.locator("input[type=file]").inputValue()).toBe("")
  await dismiss.click()
  await expect(alert).toHaveText("")
  await expect(page.getByRole("heading", { level: 1, name: IMPORT_HEADING })).toBeFocused()
  await page.locator("input[type=file]").setInputFiles(bad)
  await expect(alert).not.toHaveText("")
  expect(await page.evaluate(() => (window as unknown as { changes: number }).changes)).toBe(2)
  expect(await page.locator("input[type=file]").inputValue()).toBe("")
})

test("warm-share failure shows a dismissible banner and keeps the report", async ({ page }) => {
  await page.addInitScript(() => {
    const listeners: Record<string, (payload: unknown) => void> = {}
    ;(window as unknown as { emitShare: (event: string, payload: unknown) => void }).emitShare = (event, payload) =>
      listeners[event]?.(payload)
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
      nativePromise: () => Promise.resolve({}),
    }
  })
  await page.goto("/")
  await page.getByRole("button", { name: "Try demo export" }).click()
  await expect(tab(page, "Overview")).toBeVisible()
  const alert = page.locator("#report-error-alert")
  await expect(alert).toHaveCount(1)
  await expect(alert).toHaveAttribute("role", "alert")
  await expect(alert).toHaveText("")

  const emit = () => page.evaluate(() => (window as unknown as { emitShare: (e: string, p: unknown) => void }).emitShare("sharedFileError", { code: "copy_failed" }))
  await emit()
  await expect(alert).not.toHaveText("")
  await expect(alert).toHaveAttribute("aria-live", "assertive")
  await expect(page.locator('section[aria-label="Relationship read"]')).toBeVisible()
  const dismiss = alert.getByRole("button", { name: "Dismiss import error" })
  await expect(dismiss).toHaveText("Dismiss")
  await expectTouchTarget(dismiss)
  await expectTouchTarget(alert.getByRole("button", { name: "Choose another file" }))
  const order = await page.evaluate(() => {
    const banner = document.querySelector("#report-error-alert")!.getBoundingClientRect()
    return { bannerTop: banner.top, headerBottom: document.querySelector("header")!.getBoundingClientRect().bottom }
  })
  expect(order.bannerTop).toBeGreaterThanOrEqual(order.headerBottom - 1)
  await dismiss.click()
  await expect(alert).toHaveText("")
  await expect(page.locator("#view-heading")).toBeFocused()
  await expect(tab(page, "Overview")).toBeVisible()

  await emit()
  await expect(alert).not.toHaveText("")
  await page.getByRole("button", { name: "Clear chat and return to import" }).click()
  await expect(page.getByRole("region", { name: "Import actions" }).getByRole("alert")).toHaveText("")
})
