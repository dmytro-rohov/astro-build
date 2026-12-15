// v3.27 Factory Consent, checked on the network (npm run test:consent): nothing optional is requested before the visitor
// allows it, a choice holds, it can be changed and withdrawn. Runs on the consent site (scripts/site/make-consent-site.ts:
// the demo with a YouTube embed and a map), twice: with Google Analytics, and without it (CONSENT_GA=0: embeds only).
import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";

test.skip(!process.env.CONSENT_SITE, "runs with npm run test:consent");

const withAnalytics = process.env.CONSENT_GA !== "0";
const GOOGLE = /googletagmanager\.com|google-analytics\.com/;
const EMBEDS = /youtube-nocookie\.com|youtube\.com|openstreetmap\.org/;

/** Every request the page (and its frames) makes; the embeds' providers answer an empty page (no real traffic). */
async function watch(page: Page) {
  const urls: string[] = [];
  page.on("request", (request) => urls.push(request.url()));
  await page.route(EMBEDS, (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>embed</title>" }));
  return {
    google: () => urls.filter((url) => GOOGLE.test(url)),
    embeds: () => urls.filter((url) => EMBEDS.test(url)),
    clear: () => urls.splice(0),
  };
}

const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("site-consent") ?? "null"));

test("no decision: nothing optional is requested, the embeds wait with their notice", async ({ page }) => {
  const net = await watch(page);
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await expect(page.locator("[data-cookie-consent]")).toBeVisible({ visible: withAnalytics });
  expect(net.google()).toEqual([]);
  expect(net.embeds()).toEqual([]);
  await expect(page.locator("[data-embed] iframe")).toHaveCount(0);
  await expect(page.locator("[data-embed-load]").first()).toBeVisible();
  await expect(page.locator(".s-embed__notice").first()).toContainText("YouTube");
  expect(await stored(page)).toBeNull();
});

test("one embed after its own click: only that provider, only then; nothing remembered", async ({ page }) => {
  const net = await watch(page);
  await page.goto("/");
  await page.locator("[data-embed-load]").first().click();
  await expect(page.locator("[data-embed] iframe")).toHaveCount(1);
  await expect.poll(() => net.embeds().length).toBeGreaterThan(0);
  expect(net.embeds().every((url) => /youtube-nocookie\.com/.test(url))).toBe(true);
  expect(net.google()).toEqual([]);
  expect(await stored(page)).toBeNull();
  net.clear();
  await page.reload();
  await page.waitForLoadState("networkidle");
  expect(net.embeds()).toEqual([]);
});

test("remember at an embed: every embed loads by itself from then on; withdrawn in the settings, nothing loads again", async ({ page }) => {
  const net = await watch(page);
  await page.goto("/");
  const remember = page.locator("[data-consent-remember]").first();
  await expect(remember).toBeVisible();
  await remember.locator("input").check();
  await page.locator("[data-embed-load]").first().click();
  await expect(page.locator("[data-embed] iframe")).toHaveCount(2);
  expect((await stored(page)).categories).toMatchObject({ functional: true, analytics: false, marketing: false });
  expect(net.google()).toEqual([]);

  net.clear();
  await page.reload();
  await expect(page.locator("[data-embed] iframe")).toHaveCount(2);

  // Withdrawn: the page reloads without the frames, and nothing is requested from the providers any more.
  await page.locator("footer [data-cookie-settings]").click();
  await expect(page.locator("[data-cookie-consent]")).toBeVisible();
  await Promise.all([page.waitForEvent("load"), page.locator("[data-consent-reject]").click()]);
  net.clear();
  await page.reload();
  await page.waitForLoadState("networkidle");
  await expect(page.locator("[data-embed] iframe")).toHaveCount(0);
  expect(net.embeds()).toEqual([]);
  expect((await stored(page)).categories.functional).toBe(false);
});

test("choosing categories: functional only loads the embeds, never Google", async ({ page }) => {
  test.skip(!withAnalytics, "the categories are offered by the banner of a site with analytics");
  const net = await watch(page);
  await page.goto("/");
  await page.locator("[data-consent-customize]").click();
  await page.locator('[data-consent-category="functional"]').check();
  await page.locator("[data-consent-save]").click();
  await expect(page.locator("[data-embed] iframe")).toHaveCount(2);
  await page.waitForLoadState("networkidle");
  expect(net.google()).toEqual([]);
  expect((await stored(page)).categories).toMatchObject({ functional: true, analytics: false });
});

test("accept all: Google only after the click; reject all after that: nothing from Google on the next page", async ({ page }) => {
  test.skip(!withAnalytics, "a site without analytics has no banner to accept");
  const net = await watch(page);
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(net.google()).toEqual([]);
  await page.locator("[data-consent-accept]").click();
  await expect.poll(() => net.google().length).toBeGreaterThan(0);
  await expect(page.locator("[data-embed] iframe")).toHaveCount(2);

  await page.locator("footer [data-cookie-settings]").click();
  await Promise.all([page.waitForEvent("load"), page.locator("[data-consent-reject]").click()]);
  net.clear();
  await page.reload();
  await page.waitForLoadState("networkidle");
  expect(net.google()).toEqual([]);
  expect(net.embeds()).toEqual([]);
});

test("a choice for another scope or version asks again and runs nothing meanwhile", async ({ page }) => {
  const net = await watch(page);
  await page.goto("/");
  // Given before the site had its embeds (only analytics was asked about): the functional category is new.
  await page.evaluate(() => localStorage.setItem("site-consent", JSON.stringify({ version: 1, scope: "analytics:Google Analytics", categories: { functional: true, analytics: true, marketing: false }, updatedAt: "2026-12-01T00:00:00.000Z" })));
  net.clear();
  await page.reload();
  await page.waitForLoadState("networkidle");
  expect(net.google()).toEqual([]);
  expect(net.embeds()).toEqual([]);
  if (withAnalytics) await expect(page.locator("[data-cookie-consent]")).toBeVisible();
});
