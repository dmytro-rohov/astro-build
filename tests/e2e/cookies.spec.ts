import { test, expect } from "./fixtures";

// v3.27: one record per site for every category (scripts/consent.ts); before it only the analytics choice.
const STORAGE_KEY = "site-consent";
const LEGACY_KEY = "site-analytics-consent";

test.describe("cookie consent", () => {
  test("banner shows on first visit without taking focus", async ({ page }) => {
    await page.goto("/");

    const banner = page.locator("[data-cookie-consent]");
    await expect(banner).toBeVisible();
    expect(await page.evaluate(() => document.activeElement?.tagName)).toBe("BODY");
    await expect(page.locator("script[data-ga-measurement-id]")).toHaveCount(0);
  });

  test("reject stores the choice and does not load analytics", async ({ page }) => {
    await page.goto("/");
    await page.locator("[data-consent-reject]").click();

    await expect(page.locator("[data-cookie-consent]")).toBeHidden();
    await expect(page.locator("script[data-ga-measurement-id]")).toHaveCount(0);

    const stored = await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY);
    expect(JSON.parse(stored ?? "{}").categories).toEqual({ functional: false, analytics: false, marketing: false });

    await page.reload();
    await expect(page.locator("[data-cookie-consent]")).toBeHidden();
  });

  test("accept loads analytics only after consent", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("script[data-ga-measurement-id]")).toHaveCount(0);

    await page.locator("[data-consent-accept]").click();

    await expect(page.locator("[data-cookie-consent]")).toBeHidden();
    await expect(page.locator("script[data-ga-measurement-id]")).toHaveCount(1);
  });

  test("consent can be changed from the footer", async ({ page }) => {
    await page.goto("/");
    await page.locator("[data-consent-reject]").click();

    await page.locator("footer [data-cookie-settings]").click();

    const banner = page.locator("[data-cookie-consent]");
    await expect(banner).toBeVisible();
    await expect(banner).toBeFocused();
  });

  // v3.12 (WCAG 2.4.11, 2.4.3).
  test("the banner comes right after the skip link; Escape minimises it to a button that brings it back", async ({ page }) => {
    await page.goto("/");
    const banner = page.locator("[data-cookie-consent]");
    await expect(banner).toBeVisible();

    await page.keyboard.press("Tab");
    await expect(page.locator(".skip-link")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(banner.locator(".cookie-consent__privacy-link")).toBeFocused();
    // Its title names the region without adding a heading to the page.
    await expect(banner.locator("h2")).toHaveCount(0);

    await page.keyboard.press("Escape");
    await expect(banner).toBeHidden();
    const reopen = page.locator("[data-cookie-reopen]");
    await expect(reopen).toBeFocused();
    // No choice was made: nothing stored, the next page shows only the small button.
    expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBeNull();
    await page.reload();
    await expect(reopen).toBeVisible();
    await expect(banner).toBeHidden();

    await reopen.click();
    await expect(banner).toBeVisible();
    await expect(banner).toBeFocused();
  });

  test("a choice made from Cookie settings returns focus there", async ({ page }) => {
    await page.goto("/");
    await page.locator("[data-consent-reject]").click();

    const settings = page.locator("footer [data-cookie-settings]");
    await settings.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("[data-cookie-consent]")).toBeFocused();

    await page.locator("[data-consent-accept]").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("[data-cookie-consent]")).toBeHidden();
    await expect(settings).toBeFocused();
  });

  test("while it is shown, focused elements scroll above it", async ({ page }) => {
    await page.goto("/");
    const banner = page.locator("[data-cookie-consent]");
    await expect(banner).toBeVisible();

    await expect.poll(() => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom) || 0)).toBeGreaterThan(0);
    const padding = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom));
    const box = await banner.boundingBox();
    const viewport = page.viewportSize();
    expect(padding).toBeGreaterThanOrEqual((viewport?.height ?? 0) - (box?.y ?? 0));
    // Never taller than the screen; the page has room to scroll its last elements above it.
    expect(box?.height ?? 0).toBeLessThanOrEqual(viewport?.height ?? 0);
    expect(await page.evaluate(() => parseFloat(getComputedStyle(document.body).paddingBottom))).toBeGreaterThan(0);

    await page.locator("[data-consent-reject]").click();
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).scrollPaddingBottom)).toBe("auto");
  });

  test("reject and accept buttons have the same visual weight", async ({ page }) => {
    await page.goto("/");

    const styles = await page.locator("[data-cookie-consent] button").evaluateAll((buttons) =>
      buttons.map((button) => {
        const style = getComputedStyle(button);
        return `${style.backgroundColor}|${style.color}|${style.fontSize}`;
      }),
    );

    expect(new Set(styles).size).toBe(1);
  });

  // v3.27: Factory Consent.
  test("a choice stored before v3.27 still counts (analytics only)", async ({ page }) => {
    await page.goto("/");
    await page.evaluate((key) => localStorage.setItem(key, JSON.stringify({ status: "granted", version: 1, updatedAt: "2026-11-01T00:00:00.000Z" })), LEGACY_KEY);
    await page.reload();
    await expect(page.locator("[data-cookie-consent]")).toBeHidden();
    await expect(page.locator("script[data-ga-measurement-id]")).toHaveCount(1);
  });

  test("a choice given for another version asks again", async ({ page }) => {
    await page.goto("/");
    const scope = await page.locator("[data-cookie-consent]").getAttribute("data-consent-scope");
    await page.evaluate(([key, given]) => localStorage.setItem(key!, JSON.stringify({ version: 99, scope: given, categories: { functional: false, analytics: true, marketing: false }, updatedAt: "2026-12-01T00:00:00.000Z" })), [STORAGE_KEY, scope]);
    await page.reload();
    await expect(page.locator("[data-cookie-consent]")).toBeVisible();
    await expect(page.locator("script[data-ga-measurement-id]")).toHaveCount(0);
  });

  test("withdrawn analytics stops: the page reloads without it and its cookies go", async ({ page }) => {
    await page.goto("/");
    await page.locator("[data-consent-accept]").click();
    await expect(page.locator("script[data-ga-measurement-id]")).toHaveCount(1);
    await page.evaluate(() => { document.cookie = "_ga=GA1.1.1.1; Path=/"; });

    await page.locator("footer [data-cookie-settings]").click();
    await Promise.all([page.waitForEvent("load"), page.locator("[data-consent-reject]").click()]);
    await expect(page.locator("script[data-ga-measurement-id]")).toHaveCount(0);
    expect(await page.evaluate(() => document.cookie)).not.toContain("_ga=");
  });

  test("a script waiting for a category runs only once it is allowed", async ({ page }) => {
    await page.route("**/consent-test.js", (route) => route.fulfill({ status: 200, contentType: "text/javascript", body: "document.documentElement.dataset.consentTest = 'ran';" }));
    await page.goto("/");
    await page.evaluate(() => {
      const waiting = document.createElement("script");
      waiting.type = "text/plain";
      waiting.dataset.consentCategory = "analytics";
      waiting.dataset.src = "/consent-test.js";
      document.body.append(waiting);
    });
    await expect(page.locator('script[src="/consent-test.js"]')).toHaveCount(0);
    expect(await page.evaluate(() => window.siteConsent?.has("analytics"))).toBe(false);

    await page.locator("[data-consent-accept]").click();
    await expect(page.locator('script[src="/consent-test.js"]')).toHaveCount(1);
    await expect(page.locator("html")).toHaveAttribute("data-consent-test", "ran");
    expect(await page.evaluate(() => window.siteConsent?.has("analytics"))).toBe(true);
  });
});
