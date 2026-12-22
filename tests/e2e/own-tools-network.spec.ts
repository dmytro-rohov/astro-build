// v3.35 the site owner's own tools (site.json analytics.own), checked on the network (npm run test:consent, the own
// tools site): before a decision nothing of them loads or runs; "accept" runs both, the source with its own attribute
// and in the page's order; analytics alone runs the analytics tool only; withdrawing a tool that ran reloads the page;
// the banner and the privacy page name each tool.
import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";

test.skip(!process.env.OWN_TOOLS_SITE, "runs with npm run test:consent");

const STATS = /stats\.example\.test\/js\/script\.js/;
const EMBEDS = /youtube-nocookie\.com|youtube\.com|openstreetmap\.org/;

/** The tool's source answers here (it counts its own runs); the embeds answer with an empty page. */
async function watch(page: Page) {
  const requests: string[] = [];
  page.on("request", (request) => { if (STATS.test(request.url())) requests.push(request.url()); });
  await page.route(STATS, (route) => route.fulfill({ status: 200, contentType: "application/javascript", body: "window.__ownSrc = (window.__ownSrc || 0) + 1; window.__ownDomain = document.currentScript && document.currentScript.dataset.domain;" }));
  await page.route(EMBEDS, (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>embed</title>" }));
  return requests;
}
type Marks = { __ownSrc?: number; __ownInline?: number; __ownPixel?: boolean; __ownDomain?: string };
const ran = (page: Page) => page.evaluate(() => {
  const marks = window as unknown as Marks;
  return { src: marks.__ownSrc ?? 0, inline: marks.__ownInline ?? 0, pixel: Boolean(marks.__ownPixel), domain: marks.__ownDomain ?? null };
});

test("before a decision: the banner names both tools, nothing of them loads or runs", async ({ page }) => {
  const requests = await watch(page);
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await expect(page.locator("[data-cookie-consent]")).toBeVisible();
  await expect(page.locator("[data-cookie-consent]")).toHaveAttribute("data-consent-scope", /analytics:Plausible\|marketing:Meta Pixel|analytics:Plausible.*marketing:Meta Pixel/);
  await page.waitForTimeout(1500);
  expect(requests).toEqual([]);
  expect(await ran(page)).toEqual({ src: 0, inline: 0, pixel: false, domain: null });
  // The waiting elements are no scripts to the browser.
  await expect(page.locator('script[type="text/plain"][data-consent-own]')).toHaveCount(3);
});

test("accept: both tools run once, the source with its own attribute; on the next page they run again without asking", async ({ page }) => {
  const requests = await watch(page);
  await page.goto("/");
  await page.locator("[data-consent-accept]").click();
  await expect.poll(() => ran(page)).toEqual({ src: 1, inline: 1, pixel: true, domain: "own-tools.example" });
  expect(requests).toHaveLength(1);
  await page.reload();
  await expect.poll(() => ran(page)).toEqual({ src: 1, inline: 1, pixel: true, domain: "own-tools.example" });
  await expect(page.locator("[data-cookie-consent]")).not.toBeVisible();
});

test("analytics alone runs the analytics tool only; withdrawing it reloads the page and it stays off", async ({ page }) => {
  const requests = await watch(page);
  await page.goto("/");
  await page.locator("[data-consent-customize]").click();
  await page.locator('[data-consent-choices] input[data-consent-category="analytics"]').check();
  await page.locator("[data-consent-save]").click();
  await expect.poll(() => ran(page)).toMatchObject({ src: 1, inline: 1, pixel: false });
  // Withdrawn ("Reject" in the settings): the page reloads, nothing of the tool runs again.
  await page.locator("footer [data-cookie-settings]").click();
  await Promise.all([page.waitForEvent("load"), page.locator("[data-consent-reject]").click()]);
  await page.waitForTimeout(1000);
  expect(await ran(page)).toEqual({ src: 0, inline: 0, pixel: false, domain: null });
  expect(requests).toHaveLength(1);
});

test("the privacy page names the tools by category and says no 'no analytics cookies'", async ({ page }) => {
  await watch(page);
  await page.goto("/privacy");
  const main = page.locator("main");
  await expect(main).toContainText("tools chosen by its owner: Plausible");
  await expect(main).toContainText("tools chosen by its owner: Meta Pixel");
  await expect(main).not.toContainText("does not use analytics or advertising cookies");
});
