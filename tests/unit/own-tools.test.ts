// v3.35: the site owner's own tools (site.json analytics.own, src/site/own-tools.ts): what the schema takes, what the
// consent plan asks about, what a waiting script carries, and the privacy page's text in every language.
import { describe, expect, test } from "vitest";
import { availableLanguages, getDictionary } from "../../src/i18n/dictionaries";
import { loadSite, SiteValidationError } from "../../src/site/loader";
import { consentPlan } from "../../src/site/consent";
import { ownProviders, waitingAttributes, type OwnTool } from "../../src/site/own-tools";
import { demoSite, writeSite } from "./helpers";

const plausible: OwnTool = { provider: "Plausible", category: "analytics", scripts: [{ src: "https://plausible.io/js/script.js", attributes: { defer: "", "data-domain": "kwiaty.pl" } }] };
const clarity: OwnTool = { provider: "Microsoft Clarity", category: "analytics", scripts: [{ code: "(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};})(window,document,'clarity','script','abc');" }] };
const pixel: OwnTool = { provider: "Meta Pixel", category: "marketing", scripts: [{ code: "fbq('init','123');" }] };

/** The readable issues of the demo site with these tools (none: it loads). */
function issuesFor(own: unknown) {
  const site = demoSite();
  site.analytics = { ...(site.analytics ?? {}), own };
  try {
    loadSite(writeSite(site, { hero: { file: "hero.jpg", alt: "Hero" }, icon: { file: "icon.png", alt: "" } }, ["hero.jpg", "icon.png"]));
  } catch (error) {
    if (error instanceof SiteValidationError) return error.issues;
    throw error;
  }
  return [];
}

describe("the schema", () => {
  test("a source on https or inline code, the tool's attributes, at most 3 tools", () => {
    expect(issuesFor([plausible, clarity, pixel])).toEqual([]);
    expect(issuesFor([{ ...plausible, scripts: [{ src: "https://plausible.io/js/script.js", module: true }] }])).toEqual([]);
    expect(issuesFor([plausible, clarity, pixel, plausible]).join(" ")).toMatch(/analytics\.own/);
  });

  test("refused: both or neither, http, code that ends its element, other attributes, another category", () => {
    const one = (script: unknown, extra: Record<string, unknown> = {}) => issuesFor([{ provider: "X", category: "analytics", scripts: [script], ...extra }]).join(" ");
    expect(one({ src: "https://x.example/a.js", code: "a()" })).toMatch(/src or inline code/);
    expect(one({})).toMatch(/src or inline code/);
    expect(one({ src: "http://x.example/a.js" })).not.toBe("");
    expect(one({ code: "a()</script><script>b()" })).toMatch(/<\/script/);
    expect(one({ code: "<!-- a" })).toMatch(/<!--/);
    expect(one({ src: "https://x.example/a.js", attributes: { onload: "steal()" } })).toMatch(/attributes\.onload/);
    expect(one({ src: "https://x.example/a.js", attributes: { type: "module" } })).toMatch(/attributes\.type/);
    expect(one({ src: "https://x.example/a.js" }, { category: "necessary" })).not.toBe("");
  });
});

describe("the consent plan and the waiting scripts", () => {
  test("own analytics tools join the analytics category, marketing ones get theirs, both ask on the first visit", () => {
    const site = { pages: [], analytics: { own: [plausible, clarity, pixel] } };
    expect(ownProviders(site, "analytics")).toEqual(["Plausible", "Microsoft Clarity"]);
    expect(ownProviders(site, "marketing")).toEqual(["Meta Pixel"]);
    const plan = consentPlan({ pages: [] }, ["Mytko Factory", ...ownProviders(site, "analytics")], ownProviders(site, "marketing"));
    expect(plan.uses).toEqual([
      { category: "analytics", providers: ["Mytko Factory", "Plausible", "Microsoft Clarity"] },
      { category: "marketing", providers: ["Meta Pixel"] },
    ]);
    expect(plan).toMatchObject({ banner: true, settings: true, scope: "analytics:Mytko Factory,Plausible,Microsoft Clarity|marketing:Meta Pixel" });
    // Only a marketing tool: the banner asks too (it runs without a click of its own).
    expect(consentPlan({ pages: [] }, [], ["Meta Pixel"])).toMatchObject({ banner: true, scope: "marketing:Meta Pixel" });
    expect(consentPlan({ pages: [] }, [])).toMatchObject({ banner: false, settings: false, uses: [] });
  });

  test("a waiting script never runs: text/plain, the engine's markers over the tool's own attributes", () => {
    expect(waitingAttributes(plausible, plausible.scripts[0])).toEqual({
      defer: "", "data-domain": "kwiaty.pl", type: "text/plain", "data-consent-category": "analytics", "data-consent-provider": "Plausible", "data-consent-own": "", "data-src": "https://plausible.io/js/script.js",
    });
    expect(waitingAttributes(pixel, { code: "x()", module: true })).toEqual({ type: "text/plain", "data-consent-category": "marketing", "data-consent-provider": "Meta Pixel", "data-consent-own": "", "data-module": "" });
  });
});

test("every language names the owner's tools of a category in the privacy page", () => {
  expect(availableLanguages).toHaveLength(12);
  for (const lang of availableLanguages) {
    const text = getDictionary(lang).pages.privacy.ownToolsText;
    expect(text, lang).toContain("{category}");
    expect(text, lang).toContain("{providers}");
    expect(text, lang).toMatch(/cookie|çerez/i);
    expect(text, lang).not.toMatch(/—/);
  }
});
