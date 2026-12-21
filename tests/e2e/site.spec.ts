/**
 * Tests for ANY site built from site.json (SITE_DIR): every page loads with one
 * h1 and valid JSON-LD, nothing overflows at phone/tablet/desktop widths, axe
 * passes, v3.18 the footer's report content link names the site, v3.28.4 the footer's year is the visitor's and
 * no comment ships but the Factory signature. Used for the
 * generated catalog (every variant with min/max content, scripts/site/test-catalog.sh)
 * and the fixture sites (scripts/site/test-fixtures.sh).
 * Runs only when SITE_SMOKE=1.
 */
import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "./fixtures";
import { focusRingProblems } from "./focus-ring";
import { shippedComments, shippedFiles, htmlComments, isSignature } from "./shipped";

const enabled = process.env.SITE_SMOKE === "1";
const siteDir = path.resolve(process.env.SITE_DIR ?? ".generated/catalog");
// Pages and v3.9 the blog's posts (each one is a page of its own).
const siteJson = enabled ? JSON.parse(fs.readFileSync(path.join(siteDir, "site.json"), "utf8")) : { pages: [] };
const pages: { slug: string }[] = [
  ...siteJson.pages,
  ...(siteJson.blog?.posts ?? []).map((post: { slug: string }) => ({ slug: `${siteJson.blog.path ?? "/blog"}/${post.slug}` })),
];

test.describe(`site ${path.basename(siteDir)}`, () => {
  test.skip(!enabled, "set SITE_SMOKE=1 with SITE_DIR pointing at a site directory");
  test.use({ viewport: { width: 1440, height: 900 } });

  // v3.18: in every footer layout, the report content link (EU DSA notice and action) names the site by the host of
  // the URL the build is given (playwright.config: SITE_URL).
  test("footer: the report content link names the site", async ({ page }) => {
    await page.goto("/");
    const report = page.locator("footer .site-footer__report");
    await expect(report).toHaveCount(1);
    await expect(report).toBeVisible();
    await expect(report).toHaveAttribute("href", `https://factory.mytko.dev/zglos-tresc?site=${encodeURIComponent(new URL(page.url()).host)}`);
    await expect(report).toHaveAttribute("rel", "nofollow noopener");
  });

  // v3.34: site.factoryCredit false: no strip under the footer, no tab, no Factory welcome screen; the report link
  // above stays. The strip and the tab are on the screen without sideways scrolling.
  test("the Factory's marks as the site says", async ({ page }) => {
    await page.goto("/?preloader");
    const shown = siteJson.factoryCredit !== false;
    const own = siteJson.preloader?.mode === "own";
    await expect(page.locator(".factory-strip")).toHaveCount(shown ? 1 : 0);
    await expect(page.locator("a.factory-tab")).toHaveCount(shown ? 1 : 0);
    await expect(page.locator(".factory-preloader--factory")).toHaveCount(shown && !own && siteJson.preloader?.mode !== "none" ? 1 : 0);
    if (shown) {
      await expect(page.locator(".factory-strip")).toHaveAttribute("data-tone", /^(dark|light)$/);
      await expect(page.locator("a.factory-tab")).toBeVisible({ timeout: 5000 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1440);
    }
  });

  // v3.28.4: in every footer layout and language the copyright's year renews itself: the build's year in the HTML
  // (without JavaScript), the visitor's once the page runs.
  test("footer: the copyright's year is the visitor's", async ({ page, request }) => {
    expect(await (await request.get("/")).text()).toMatch(/<span data-year>\d{4}<\/span>/);
    await page.clock.setFixedTime(new Date("2031-06-15T12:00:00Z"));
    await page.goto("/");
    await expect(page.locator("footer .site-footer__copyright [data-year]")).toHaveText("2031");
  });

  // v3.28.4: no comment in the pages, their scripts and styles but the Factory signature (tests/e2e/shipped.ts).
  test("the build ships no comments but the Factory signature", async ({ request }) => {
    for (const file of await shippedFiles(request, pages.map((entry) => entry.slug))) {
      expect(shippedComments(file), file.url).toEqual([]);
      if (file.kind === "html") expect(htmlComments(file.text).filter(isSignature), file.url).toHaveLength(1);
    }
  });

  for (const { slug } of pages) {
    test(`${slug}: loads with one h1, valid JSON-LD and unique ids`, async ({ page }) => {
      const response = await page.goto(slug);
      expect(response?.status()).toBe(200);
      await expect(page.locator("h1")).toHaveCount(1);

      for (const block of await page.locator('script[type="application/ld+json"]').allTextContents()) {
        expect(JSON.parse(block)["@context"]).toBe("https://schema.org");
      }

      // Duplicate ids break the skip link, aria-controls and <label for>.
      const duplicates = await page.evaluate(() => {
        const ids = [...document.querySelectorAll("[id]")].map((element) => element.id);
        return [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
      });
      expect(duplicates, "duplicate ids").toEqual([]);
    });

    // v3.12 (WCAG 2.4.7, 1.4.11): also on brand-colored panels, where a ring in the accent color would vanish.
    test(`${slug}: every focus ring shows with 3:1 against its background`, async ({ page }) => {
      // Every keyboard stop of a long page (the catalog's twenty sections at their maximum).
      test.setTimeout(120_000);
      await page.goto(slug);
      await page.waitForTimeout(400);
      expect(await focusRingProblems(page)).toEqual([]);
    });

    test(`${slug}: nothing overflows at 320, 768 and 1440 px`, async ({ page }) => {
      for (const width of [320, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(slug);

        const problems = await page.evaluate(() => {
          const found: string[] = [];
          const root = document.documentElement;

          if (root.scrollWidth > root.clientWidth + 1) {
            found.push(`page scrolls horizontally (${root.scrollWidth} > ${root.clientWidth})`);
          }

          for (const section of document.querySelectorAll<HTMLElement>("[data-section-type]")) {
            const container = section.querySelector<HTMLElement>(".container");
            if (!container) continue;

            const box = container.getBoundingClientRect();

            // A collapsed container (e.g. the section itself turned into a grid) is a layout bug too.
            const expected = Math.min(section.clientWidth - 64, 560);
            if (box.width < expected) {
              found.push(`${section.id}: container is only ${Math.round(box.width)}px wide (expected at least ${expected}px)`);
              continue;
            }

            for (const element of container.querySelectorAll<HTMLElement>("*")) {
              // Items of a slider scroll sideways inside its track by design (the track itself must fit).
              if (element.closest("[aria-hidden='true'], .visually-hidden, .visually-hidden-inline, svg, [data-slider-track] > *")) continue;

              const rect = element.getBoundingClientRect();
              if (!rect.width || !rect.height) continue;

              if (rect.left < box.left - 1 || rect.right > box.right + 1) {
                found.push(`${section.id}: <${element.tagName.toLowerCase()} class="${element.className}"> sticks out of the container`);
                break;
              }
            }
          }

          // v3.9: a blog post's page is not a section: nothing in it may stick out of the screen.
          for (const article of document.querySelectorAll<HTMLElement>("[data-overflow-check]")) {
            for (const element of article.querySelectorAll<HTMLElement>("*")) {
              if (element.closest("[aria-hidden='true'], .visually-hidden, .visually-hidden-inline, svg, [data-slider-track] > *")) continue;

              const rect = element.getBoundingClientRect();
              if (!rect.width || !rect.height) continue;

              if (rect.left < -1 || rect.right > root.clientWidth + 1) {
                found.push(`article: <${element.tagName.toLowerCase()} class="${element.className}"> sticks out of the screen`);
                break;
              }
            }
          }

          return found;
        });

        expect(problems, `width ${width}px`).toEqual([]);
      }
    });

    // v3.13: every before/after compare (custom sections) turns live and its slider moves the line.
    test(`${slug}: before/after compares move with their slider`, async ({ page }) => {
      await page.goto(slug);
      const compares = page.locator("[data-compare]");
      const count = await compares.count();
      test.skip(count === 0, "no compare on this page");

      for (let index = 0; index < count; index++) {
        const compare = compares.nth(index);
        await expect(compare).toHaveClass(/compare--live/);
        await compare.locator("[data-compare-range]").focus();
        await page.keyboard.press("End");
        await expect.poll(() => compare.locator(".compare__item--after").evaluate((element) => getComputedStyle(element).clipPath)).toContain("100%");
      }
    });

    test(`${slug}: no WCAG AA violations`, async ({ page }) => {
      await page.goto(slug);
      await page.waitForTimeout(300);

      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      expect(results.violations.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`)).toEqual([]);
    });
  }
});
