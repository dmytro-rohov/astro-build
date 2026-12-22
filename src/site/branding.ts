/**
 * v3.34: the Factory's three marks on a site it built (the owner, 2026-12-21), in place of the footer's "Powered by"
 * of v3.7-v3.33:
 * - the strip under the footer, "Made with ♥ | Mytko Factory" (src/components/factory/FactoryStrip.astro);
 * - the tab at the screen's right edge, the mark that opens to "Want a website like this?" (FactoryTab.astro);
 * - the welcome screen of a visit's first page (FactoryPreloader.astro, PRELOADER_SCRIPT below).
 * Each comes in a dark and a light version, picked in the browser from what is behind it (src/site/branding-tone.ts).
 * site.factoryCredit false (a paid option) takes all three away; site.preloader chooses the welcome screen: the
 * Factory's (default), the site's own (its logo and a line, a paid option) or none. The "Report content" link, the
 * signature comment, the console note and /humans.txt stay whatever is chosen.
 */
import { createHash } from "node:crypto";
import { FACTORY_URL } from "./signature";
import type { Site } from "./schema/site";

export type PreloaderMode = "factory" | "own";

export type Branding = {
  /** "Made with ♥ | Mytko Factory" under the footer. */
  strip: boolean;
  /** "Want a website like this?" at the right edge. */
  tab: boolean;
  /** The welcome screen, or null for none. */
  preloader: PreloaderMode | null;
};

type BrandingSite = Partial<Pick<Site, "factoryCredit" | "preloader">>;

/** What a site shows: the Factory's marks unless factoryCredit is false; the Factory's welcome screen only with them. */
export function brandingOf(site: BrandingSite): Branding {
  const credit = site.factoryCredit !== false;
  const mode = site.preloader?.mode ?? "factory";
  return {
    strip: credit,
    tab: credit,
    preloader: mode === "own" ? "own" : mode === "factory" && credit ? "factory" : null,
  };
}

/**
 * The Factory's address from a site's strip or tab: utm_source the site's host (when the build knows its URL),
 * utm_medium the place, so the Factory's statistics tell them apart.
 */
export function factoryLink(medium: "strip" | "tab", siteUrl?: string): string {
  const url = new URL(FACTORY_URL);
  let host = "";
  try {
    host = new URL(siteUrl ?? "").host;
  } catch {
    // No URL: no source.
  }
  if (host) url.searchParams.set("utm_source", host);
  url.searchParams.set("utm_medium", medium);
  url.searchParams.set("utm_campaign", "made-with");
  return url.href;
}

/** A dictionary line around its "{heart}": the words before and after the heart icon. */
export function heartParts(line: string): [string, string] {
  const at = line.indexOf("{heart}");
  return at < 0 ? [line, ""] : [line.slice(0, at), line.slice(at + "{heart}".length)];
}

/** sessionStorage key: the welcome screen has been shown in this tab. */
export const PRELOADER_KEY = "mytko-factory:preloader";

/**
 * How long the welcome screen stays, ms (its fade included; the same timeline as _factory-badges.scss). v3.36 quick:
 * for a visitor from a search engine (the owner, 2026-12-22: a search result leads to the content, not to our screen)
 * the screen as it ends, without building itself, then the fade.
 */
export const PRELOADER_MS = { factory: 2300, own: 1500, quick: 800 } as const;

/** v3.36: a referrer host of a search engine (www.google.com, google.co.uk, search.brave.com, bing.com…). */
export const SEARCH_HOST = /(^|\.)(google|bing|yahoo|duckduckgo|yandex|ecosia|qwant|startpage|brave|seznam|baidu|naver)\.[a-z.]+$/;

/**
 * The welcome screen's switch, in the <head> before anything is painted: on the first page of a visit (this tab's
 * storage, like the Factory's own welcome screen), never in a frame (the Factory's editor), for automated browsers,
 * for visitors who reduce motion or without storage (it would come on every page). `?preloader` shows it again (also
 * to an automated browser: the engine's own tests). It
 * only puts a class on <html> (the screen is in the page, FactoryPreloader.astro, hidden without it) and takes it
 * away when the screen's time is up, at once after a click, a key, a wheel or a touch. One line with no double
 * spaces: the CSP hash (cspForSite) is of these exact characters, and nothing in the build may change them.
 */
export function preloaderScript(mode: PreloaderMode): string {
  return (
    "(()=>{const r=document.documentElement;" +
    "try{const again=new URLSearchParams(location.search).has(\"preloader\");" +
    `if(self!==top||matchMedia("(prefers-reduced-motion: reduce)").matches||(!again&&(navigator.webdriver||sessionStorage.getItem("${PRELOADER_KEY}"))))return;` +
    `sessionStorage.setItem("${PRELOADER_KEY}","1")}catch{return}` +
    "let quick=document.referrer.startsWith(\"android-app://com.google\");" +
    `try{quick=quick||/${SEARCH_HOST.source}/.test(new URL(document.referrer).hostname)}catch{}` +
    "r.classList.add(\"factory-preloading\");if(quick)r.classList.add(\"factory-preloader-quick\");" +
    "const off=new AbortController(),end=()=>{off.abort();r.classList.remove(\"factory-preloading\",\"factory-preloader-skip\",\"factory-preloader-quick\");dispatchEvent(new Event(\"factory:preloaded\"))}," +
    "skip=()=>{off.abort();r.classList.add(\"factory-preloader-skip\");setTimeout(end,250)};" +
    "for(const type of[\"pointerdown\",\"keydown\",\"wheel\",\"touchstart\"])addEventListener(type,skip,{signal:off.signal,passive:true});" +
    `setTimeout(end,quick?${PRELOADER_MS.quick}:${PRELOADER_MS[mode]})})();`
  );
}

/** The welcome screen's switch as Astro's CSP wants it ("sha256-…", Astro adds the quotes), for scriptDirective.hashes. */
export function preloaderHash(mode: PreloaderMode): `sha256-${string}` {
  return `sha256-${createHash("sha256").update(preloaderScript(mode)).digest("base64")}`;
}
