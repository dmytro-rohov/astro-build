import fs from "node:fs";
import path from "node:path";
import { test, expect } from "./fixtures";

/** Every page of the build (the demo runs on the Node server: its pages are in client/). */
const builtPages = () =>
  fs
    .readdirSync(path.join(process.env.OUT_DIR || "dist", "client"), { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".html"))
    .map((file) => `/${file.replace(/(^|\/)index\.html$|\.html$/, "")}`)
    .sort();

const EXPECTED_HEADERS = {
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
  "cross-origin-opener-policy": "same-origin",
};

test("security headers are set on every kind of response", async ({ page, request }) => {
  await page.goto("/");
  const font = await page.locator('link[rel="preload"][as="font"]').getAttribute("href");

  // Prerendered page, prerendered 404, API route and a static file.
  for (const path of ["/", "/this-page-does-not-exist", "/api/contact", font!]) {
    const headers = (await request.get(path)).headers();

    for (const [name, value] of Object.entries(EXPECTED_HEADERS)) {
      expect(headers[name], `${name} on ${path}`).toBe(value);
    }

    expect(headers["permissions-policy"], path).toContain("camera=()");
  }
});

test("pages carry a strict Content Security Policy", async ({ page }) => {
  await page.goto("/");
  const csp = await page.locator('meta[http-equiv="content-security-policy"]').getAttribute("content");

  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("object-src 'none'");
  expect(csp).not.toContain("unsafe-inline");
});

test.describe("v3.37: the policy as a header", () => {
  // The error pages' own status; the fixture fails the test on every CSP violation.
  test.use({ allowedErrors: [/status of (404|500)/] });

  test("every page sends the policy of its <meta>, with frame-ancestors, and nothing of the page is blocked", async ({ page }) => {
    const pages = builtPages();
    expect(pages).toEqual(expect.arrayContaining(["/", "/404", "/500", "/blog", "/contact", "/contact/sent", "/privacy"]));

    for (const address of [...pages, "/this-page-does-not-exist"]) {
      const response = await page.goto(address);
      const meta = await page.locator('meta[http-equiv="content-security-policy"]').getAttribute("content");
      expect(response!.headers()["content-security-policy"], address).toBe(`${meta!.replace(/;$/, "")}; frame-ancestors 'none'`);
    }
  });

  test("the script that stands before the <meta> runs under the header's policy", async ({ page }) => {
    await page.goto("/?preloader", { waitUntil: "commit" });
    await expect(page.locator("html")).toHaveClass(/factory-preloading/);
  });

  test("the API cannot be framed either", async ({ request }) => {
    expect((await request.get("/api/contact")).headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  });
});

test("v3.37: security.txt names the site's address and is valid for less than a year", async ({ request }) => {
  const response = await request.get("/.well-known/security.txt");
  const text = await response.text();
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toBe("text/plain; charset=utf-8");
  expect(text).toContain("Contact: mailto:hello@example.com\n");

  const days = (Date.parse(/^Expires: (.+)$/m.exec(text)![1]) - Date.now()) / 86_400_000;
  expect(days).toBeGreaterThan(1);
  expect(days).toBeLessThan(365);
});

test("hashed assets, fonts and the icon sprite are cached as immutable", async ({ page, request }) => {
  await page.goto("/");

  const urls = [
    await page.locator('link[rel="stylesheet"][href^="/_astro/"]').first().getAttribute("href"),
    await page.locator('link[rel="preload"][as="font"]').getAttribute("href"),
  ];

  // Footer contact icons come from the sprite.
  const sprite = await page.locator("footer svg use").first().getAttribute("href");
  urls.push(sprite!.split("#")[0]);

  for (const url of urls) {
    expect(url).toBeTruthy();
    expect((await request.get(url!)).headers()["cache-control"], url!).toContain("immutable");
  }
});

test("on-demand image endpoint is disabled", async ({ request }) => {
  const response = await request.get("/_image?href=%2Ffavicon.ico&w=4000&h=4000&f=png");
  expect(response.status()).toBe(404);
});

test("no inline style attributes (blocked by CSP)", async ({ page }) => {
  for (const path of ["/", "/contact", "/privacy"]) {
    await page.goto(path);
    const inline = await page.locator("[style]").evaluateAll((elements) =>
      elements.map((element) => element.tagName + "." + element.className),
    );

    expect(inline, path).toEqual([]);
  }
});
