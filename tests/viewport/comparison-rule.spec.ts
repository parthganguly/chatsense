import { readFileSync } from "node:fs"
import path from "node:path"
import { expect, test, type Page } from "@playwright/test"
import {
  MIN_FOLLOW_UP_RELEVANT_TURNS_PER_PARTICIPANT,
  MIN_RECONNECTIONS_PER_PERIOD,
  MIN_REPLY_LATENCY_PER_PARTICIPANT,
  MIN_THREAD_STARTS_PER_PERIOD,
  NOTABLE_FOLLOW_UP_RATE_ABS_PCT,
  NOTABLE_MESSAGES_PER_ACTIVE_DAY_RELATIVE_PCT,
  NOTABLE_RECONNECTION_SHARE_ABS_PCT,
  NOTABLE_REPLY_LATENCY_ABSOLUTE_MIN,
  NOTABLE_REPLY_LATENCY_RELATIVE_MULTIPLIER,
  NOTABLE_THREAD_START_SHARE_ABS_PCT,
  NOTABLE_TURN_SHARE_ABS_PCT,
} from "@chatsense/core/contract"
import { NARRATIVE_HIGH_RISK_PATTERNS, NARRATIVE_SOFT_RISK_PATTERNS } from "../helpers/narrative-safety"

const fixture = path.join(process.cwd(), "tests/viewport/fixtures")
const reversal = readFileSync(path.join(fixture, "issue-61/window-reversal.txt"), "utf8").trim()
test.use({ locale: "en-US", timezoneId: "UTC" })

async function open(page: Page, text = reversal) {
  await page.clock.setFixedTime(new Date("2026-04-30T18:00:00Z"))
  await page.goto("/")
  await page.locator("input[type=file]").setInputFiles({ name: "Synthetic.txt", mimeType: "text/plain", buffer: Buffer.from(text) })
  await expect(page.locator("#explore-people")).toBeVisible()
  await page.locator("#btn-read-details").click()
  await expect(page.locator("#compare-measure")).toBeVisible()
}

// Every option is checked against the rule the core applies to that measure.
// `body` fragments come from the same constants the core uses, not copies of them.
const cases = [
  {
    option: "Messages per active day",
    metric: "messages_per_active_day",
    line: `Notable: the daily rate rises or drops by at least ${NOTABLE_MESSAGES_PER_ACTIVE_DAY_RELATIVE_PCT}% from the earlier period.`,
    body: [`is ${NOTABLE_MESSAGES_PER_ACTIVE_DAY_RELATIVE_PCT}%`, "earlier rate of 0", "never notable", "No minimum count"],
  },
  {
    option: "Ravi · Turn share",
    metric: "turn_share",
    line: `Notable: the two shares differ by at least ${NOTABLE_TURN_SHARE_ABS_PCT} percentage points.`,
    body: [`is ${NOTABLE_TURN_SHARE_ABS_PCT} points`, "Points, not percent", "share of 0%", "No minimum count"],
  },
  {
    option: "Ravi · Median reply timing",
    metric: "median_reply_minutes",
    line: `Notable: one median is at least ${NOTABLE_REPLY_LATENCY_RELATIVE_MULTIPLIER}× the other and they differ by at least ${NOTABLE_REPLY_LATENCY_ABSOLUTE_MIN} minutes.`,
    body: [
      "Both tests must pass",
      "median of 0",
      `at least ${MIN_REPLY_LATENCY_PER_PARTICIPANT} sender switches by this person`,
      "person sending the later message",
      "doesn’t identify the intended recipient",
    ],
  },
  {
    option: "Ravi · Thread-start share",
    metric: "thread_start_share",
    line: `Notable: the two shares differ by at least ${NOTABLE_THREAD_START_SHARE_ABS_PCT} percentage points.`,
    body: [`is ${NOTABLE_THREAD_START_SHARE_ABS_PCT} points`, `at least ${MIN_THREAD_STARTS_PER_PERIOD} thread starts from all senders`, "share of 0%"],
  },
  {
    option: "Ravi · Reconnection share",
    metric: "reconnection_share",
    line: `Notable: the two shares differ by at least ${NOTABLE_RECONNECTION_SHARE_ABS_PCT} percentage points.`,
    body: [`is ${NOTABLE_RECONNECTION_SHARE_ABS_PCT} points`, `at least ${MIN_RECONNECTIONS_PER_PERIOD} restarts from all senders`, "share of 0%"],
  },
  {
    option: "Ravi · Follow-ups before reply",
    metric: "follow_up_rate",
    line: `Notable: the two shares differ by at least ${NOTABLE_FOLLOW_UP_RATE_ABS_PCT} percentage points.`,
    body: [`is ${NOTABLE_FOLLOW_UP_RATE_ABS_PCT} points`, `at least ${MIN_FOLLOW_UP_RELEVANT_TURNS_PER_PARTICIPANT} eligible turns by this person`, "share of 0%"],
  },
] as const

test("each of the six measures shows its own rule line and opens extra rules on demand", async ({ page }) => {
  await open(page)
  const menu = page.locator("#compare-measure")
  const rule = page.locator(".measure-comparison .comparison-rule")
  for (const item of cases) {
    await menu.selectOption({ label: item.option })
    await expect(rule).toHaveCount(1)
    await expect(rule).toHaveAttribute("data-metric", item.metric)
    await expect(rule.locator(".comparison-rule-line")).toHaveText(item.line)
    const more = rule.locator("details")
    const summary = more.locator("summary")
    if (await more.evaluate((node: HTMLDetailsElement) => node.open)) await summary.click()
    await expect(more).not.toHaveAttribute("open", "")
    await summary.click()
    await expect(more).toHaveAttribute("open", "")
    const body = (await more.locator(".fold-body").innerText()).replace(/\s+/g, " ")
    for (const fragment of item.body) expect(body, `${item.option}: ${fragment}`).toContain(fragment)
    expect(body).toContain("comparisons that reuse the same windows can’t confirm each other")
    expect(body).toContain("doesn’t show why")
    await summary.click()
    await expect(more).not.toHaveAttribute("open", "")
  }
})

test("the rule sits after both period pairs and agrees with the displayed outcome", async ({ page }) => {
  await open(page)
  const menu = page.locator("#compare-measure")
  await expect(menu.locator("option:checked")).toHaveText("Ravi · Median reply timing")
  const order = await page.evaluate(() => {
    const root = document.querySelector(".measure-comparison")!
    const pairs = root.querySelectorAll(".period-pair")
    const rule = root.querySelector(".comparison-rule")!
    const safety = root.querySelector(".takeaway-safety")!
    const after = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
    return { pairs: pairs.length, afterPairs: after(pairs[1], rule), beforeSafety: after(rule, safety) }
  })
  expect(order).toEqual({ pairs: 2, afterPairs: true, beforeSafety: true })

  // 5m → 1h: ratio and 55-minute gap both clear the rule, and the core says so.
  const longer = page.locator(".period-pair").first()
  await expect(longer).toContainText("Slower")
  await expect(longer.locator(".period-measure strong")).toHaveText(["5m", "1h"])
  // Asha 115m → 90m is under the ratio, so it shows as not notable under the same line.
  await menu.selectOption({ label: "Asha · Median reply timing" })
  await expect(longer).toContainText("No notable shift")
  await expect(page.locator(".comparison-rule-line")).toHaveText(cases[2].line)
  // A sample limit is the core's call; the rule only names the same minimum.
  await menu.selectOption({ label: "Ravi · Reconnection share" })
  await expect(longer).toContainText("Too few events")
  await expect(longer.locator(".period-measure strong")).toHaveText(["Withheld", "Withheld"])
  await expect(longer).toContainText(`At least ${MIN_RECONNECTIONS_PER_PERIOD} restarts needed in each period`)
  await page.locator(".comparison-rule summary").click()
  await expect(page.locator(".comparison-rule .fold-body")).toContainText(`at least ${MIN_RECONNECTIONS_PER_PERIOD} restarts`)
})

test("a short two-window input keeps the rule for the comparison that is available", async ({ page }) => {
  await open(page, reversal.split("\n").slice(-40).join("\n"))
  await expect(page.locator(".period-pair").first()).toContainText("Requires 4 eligible windows; found 2.")
  await expect(page.locator(".measure-comparison .comparison-rule")).toHaveCount(1)
  await expect(page.locator(".comparison-rule-line")).toHaveText(cases[2].line)
})

test("opening and closing the rule is a native control that leaves selection and history alone", async ({ page }) => {
  await open(page)
  const menu = page.locator("#compare-measure")
  await menu.selectOption({ label: "Asha · Median reply timing" })
  const before = await page.evaluate(() => ({ length: history.length, state: JSON.stringify(history.state), url: location.href }))
  const summary = page.locator(".comparison-rule summary")
  await summary.focus()
  await page.keyboard.press("Enter")
  await expect(page.locator(".comparison-rule details")).toHaveAttribute("open", "")
  await expect(summary).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(page.locator(".comparison-rule details")).not.toHaveAttribute("open", "")
  await expect(menu.locator("option:checked")).toHaveText("Asha · Median reply timing")
  expect(await page.evaluate(() => ({ length: history.length, state: JSON.stringify(history.state), url: location.href }))).toEqual(before)
  expect(before.state).not.toMatch(/Asha|Ravi|Synthetic.txt/)
  expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  // The line stays a plain paragraph, so the live region announces it with its measure.
  await expect(page.locator(".comparison-rule-line")).toHaveJSProperty("tagName", "P")
  await page.goBack()
  await expect(page.locator("#btn-read-details")).toBeFocused()
})

test("copy stays inside the narrative-safety language at every measure", async ({ page }) => {
  await open(page)
  for (const item of cases) {
    await page.locator("#compare-measure").selectOption({ label: item.option })
    const details = page.locator(".comparison-rule details")
    if (!(await details.evaluate((node: HTMLDetailsElement) => node.open))) await details.locator("summary").click()
    const text = await page.locator(".comparison-rule").innerText()
    for (const { name, pattern } of [...NARRATIVE_HIGH_RISK_PATTERNS, ...NARRATIVE_SOFT_RISK_PATTERNS]) {
      expect(text, `${item.option}: ${name}`).not.toMatch(pattern)
    }
    // No causes, motives or verdicts: the rule describes a threshold and its limits.
    expect(text).not.toMatch(/\b(?:because|caused|wants?|means they|significant|statistically)\b/i)
  }
})

for (const viewport of [{ width: 320, height: 568 }, { width: 360, height: 592 }]) {
  test(`rule fits ${viewport.width}px wide at 200% text without clipping or flex gap`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await open(page)
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%" })
    for (const item of cases) {
      await page.locator("#compare-measure").selectOption({ label: item.option })
      const details = page.locator(".comparison-rule details")
      if (!(await details.evaluate((node: HTMLDetailsElement) => node.open))) await details.locator("summary").click()
      const result = await page.evaluate(() => {
        const root = document.documentElement
        const rule = document.querySelector<HTMLElement>(".comparison-rule")!
        const box = rule.getBoundingClientRect()
        const nodes = [rule, ...Array.from(rule.querySelectorAll<HTMLElement>("*"))]
        return {
          pageOverflow: root.scrollWidth - root.clientWidth,
          clippedBy: Math.max(...nodes.map((node) => node.scrollWidth - node.clientWidth)),
          insideViewport: box.left >= 0 && box.right <= root.clientWidth,
          // Android WebView 83 has no flex/grid gap.
          usesGap: nodes.some((node) => {
            const style = getComputedStyle(node)
            return style.rowGap !== "normal" || style.columnGap !== "normal" || style.display.includes("grid")
          }),
          smallest: Math.min(...nodes.filter((node) => node.textContent?.trim() && node.children.length === 0)
            .map((node) => parseFloat(getComputedStyle(node).fontSize))),
        }
      })
      expect(result.pageOverflow, `${item.option}: page overflow`).toBeLessThanOrEqual(0)
      expect(result.clippedBy, `${item.option}: clipped text`).toBeLessThanOrEqual(0)
      expect(result.insideViewport, `${item.option}: inside viewport`).toBe(true)
      expect(result.usesGap, `${item.option}: gap or grid`).toBe(false)
      expect(result.smallest, `${item.option}: text size`).toBeGreaterThanOrEqual(24)
    }
  })
}
