import { test, expect, PAGES } from "./fixtures";

for (const path of PAGES) {
  test(`${path} renders with valid SEO basics`, async ({ page }) => {
    const response = await page.goto(path);

    expect(response?.status()).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("lang", /.+/);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page).toHaveTitle(/.+/);

    const description = await page.locator('meta[name="description"]').getAttribute("content");
    expect(description?.length).toBeGreaterThan(10);

    // Canonical only on indexable pages (noindex pages such as /contact/sent have none).
    const noindex = /noindex/.test((await page.locator('meta[name="robots"]').getAttribute("content")) ?? "");
    const canonical = page.locator('link[rel="canonical"]');

    if (noindex) {
      await expect(canonical).toHaveCount(0);
    } else {
      await expect(canonical).toHaveAttribute("href", new URL(path, page.url()).toString());
    }

    // Every JSON-LD block must be valid JSON with a schema.org context.
    const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(blocks.length).toBeGreaterThan(0);

    for (const block of blocks) {
      expect(JSON.parse(block)["@context"]).toBe("https://schema.org");
    }
  });
}

test("contact result pages are noindex", async ({ page }) => {
  await page.goto("/contact/sent");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

test.describe("missing page", () => {
  test.use({ allowedErrors: [/status of 404/] });

  test("unknown page returns 404 with noindex", async ({ page }) => {
  const response = await page.goto("/this-page-does-not-exist");

  expect(response?.status()).toBe(404);
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});
});

test("v3.36.3: a file that does not exist is a 404 too, never a server error", async ({ request }) => {
  for (const address of ["/nope.txt", "/security.txt", "/nope.xml"]) {
    const response = await request.get(address);
    expect(response.status(), address).toBe(404);
    expect(response.headers()["x-frame-options"], address).toBe("DENY");
    expect(await response.text(), address).toContain("error-page");
  }
  expect((await request.post("/nope.txt")).status()).toBeLessThan(500);
});

test("trailing slash redirects to the canonical URL", async ({ page }) => {
  await page.goto("/contact/");
  expect(new URL(page.url()).pathname).toBe("/contact");
});

test("robots.txt, sitemap and manifest", async ({ request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Sitemap:");
  expect(robots).toContain("Disallow: /api/");

  const sitemap = await (await request.get("/sitemap-0.xml")).text();
  expect(sitemap).toContain("/contact</loc>");
  expect(sitemap).not.toContain("/contact/sent");
  expect(sitemap).not.toContain("/privacy");
  // v3.12: the home page as in its canonical link, lastmod from the posts' dates.
  expect(sitemap).toMatch(/<loc>https?:\/\/[^<]+\/<\/loc>/);
  expect(sitemap).toMatch(/\/blog\/why-fast-pages-win<\/loc><lastmod>2026-11-12/);

  const manifest = await (await request.get("/site.webmanifest")).json();
  expect(manifest.icons.length).toBeGreaterThan(0);

  for (const icon of ["/favicon.ico", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/apple-touch-icon.png"]) {
    expect((await request.get(icon)).status(), icon).toBe(200);
  }
});

test("Open Graph image is served", async ({ page, request }) => {
  await page.goto("/");
  const url = await page.locator('meta[property="og:image"]').getAttribute("content");
  const response = await request.get(new URL(url!).pathname);

  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toMatch(/^image\//);
});

test("#features anchor exists and only the current page is marked in the menu", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#features")).toHaveCount(1);
  await expect(page.locator('#navbar-menu [aria-current="page"]')).toHaveCount(1);
  await expect(page.locator('#navbar-menu [aria-current="page"]')).toHaveAttribute("href", "/");
});

test("factory signature: source comment, generator and humans.txt", async ({ page, request }) => {
  const response = await page.goto("/");
  const html = (await response?.text()) ?? "";
  expect(html).toMatch(/<!--\n\n {2}┏┳┓/);
  // v3.12: one generator tag, without a version.
  await expect(page.locator('meta[name="generator"]')).toHaveCount(1);
  await expect(page.locator('meta[name="generator"]')).toHaveAttribute("content", "Mytko Website Factory");
  await expect(page.locator('link[rel="author"]')).toHaveAttribute("href", "/humans.txt");

  const humans = await request.get("/humans.txt");
  expect(humans.status()).toBe(200);
  expect(humans.headers()["content-type"]).toContain("text/plain");
  expect(await humans.text()).toContain("Mytko Website Factory");
});

// v3.34: the Factory's marks (src/site/branding.ts): the strip under the footer, the tab at the right edge, the
// welcome screen. The demo site keeps the default (factoryCredit not false, preloader factory).
test("factory marks: the strip under the footer, the tab that opens, the welcome screen once a visit", async ({ page }) => {
  await page.goto("/");
  const strip = page.locator("footer.site-footer ~ .factory-strip a");
  await expect(strip).toHaveAccessibleName("Made with love by Mytko Factory. (opens in a new tab)");
  await expect(strip).toHaveAttribute("href", /^https:\/\/factory\.mytko\.dev\/\?utm_source=.+&utm_medium=strip&utm_campaign=made-with$/);
  await expect(strip).toHaveAttribute("rel", "noopener nofollow");
  await expect(page.locator(".factory-strip")).toHaveAttribute("data-tone", /^(dark|light)$/);

  // Folded at the right edge; the mouse opens it, the call shows; the name says the call first.
  const tab = page.locator("a.factory-tab");
  await expect(tab).toHaveAccessibleName("Want a website like this? Made with love by Mytko Factory. (opens in a new tab)");
  await expect(tab).toHaveAttribute("href", /utm_medium=tab/);
  await expect(tab).not.toHaveAttribute("data-open");
  const folded = await tab.boundingBox();
  const width = page.viewportSize()?.width ?? 0;
  expect(folded && folded.width < 80 && Math.round(folded.x + folded.width) >= width - 24).toBe(true);
  await tab.hover();
  await expect(tab).toHaveAttribute("data-open", "");
  await expect(tab.locator(".factory-tab__body")).toBeVisible();
  await page.mouse.move(10, 10);
  await expect(tab).not.toHaveAttribute("data-open");

  // An automated browser gets no welcome screen, unless the address asks for it (?preloader); it goes by itself.
  expect(await page.evaluate(() => document.documentElement.classList.contains("factory-preloading"))).toBe(false);
  await page.goto("/?preloader");
  await expect(page.locator(".factory-preloader")).toBeVisible();
  await expect(tab).toBeHidden();
  await expect(page.locator(".factory-preloader")).toBeHidden({ timeout: 4000 });
  await expect(tab).toBeVisible();

  // v3.36: from a search engine the quick one: the screen as it ends, gone in under a second.
  await page.goto("/?preloader", { referer: "https://www.google.com/" });
  await expect(page.locator("html")).toHaveClass(/factory-preloader-quick/);
  await expect(page.locator(".factory-preloader")).toBeVisible();
  const shownAt = Date.now();
  await expect(page.locator(".factory-preloader")).toBeHidden({ timeout: 2000 });
  expect(Date.now() - shownAt).toBeLessThan(1500);
  await expect(page.locator("html")).not.toHaveClass(/factory-preloader-quick/);
  await expect(tab).toBeVisible();

  // The privacy page says what the two remember in the browser (sessionStorage, until the tab is closed).
  await page.goto("/privacy");
  await expect(page.getByText(/^Until you close the tab, your browser also remembers \(with no data about you\) that the welcome screen has been shown\. Until you close the tab, .+ Mytko Factory tab .+ slid out once\.$/)).toHaveCount(1);
});

// v3.28.4: the footer's copyright year renews itself: the build's year in the HTML (without JavaScript, crawlers), the
// visitor's on every page once it runs, so a site built one year does not show that year the next.
test("footer: the copyright's year is the visitor's on every page", async ({ page, request }) => {
  await page.clock.setFixedTime(new Date("2031-06-15T12:00:00Z"));

  for (const path of PAGES) {
    expect(await (await request.get(path)).text(), path).toMatch(/<p class="site-footer__copyright">© <span data-year>\d{4}<\/span> /);
    await page.goto(path);
    await expect(page.locator("footer [data-year]"), path).toHaveText("2031");
  }
});

// v3.18: the footer's link to the Factory's form for reporting illegal content (EU DSA notice and action). v3.34: on its
// own at the end of the bottom row.
test("footer: the report content link names the site, opens a new tab and fits a 320 px phone", async ({ page }) => {
  await page.goto("/");
  const report = page.locator("footer .site-footer__report");
  await expect(report).toHaveCount(1);
  // The demo site is in English; the build's SITE_URL is the test server's own URL (playwright.config), so the
  // link names its host: https://factory.mytko.dev/zglos-tresc?site=localhost%3A4330.
  await expect(report).toHaveAccessibleName("Report content (opens in a new tab)");
  await expect(report).toHaveAttribute("href", `https://factory.mytko.dev/zglos-tresc?site=${encodeURIComponent(new URL(page.url()).host)}`);
  await expect(report).toHaveAttribute("target", "_blank");
  await expect(report).toHaveAttribute("rel", "nofollow noopener");

  // The engine's focus ring.
  await report.focus();
  expect(await report.evaluate((element) => getComputedStyle(element).outlineStyle)).toBe("solid");

  // On the engine's own pages too.
  await page.goto("/privacy");
  await expect(page.locator("footer .site-footer__report")).toHaveAttribute("href", /\/zglos-tresc\?site=/);

  // A 320 px phone: the link stays on the screen and the page does not scroll sideways.
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/");
  const box = await page.locator("footer .site-footer__report").boundingBox();
  expect(box && box.x >= 0 && box.x + box.width <= 320).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("blog: posts list with category buttons, post page with BlogPosting and the menu link, RSS feed", async ({ page, request }) => {
  await page.goto("/blog");
  const buttons = page.locator("[data-posts-category]");
  await expect(buttons).toHaveCount(3);
  await page.getByRole("button", { name: "News" }).click();
  await expect(page.locator("#blog-posts [data-post]:visible")).toHaveCount(1);
  await page.getByRole("button", { name: "All" }).click();
  await expect(page.locator("#blog-posts [data-post]:visible")).toHaveCount(2);

  await page.goto("/blog/why-fast-pages-win");
  await expect(page.locator("h1")).toHaveText("Why fast pages win more clients");
  await expect(page.locator('meta[property="og:type"]')).toHaveAttribute("content", "article");
  // v3.12: with the time and the zone (noon in the business time zone).
  await expect(page.locator('meta[property="article:published_time"]')).toHaveAttribute("content", /^2026-11-12T12:00:00[+-]\d\d:\d\d$/);
  const graph = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent()) ?? "{}")["@graph"] as { "@type": string }[];
  expect(graph.map((node) => node["@type"])).toEqual(expect.arrayContaining(["BlogPosting", "BreadcrumbList"]));
  await expect(page.locator('.navbar a[href="/blog"]').first()).toHaveAttribute("aria-current", "true");
  await expect(page.locator(".article-toc a")).not.toHaveCount(0);

  const feed = await request.get("/rss.xml");
  expect(feed.status()).toBe(200);
  // A static file: the server types it by its extension (feed readers take application/xml).
  expect(feed.headers()["content-type"]).toMatch(/xml/);
  const xml = await feed.text();
  expect(xml).toMatch(/<link>https?:\/\/[^<]+\/blog\/why-fast-pages-win<\/link>/);
  expect(xml.match(/<item>/g)).toHaveLength(2);
});
