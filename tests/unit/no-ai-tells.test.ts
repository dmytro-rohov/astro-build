/**
 * v3.28.4: no tells of a generated site: the footer's year renews itself in every language, the GA4 ID is checked at
 * build time, "sparkles" stays valid but is not offered, and the finder of shipped comments (tests/e2e/shipped.ts)
 * tells a comment from a "//" or "/*" that is none.
 */
import { expect, test } from "vitest";
import { ICON_NAMES, OFFERED_ICON_NAMES, UNOFFERED_ICONS } from "../../src/design-system/icons/library";
import { dictionaries } from "../../src/i18n/dictionaries";
import { gaMeasurementId } from "../../src/site/ga-id";
import { loadSite } from "../../src/site/loader";
import { sourceComment } from "../../src/site/signature";
import { cssComments, htmlComments, isSignature, jsComments, shippedComments } from "../e2e/shipped";
import { demoSite, writeSite } from "./helpers";

test("the footer's copyright has one {year} in every language (the footer wraps it in a [data-year])", () => {
  expect(Object.keys(dictionaries).length).toBeGreaterThan(1);
  for (const [language, dictionary] of Object.entries(dictionaries)) {
    expect(dictionary.footer.copyright.split("{year}").length, language).toBe(2);
  }
});

test("the GA4 Measurement ID: a real one, trimmed; anything else, the placeholder included, is none", () => {
  expect(gaMeasurementId(" G-ABC123XYZ ")).toBe("G-ABC123XYZ");
  expect(gaMeasurementId("G-TEST000000")).toBe("G-TEST000000");
  for (const id of ["", "G-XXXXXXXXXX", "UA-12345-1", "G-abc123", "G-", "G-ABC 123"]) expect(gaMeasurementId(id), id).toBe("");
});

test('"sparkles" is not offered to the AI, but a site that has it still validates', () => {
  expect(UNOFFERED_ICONS).toEqual(["sparkles"]);
  expect(ICON_NAMES).toContain("sparkles");
  expect(OFFERED_ICON_NAMES).not.toContain("sparkles");
  expect(OFFERED_ICON_NAMES).toEqual(ICON_NAMES.filter((name) => name !== "sparkles"));

  const site = demoSite();
  const features = site.pages[0].sections.find((section: { type: string }) => section.type === "features");
  features.content.items[0].icon = "sparkles";
  const loaded = loadSite(writeSite(site, { hero: { file: "hero.jpg", alt: "Hero" }, icon: { file: "icon.png", alt: "" } }, ["hero.jpg", "icon.png"]));
  const section = loaded.site.pages[0].sections.find((entry) => entry.type === "features") as { content: { items: { icon?: string }[] } };
  expect(section.content.items[0].icon).toBe("sparkles");
});

test("shipped comments: the finder tells a comment from a // or /* in a string, a template or a regular expression", () => {
  const js = 'const a="http://x/*y*/",b=`//z`,c=/\\/\\//g,d=/\\/*x/;f(a/*1*/);g()//2\nh(/*3*/)/*4*/';
  expect(jsComments(js)).toEqual(["/*1*/", "//2", "/*3*/", "/*4*/"]);
  expect(jsComments('/** doc */function f(){}\n// end')).toEqual(["/** doc */", "// end"]);
  expect(jsComments('var e=`/*`+"//";for(let t of document.querySelectorAll(`[data-year]`))t.textContent=e;')).toEqual([]);

  expect(cssComments('a{background:url(data:image/svg+xml,a//b);content:"/* no */"}')).toEqual([]);
  expect(cssComments("/* x */a{color:red}")).toHaveLength(1);
  expect(cssComments("a{color:red/* y */}")).toHaveLength(1);
  expect(cssComments("a/* z */b{color:red}")).toHaveLength(1);
  expect(cssComments('a{background:url(  x/*y.png)}.b\\/*c{color:red}[title="a\\"/*"]{color:red}')).toEqual([]);
  expect(cssComments("a{color:red}/* open")).toEqual(["/* open"]);

  const signature = sourceComment(dictionaries.en.signature, "Acme");
  expect(isSignature(signature)).toBe(true);
  expect(htmlComments(`<html>${signature}<!-- Open Graph --><p>a</p><!-- open`)).toHaveLength(3);
  expect(shippedComments({ url: "/", kind: "html", text: `<html>${signature}<meta charset="utf-8"><!-- Open Graph -->` })).toEqual(["<!-- Open Graph -->"]);
  expect(shippedComments({ url: "/", kind: "html", text: `<html>${signature}<p>a</p>` })).toEqual([]);
});
