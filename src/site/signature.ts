/**
 * v3.7: the Factory signature — small easter eggs every site carries: a comment with ASCII art in
 * the page source, a note in the browser console, /humans.txt and the secret mark in the footer.
 * Each one points to the next. The texts come from the site's dictionary (`t.signature`), so they
 * are in the site's language; the "mytko factory" lockup itself is a brand name. v3.18: next to the
 * footer mark, the link to the Factory's report form (REPORT_URL).
 */
import type { Dictionary } from "@/i18n/dictionaries";

export const FACTORY_URL = "https://factory.mytko.dev";
export const STUDIO_URL = "https://mytko.dev";

/**
 * v3.18: the Factory's form for reporting illegal content on a site it built (EU Digital Services Act, notice and
 * action, art. 16), linked next to the footer signature.
 */
export const REPORT_URL = `${FACTORY_URL}/zglos-tresc`;

/**
 * The report form's link for a site: `?site=<host>` with the host of the URL the build is given (SITE_URL, else
 * meta.url; "virtual:site" siteUrl), so the form knows which site is meant. Without a URL the link has no query.
 */
export function reportUrl(siteUrl?: string): string {
  let host = "";

  try {
    const url = new URL(siteUrl ?? "");
    if (url.protocol === "https:" || url.protocol === "http:") host = url.host;
  } catch {
    // No URL, or not one: the link without the query.
  }

  return host ? `${REPORT_URL}?site=${encodeURIComponent(host)}` : REPORT_URL;
}

/**
 * "mytko factory" in box-drawing letters (toilet, font "future"): only in the page source comment, read in a
 * monospace font there. v3.14.2: not in the console any more (Chrome splits a styled multi-line block per line, so
 * the letters came apart into three big cards).
 */
export const WORDMARK = [
  "┏┳┓╻ ╻╺┳╸╻┏ ┏━┓   ┏━╸┏━┓┏━╸╺┳╸┏━┓┏━┓╻ ╻",
  "┃┃┃┗┳┛ ┃ ┣┻┓┃ ┃   ┣╸ ┣━┫┃   ┃ ┃ ┃┣┳┛┗┳┛",
  "╹ ╹ ╹  ╹ ╹ ╹┗━┛   ╹  ╹ ╹┗━╸ ╹ ┗━┛╹┗╸ ╹",
].join("\n");

type Texts = Dictionary["signature"];

function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);
}

/** v3.14.2: the console note: two small badges on one line, then who built the site and the hint (site language). */
export const CONSOLE_STYLES = {
  brand: "background:#0b110d;color:#c6f04f;font:700 12px/1.7 system-ui,sans-serif;padding:2px 8px;border-radius:6px 0 0 6px",
  love: "background:#c6f04f;color:#0b110d;font:600 12px/1.7 system-ui,sans-serif;padding:2px 8px;border-radius:0 6px 6px 0",
  text: "color:inherit;font-weight:600",
  hint: "color:#8a9a7a;font-style:italic",
} as const;

/** console.info's arguments: the badges "Mytko Factory" and "❤️ with love" (a brand line, never translated), the text, the hint. */
export function consoleSignature(text: string, hint: string): string[] {
  return [`%cMytko Factory%c❤️ with love%c\n\n${text}\n%c${hint}`, CONSOLE_STYLES.brand, CONSOLE_STYLES.love, CONSOLE_STYLES.text, CONSOLE_STYLES.hint];
}

/** The Factory's `<meta name="generator">`. v3.12: no version (it only helps to fingerprint the stack), and no Astro tag. */
export const GENERATOR = "Mytko Website Factory";

/** Text that cannot end or break an HTML comment: no "--" anywhere (a site name could have one). */
export function commentSafe(text: string): string {
  return text.replace(/-(?=-)/g, "- ");
}

/** The comment at the top of every page: the wordmark, who built the site and the hint to the console. */
export function sourceComment(t: Texts, siteName: string): string {
  const lines = [
    "",
    ...WORDMARK.split("\n"),
    "",
    fill(t.comment, { siteName, url: FACTORY_URL }),
    t.commentHint,
    "",
  ];
  return `<!--\n${commentSafe(lines.map((line) => (line ? `  ${line}` : line)).join("\n"))}\n-->`;
}

export type HumansSite = {
  name: string;
  url: string;
  lang: string;
  /** YYYY-MM-DD of the build. */
  updated: string;
  /** v3.32: false when the footer has no mark (site.factoryCredit false): no hint to it. */
  mark?: boolean;
};

/** /humans.txt (humanstxt.org): the site, the people behind it and the hint to the footer mark (when it has one). */
export function humansTxt(t: Texts, site: HumansSite): string {
  const h = t.humans;
  const hint = site.mark === false ? [] : [`/* ${h.secret} */`, `  ${h.hint}`, ""];
  return [
    `/* ${h.team} */`,
    `  ${h.owner}: ${site.name}`,
    `  ${h.website}: ${site.url}`,
    `  ${h.madeWith}: Mytko Website Factory, ${FACTORY_URL}`,
    `  ${h.studio}: Mytko, ${STUDIO_URL}`,
    "",
    `/* ${h.site} */`,
    `  ${h.language}: ${site.lang}`,
    `  ${h.updated}: ${site.updated}`,
    `  ${h.technology}: Astro, TypeScript, Sass`,
    "",
    ...hint,
  ].join("\n");
}
