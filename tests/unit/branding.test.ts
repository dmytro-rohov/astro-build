import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { PRELOADER_KEY, SEARCH_HOST, brandingOf, factoryLink, heartParts, preloaderHash, preloaderScript } from "../../src/site/branding";
import { cspForSite } from "../../src/site/csp";

// v3.34: the Factory's three marks on a site it built (src/site/branding.ts).
describe("brandingOf", () => {
  it("shows the strip, the tab and the Factory's welcome screen by default", () => {
    expect(brandingOf({})).toEqual({ strip: true, tab: true, preloader: "factory" });
    expect(brandingOf({ factoryCredit: true, preloader: { mode: "factory" } })).toEqual({ strip: true, tab: true, preloader: "factory" });
  });

  it("takes all three away with factoryCredit false (the paid option)", () => {
    expect(brandingOf({ factoryCredit: false })).toEqual({ strip: false, tab: false, preloader: null });
    expect(brandingOf({ factoryCredit: false, preloader: { mode: "factory" } }).preloader).toBeNull();
  });

  it("keeps the site's own welcome screen with or without the Factory's marks, and none on none", () => {
    expect(brandingOf({ preloader: { mode: "own" } }).preloader).toBe("own");
    expect(brandingOf({ factoryCredit: false, preloader: { mode: "own" } }).preloader).toBe("own");
    expect(brandingOf({ preloader: { mode: "none" } })).toEqual({ strip: true, tab: true, preloader: null });
  });
});

describe("factoryLink", () => {
  it("names the site and the place for the Factory's statistics", () => {
    expect(factoryLink("tab", "https://bulka.pl/")).toBe("https://factory.mytko.dev/?utm_source=bulka.pl&utm_medium=tab&utm_campaign=made-with");
    expect(factoryLink("strip", "https://anna.live.factory.mytko.dev")).toContain("utm_source=anna.live.factory.mytko.dev&utm_medium=strip");
  });

  it("leaves the source out when the build knows no URL", () => {
    expect(factoryLink("strip")).toBe("https://factory.mytko.dev/?utm_medium=strip&utm_campaign=made-with");
    expect(factoryLink("tab", "not a url")).toBe("https://factory.mytko.dev/?utm_medium=tab&utm_campaign=made-with");
  });
});

describe("heartParts", () => {
  it("splits a line around its heart", () => {
    expect(heartParts("Tworzymy strony z {heart}")).toEqual(["Tworzymy strony z ", ""]);
    expect(heartParts("Mit {heart} erstellt")).toEqual(["Mit ", " erstellt"]);
    expect(heartParts("{heart} ile yapıldı")).toEqual(["", " ile yapıldı"]);
    expect(heartParts("Witamy")).toEqual(["Witamy", ""]);
  });
});

describe("the welcome screen's switch", () => {
  it("is one line the build cannot change, with its storage key and its time", () => {
    for (const mode of ["factory", "own"] as const) {
      const script = preloaderScript(mode);
      expect(script).not.toMatch(/\n| {2}/);
      expect(script).toContain(PRELOADER_KEY);
      expect(script).toContain("factory-preloading");
      expect(script).toContain("self!==top");
      expect(script).toContain("prefers-reduced-motion");
    }
    expect(preloaderScript("factory")).toContain("setTimeout(end,quick?800:2300)");
    expect(preloaderScript("own")).toContain("setTimeout(end,quick?800:1500)");
    // v3.36: quick for a visitor from a search engine, taken away with the rest.
    expect(preloaderScript("factory")).toContain('r.classList.add("factory-preloader-quick")');
    expect(preloaderScript("factory")).toContain('"factory-preloading","factory-preloader-skip","factory-preloader-quick"');
  });

  it("is allowed by its hash, only on sites that have it", () => {
    const local = { contact: { mode: "local" as const }, pages: [] };
    const hash = `sha256-${createHash("sha256").update(preloaderScript("factory")).digest("base64")}`;
    expect(preloaderHash("factory")).toBe(hash);
    expect(cspForSite(local, "").scriptHashes).toEqual([hash]);
    expect(cspForSite({ ...local, preloader: { mode: "own" } }, "").scriptHashes).toEqual([preloaderHash("own")]);
    expect(cspForSite({ ...local, factoryCredit: false }, "").scriptHashes).toEqual([]);
    expect(cspForSite({ ...local, preloader: { mode: "none" } }, "").scriptHashes).toEqual([]);
  });
});

it("v3.36: the search engines whose visitors get the quick welcome screen", () => {
  for (const host of ["www.google.com", "google.pl", "www.google.co.uk", "www.bing.com", "duckduckgo.com", "search.yahoo.com", "yandex.ru", "www.ecosia.org", "search.brave.com", "search.seznam.cz"]) {
    expect(SEARCH_HOST.test(host), host).toBe(true);
  }
  for (const host of ["facebook.com", "l.instagram.com", "mytko.dev", "googleads.example", "notgoogle.com", "brzytwa.pl"]) expect(SEARCH_HOST.test(host), host).toBe(false);
});
