// v3.28: Mytko Factory Analytics on the engine's side: the click classes (src/site/analytics-events.ts), the consent
// plan's provider, the CSP's collector origin, several Google verification codes and the schema; v3.28.1 the banner's
// texts.
import { describe, expect, test } from "vitest";
import { availableLanguages, getDictionary } from "../../src/i18n/dictionaries";
import en from "../../src/i18n/dictionaries/en";
import pl from "../../src/i18n/dictionaries/pl";
import { classify } from "../../src/site/analytics-events";
import { bannerDescription, consentPlan, FACTORY_ANALYTICS_PROVIDER, onlyFactoryAnalytics } from "../../src/site/consent";
import { collectOrigin, cspForSite } from "../../src/site/csp";
import { verificationTags } from "../../src/site/seo";
import { loadSite, SiteValidationError } from "../../src/site/loader";
import { demoSite, writeSite } from "./helpers";

const BASE = "https://firma.pl/oferta";
const link = (href: string, extra: Partial<Parameters<typeof classify>[0]> = {}) => classify({ href, isButton: false, ...extra }, BASE);

describe("click classes", () => {
  test("contact links, never their number or address", () => {
    expect(link("tel:+48123456789")).toEqual({ t: "click_phone" });
    expect(link("mailto:biuro@firma.pl")).toEqual({ t: "click_email" });
    expect(link("https://wa.me/48123456789")).toEqual({ t: "click_whatsapp" });
    expect(link("https://api.whatsapp.com/send?phone=1")).toEqual({ t: "click_whatsapp" });
  });

  test("directions, social networks, booking services, files", () => {
    expect(link("https://www.google.com/maps/dir/?api=1&destination=x")).toEqual({ t: "click_directions", x: "google-maps" });
    expect(link("https://maps.app.goo.gl/abc")).toEqual({ t: "click_directions", x: "google-maps" });
    expect(link("https://maps.apple.com/?q=x")).toEqual({ t: "click_directions", x: "apple-maps" });
    expect(link("https://waze.com/ul?q=x")).toEqual({ t: "click_directions", x: "waze" });
    expect(link("https://www.instagram.com/firma")).toEqual({ t: "click_social", x: "instagram" });
    expect(link("https://m.facebook.com/firma")).toEqual({ t: "click_social", x: "facebook" });
    expect(link("https://booksy.com/pl-pl/123")).toEqual({ t: "click_booking", x: "booksy" });
    expect(link("/cennik.PDF")).toEqual({ t: "click_file", x: "pdf" });
    expect(link("/kontakt", { booking: true })).toEqual({ t: "click_booking", x: "site" });
  });

  test("a call to action is a button, named by its section only", () => {
    expect(link("/kontakt", { isButton: true, section: "hero" })).toEqual({ t: "click_cta", x: "hero" });
    expect(classify({ isButton: true, section: "Pricing <b>" }, BASE)).toEqual({ t: "click_cta", x: "pricingb" });
    expect(link("/kontakt")).toBeNull();
    expect(link("https://example.org/")).toBeNull();
    expect(link("javascript:alert(1)")).toBeNull();
  });
});

describe("consent plan", () => {
  const pages = [{ ...demoSite().pages[0], sections: [] }];
  test("Mytko Factory is asked about in the analytics category, with Google Analytics when both are on", () => {
    expect(consentPlan({ pages } as never, ["Mytko Factory"]).uses).toEqual([{ category: "analytics", providers: ["Mytko Factory"] }]);
    expect(consentPlan({ pages } as never, ["Google Analytics", "Mytko Factory"]).scope).toBe("analytics:Google Analytics,Mytko Factory");
    expect(consentPlan({ pages } as never, ["Mytko Factory"]).banner).toBe(true);
  });
  test("the boolean of 3.27 still means Google Analytics alone", () => {
    expect(consentPlan({ pages } as never, true).scope).toBe("analytics:Google Analytics");
    expect(consentPlan({ pages } as never, false).banner).toBe(false);
  });
});

// v3.28.1: the banner's texts after the privacy review: no "Google Analytics cookies" on a site that has neither.
describe("the banner's texts", () => {
  const pages = [{ ...demoSite().pages[0], sections: [] }];
  const youtube = { id: "video", type: "embed", variant: "default", content: { title: "Film", url: "https://www.youtube.com/embed/dQw4w9WgXcQ" } };
  const withEmbed = [{ ...demoSite().pages[0], sections: [youtube] }];
  const texts = { description: "GA", descriptionFactory: "Factory", descriptionMany: "Many" };

  test("Mytko Factory alone gets descriptionFactory; with Google Analytics or another category the texts of 3.28", () => {
    expect(bannerDescription(consentPlan({ pages } as never, [FACTORY_ANALYTICS_PROVIDER]), texts)).toBe("Factory");
    expect(bannerDescription(consentPlan({ pages } as never, ["Google Analytics", "Mytko Factory"]), texts)).toBe("GA");
    expect(bannerDescription(consentPlan({ pages } as never, ["Google Analytics"]), texts)).toBe("GA");
    expect(bannerDescription(consentPlan({ pages: withEmbed } as never, ["Mytko Factory"]), texts)).toBe("Many");
    expect(bannerDescription(consentPlan({ pages: withEmbed } as never, false), texts)).toBe("Many");
    expect(onlyFactoryAnalytics(consentPlan({ pages } as never, ["Mytko Factory"]))).toBe(true);
    expect(onlyFactoryAnalytics(consentPlan({ pages } as never, ["Google Analytics", "Mytko Factory"]))).toBe(false);
  });

  test("the site's own consent.description still wins", () => {
    const plan = consentPlan({ pages, consent: { description: "Nasz tekst" } } as never, ["Mytko Factory"]);
    expect(bannerDescription(plan, texts)).toBe("Nasz tekst");
  });

  // The category's text already says what it is ("Visit statistics (…)"): the collector keeps its plain name there, as
  // in the scope, in every language (CookieConsent.astro fills {providers} with the plan's providers).
  test("the analytics category's text names the collector plainly, like the scope", () => {
    const plan = consentPlan({ pages: withEmbed } as never, ["Google Analytics", FACTORY_ANALYTICS_PROVIDER]);
    const analytics = plan.uses.find((use) => use.category === "analytics");
    const hint = (text: string) => text.replace("{providers}", analytics?.providers.join(", ") ?? "");
    expect(hint(en.cookies.analyticsText)).toBe("Visit statistics (Google Analytics, Mytko Factory) help us understand how the website is used.");
    expect(hint(pl.cookies.analyticsText)).toBe("Statystyki odwiedzin (Google Analytics, Mytko Factory) pomagają nam zrozumieć, jak korzystasz ze strony.");
    expect(plan.scope).toBe("functional:YouTube|analytics:Google Analytics,Mytko Factory");
    for (const lang of availableLanguages) expect(hint(getDictionary(lang).cookies.analyticsText), lang).not.toMatch(/\([^)]*\(/);
  });

  test("every language has the Factory's banner text", () => {
    expect(availableLanguages).toHaveLength(12);
    for (const lang of availableLanguages) {
      const cookies = getDictionary(lang).cookies;
      expect(cookies.descriptionFactory, lang).toContain("Mytko Factory");
      expect(cookies.descriptionFactory, lang).not.toMatch(/Google/);
      expect(cookies.descriptionFactory, lang).not.toMatch(/\u2014/);
    }
  });
});

describe("CSP", () => {
  const local = { contact: { mode: "local" as const }, pages: [] };
  test("the collector's origin in connect-src only when it is set", () => {
    const analytics = { factory: { endpoint: "https://factory.mytko.dev/api/collect", site: "a".repeat(24), mode: "consent" as const } };
    expect(collectOrigin({ analytics })).toBe("https://factory.mytko.dev");
    expect(cspForSite({ ...local, analytics }, "").directives.find((entry) => entry.startsWith("connect-src"))).toBe("connect-src 'self' https://factory.mytko.dev");
    expect(cspForSite(local, "").directives.find((entry) => entry.startsWith("connect-src"))).toBe("connect-src 'self'");
  });
});

describe("verification", () => {
  test("several Google codes, one tag each, a repeat once", () => {
    const owner = "o".repeat(43);
    const factory = "f".repeat(43);
    expect(verificationTags({ google: [owner, factory, owner], bing: "A".repeat(32) })).toEqual([
      ["google-site-verification", owner], ["google-site-verification", factory], ["msvalidate.01", "A".repeat(32)],
    ]);
    expect(verificationTags({ google: owner })).toEqual([["google-site-verification", owner]]);
  });
});

describe("schema", () => {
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
  test("analytics.factory takes an https endpoint and a public key; the mode defaults to consent", () => {
    expect(issuesFor((site) => { site.analytics = { factory: { endpoint: "https://factory.mytko.dev/api/collect", site: "abcdefghijklmnop1234" } }; })).toEqual([]);
    expect(issuesFor((site) => { site.analytics = { factory: { endpoint: "http://factory.mytko.dev/api/collect", site: "abcdefghijklmnop1234" } }; })).not.toEqual([]);
    expect(issuesFor((site) => { site.analytics = { factory: { endpoint: "https://factory.mytko.dev/api/collect", site: "short" } }; })).not.toEqual([]);
  });
  test("meta.verification.google: one code or up to three", () => {
    expect(issuesFor((site) => { site.meta.verification = { google: ["o".repeat(43), "f".repeat(43)] }; })).toEqual([]);
    expect(issuesFor((site) => { site.meta.verification = { google: ["o".repeat(43), "f".repeat(43), "g".repeat(43), "h".repeat(43)] }; })).not.toEqual([]);
  });
});
