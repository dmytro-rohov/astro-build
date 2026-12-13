// v3.27: what a publisher controls on top of the engine's SEO defaults (src/site/robots.ts, src/site/jsonld.ts,
// the schema's pages[].seo and meta.seo) and the consent plan (src/site/consent.ts).
import { describe, expect, test } from "vitest";
import { loadSite, SiteValidationError } from "../../src/site/loader";
import { normalizeRobotsTxt, robotsContent, robotsTxtProblems, robotsTxtRules } from "../../src/site/robots";
import { graphNode, jsonLdProblems } from "../../src/site/jsonld";
import { consentPlan, scopeCovers, scopeEntries } from "../../src/site/consent";
import { hasSitemap } from "../../src/config/indexing";
import { demoSite, writeSite } from "./helpers";

function issuesFor(change: (site: Record<string, any>) => void): string[] {
  const site = demoSite();
  change(site);
  try {
    loadSite(writeSite(site, { hero: { file: "hero.jpg", alt: "Hero" }, icon: { file: "icon.png", alt: "" } }, ["hero.jpg", "icon.png"]));
  } catch (error) {
    if (error instanceof SiteValidationError) return error.issues;
    throw error;
  }
  return [];
}

describe("robots meta", () => {
  test("the default stays the v3.12 one; noindex pages only say noindex and follow", () => {
    expect(robotsContent(false)).toBe("index, follow, max-image-preview:large");
    expect(robotsContent(true)).toBe("noindex, follow");
    expect(robotsContent(true, { nofollow: true, noarchive: true })).toBe("noindex, nofollow");
  });

  test("a page's directives", () => {
    expect(robotsContent(false, { nofollow: true, noarchive: true, nosnippet: true, noimageindex: true, maxSnippet: 120, maxImagePreview: "standard" }))
      .toBe("index, nofollow, noarchive, nosnippet, noimageindex, max-snippet:120, max-image-preview:standard");
    expect(robotsContent(false, { maxSnippet: -1 })).toBe("index, follow, max-snippet:-1, max-image-preview:large");
  });
});

describe("robots.txt", () => {
  test("a proper file has no problems and keeps its rules", () => {
    const text = "# ours\nUser-agent: *\nAllow: /\nDisallow: /drafts/\n\nUser-agent: GPTBot\nDisallow: /\n\nSitemap: https://example.com/sitemap-index.xml\n";
    expect(robotsTxtProblems(text)).toEqual([]);
    expect(robotsTxtRules(text).map((rule) => `${rule.field}=${rule.value}`)).toEqual([
      "user-agent=*", "allow=/", "disallow=/drafts/", "user-agent=GPTBot", "disallow=/", "sitemap=https://example.com/sitemap-index.xml",
    ]);
  });

  test("what crawlers would misread is refused, with its line", () => {
    expect(robotsTxtProblems("Disallow: /x")).toEqual([{ line: 1, message: "Disallow before any User-agent line." }]);
    expect(robotsTxtProblems("User-agent: *\nDisallow: private")[0]).toEqual({ line: 2, message: 'Disallow path must start with "/" or "*".' });
    expect(robotsTxtProblems("User-agent: *\nSitemap: /sitemap.xml")[0].message).toMatch(/absolute/);
    expect(robotsTxtProblems("User-agent: *\n<script>alert(1)</script>")[0].message).toMatch(/Not a robots.txt rule/);
    expect(robotsTxtProblems("User-agent: *\nAllow: /\u0007")[0].message).toMatch(/control/);
    expect(robotsTxtProblems("x".repeat(20_000))[0].message).toMatch(/longer than/);
  });

  test("unknown fields are kept (crawlers ignore them)", () => {
    expect(robotsTxtProblems("User-agent: *\nNoindex: /x\nHost: example.com")).toEqual([]);
  });

  test("served with \\n line ends and one final newline", () => {
    expect(normalizeRobotsTxt("User-agent: * \r\nAllow: /\r\n\r\n\r\n")).toBe("User-agent: *\nAllow: /\n");
  });

  test("site.json takes only a valid robots.txt", () => {
    expect(issuesFor((site) => (site.meta.seo = { robotsTxt: "User-agent: *\nAllow: /\n" }))).toEqual([]);
    expect(issuesFor((site) => (site.meta.seo = { robotsTxt: "Allow: /" }))[0]).toMatch(/^meta\.seo\.robotsTxt: Line 1: Allow before any User-agent/);
  });

  test("a sitemap only for a published, indexable site that keeps it", () => {
    expect(hasSitemap(false, { noindex: false, sitemap: true })).toBe(true);
    expect(hasSitemap(true, { noindex: false, sitemap: true })).toBe(false);
    expect(hasSitemap(false, { noindex: true, sitemap: true })).toBe(false);
    expect(hasSitemap(false, { noindex: false, sitemap: false })).toBe(false);
  });
});

describe("a page's own SEO settings", () => {
  test("description, canonical, directives, sitemap, social texts", () => {
    expect(issuesFor((site) => {
      site.pages[0].seo = {
        title: "A title of the home page that is longer than sixty characters on purpose",
        description: "Short.",
        canonical: "https://other.example.com/original",
        robots: { nofollow: true, maxImagePreview: "standard" },
        sitemap: false,
        social: { title: "Shared title", description: "Shared text" },
      };
    })).toEqual([]);
  });

  test("a canonical must be an absolute https URL", () => {
    expect(issuesFor((site) => (site.pages[0].seo = { canonical: "/other" }))[0]).toMatch(/^pages\[0\]\.seo\.canonical: Must be an https:\/\/ URL/);
    expect(issuesFor((site) => (site.pages[0].seo = { canonical: "javascript:alert(1)" }))[0]).toMatch(/^pages\[0\]\.seo\.canonical: /);
  });

  test("a title over 100 characters or with a line break is refused", () => {
    expect(issuesFor((site) => (site.pages[0].seo = { title: "x".repeat(101) }))[0]).toMatch(/^pages\[0\]\.seo\.title: /);
    expect(issuesFor((site) => (site.pages[0].seo = { description: "two\nlines" }))[0]).toMatch(/single line/);
  });

  test("unknown robots directives are refused", () => {
    expect(issuesFor((site) => (site.pages[0].seo = { robots: { unavailableAfter: "2027-01-01" } }))[0]).toMatch(/^pages\[0\]\.seo\.robots: Unrecognized key/);
  });
});

describe("own structured data", () => {
  const service = { "@context": "https://schema.org", "@type": "Service", name: "Haircut" };

  test("schema.org nodes with a type pass; their @context goes, the graph has one", () => {
    expect(jsonLdProblems([service, { "@type": ["Thing", "Place"], name: "x" }])).toEqual([]);
    expect(graphNode(service)).toEqual({ "@type": "Service", name: "Haircut" });
    expect(issuesFor((site) => (site.meta.seo = { jsonLd: [service] }))).toEqual([]);
    expect(issuesFor((site) => (site.pages[0].seo = { jsonLd: [service] }))).toEqual([]);
  });

  test("no type, another vocabulary, a @graph, too deep or too many: refused", () => {
    expect(jsonLdProblems([{ name: "x" }])[0]).toMatch(/needs "@type"/);
    expect(jsonLdProblems([{ "@context": "https://example.com/vocab", "@type": "X" }])[0]).toMatch(/only the schema\.org/);
    expect(jsonLdProblems([{ "@type": "X", "@graph": [] }])[0]).toMatch(/not inside "@graph"/);
    let deep: Record<string, unknown> = { "@type": "Thing" };
    for (let level = 0; level < 15; level += 1) deep = { "@type": "Thing", about: deep };
    expect(jsonLdProblems([deep])[0]).toMatch(/nested deeper/);
    expect(jsonLdProblems(Array.from({ length: 21 }, () => ({ "@type": "Thing" })))[0]).toMatch(/At most 20/);
    expect(issuesFor((site) => (site.meta.seo = { jsonLd: [{ name: "x" }] }))[0]).toMatch(/^meta\.seo\.jsonLd: Node 1: needs "@type"/);
  });
});

describe("consent plan", () => {
  const site = demoSite();
  const youtube = { id: "video", type: "embed", variant: "default", content: { title: "Film", url: "https://www.youtube.com/embed/dQw4w9WgXcQ" } };

  test("no analytics, no embeds: nothing to ask, no banner", () => {
    const plan = consentPlan({ pages: [{ ...site.pages[0], sections: [] }] } as never, false);
    expect(plan).toMatchObject({ uses: [], banner: false, settings: false, scope: "", version: 1, position: "bottom", tone: "inverse" });
  });

  test("embeds alone: no first-visit banner (each asks at the embed), but settings to remember, change or withdraw", () => {
    const plan = consentPlan({ pages: [{ ...site.pages[0], sections: [youtube] }] } as never, false);
    expect(plan.uses).toEqual([{ category: "functional", providers: ["YouTube"] }]);
    expect(plan.banner).toBe(false);
    expect(plan.settings).toBe(true);
  });

  test("analytics asks; with embeds both categories are offered", () => {
    const plan = consentPlan({ pages: [{ ...site.pages[0], sections: [youtube] }], consent: { version: 2, position: "bottom-end", tone: "surface", title: "Cookies" } } as never, true);
    expect(plan).toMatchObject({ banner: true, settings: true });
    expect(plan.uses.map((use) => use.category)).toEqual(["functional", "analytics"]);
    expect(plan.scope).toBe("functional:YouTube|analytics:Google Analytics");
    expect(plan).toMatchObject({ version: 2, position: "bottom-end", tone: "surface", title: "Cookies" });
  });

  test("a choice covers the site until something new is asked about", () => {
    expect(scopeEntries("functional:YouTube,Vimeo|analytics:Google Analytics")).toEqual(["functional:YouTube", "functional:Vimeo", "analytics:Google Analytics"]);
    expect(scopeCovers("analytics:Google Analytics|functional:YouTube", "analytics:Google Analytics")).toBe(true);
    expect(scopeCovers("analytics:Google Analytics", "analytics:Google Analytics|functional:YouTube")).toBe(false);
    expect(scopeCovers("", "")).toBe(true);
  });

  test("the banner's look is checked; its choices cannot be removed", () => {
    expect(issuesFor((site) => (site.consent = { position: "bottom-start", tone: "surface", version: 3, title: "Cookies", description: "Two\nlines." }))).toEqual([]);
    expect(issuesFor((site) => (site.consent = { position: "top" }))[0]).toMatch(/^consent\.position: /);
    expect(issuesFor((site) => (site.consent = { hideReject: true }))[0]).toMatch(/^consent: Unrecognized key/);
  });
});

describe("a blog post's own SEO settings (the same controls as a page's)", () => {
  test("canonical, directives, sitemap, social, JSON-LD, a longer description", () => {
    expect(issuesFor((site) => {
      site.blog.posts[0].seo = {
        description: "Krótko.",
        canonical: "https://example.com/original",
        robots: { noarchive: true },
        sitemap: false,
        social: { title: "Shared" },
        jsonLd: [{ "@type": "HowTo", name: "x" }],
      };
    })).toEqual([]);
    expect(issuesFor((site) => (site.blog.posts[0].seo = { canonical: "http://example.com" }))[0]).toMatch(/^blog\.posts\[0\]\.seo\.canonical: /);
  });
});

