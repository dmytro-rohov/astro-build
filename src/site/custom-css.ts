/**
 * v3.27.1: the site's own CSS for its buttons (site.json theme.customCss.buttons) in the build. It is checked
 * (checkButtonsCss, the same check as the Factory's and the editor bridge's) and read by the CSS minifier the build
 * uses (Lightning CSS, Vite's own), then compiled into the site's style sheet ("virtual:custom-css.css",
 * src/site/vite-plugin.ts, imported by BaseLayout after main.scss) in the last cascade layer, "custom.buttons", so it
 * wins over the engine's own button styles. Never an inline <style>: the CSP stays strict.
 * CSS that fails either is left out with a warning (the loader's warnings, report.json): it never fails the build.
 * Runs in Node (loader, Vite plugin, CLI, tests).
 */
import { createRequire } from "node:module";
import { buttonsCssSheet, checkButtonsCss } from "../design-system/theme/buttons-css";
import type { Site } from "./schema/site";

/** The cascade layers in their order: the first rule of every style sheet (src/styles/abstracts/_layers.scss). */
export const CSS_LAYER_ORDER = "@layer reset, base, components, layout, utilities, state, widgets, tokens, motion, custom;";

/** Lightning CSS's transform: throws what it cannot read. */
export type Minify = (options: { filename: string; code: Uint8Array; minify: boolean }) => unknown;
type MinifyError = { message?: string; loc?: { line: number; column: number } };
let found: Minify | null | undefined;

/** Lightning CSS as Vite resolves it (the build's minifier), else as this module does; null when there is none. */
function minifier(): Minify | null {
  if (found !== undefined) return found;
  const local = createRequire(import.meta.url);
  for (const from of [() => createRequire(local.resolve("vite/package.json")), () => local]) {
    try {
      return (found = (from()("lightningcss") as { transform: Minify }).transform);
    } catch {
      // the next place
    }
  }
  return (found = null);
}

export type SiteButtonsCss = {
  /** What goes into the style sheet ("" for none). */
  css: string;
  /** Why the site's CSS was left out. */
  warning?: string;
};

const WHERE = "theme.customCss.buttons";
const SHOWN_PROBLEMS = 5;

/** The site's button CSS as the build puts it in the style sheet, or why it is left out (`minify`: for tests). */
export function siteButtonsCss(theme: Pick<Site["theme"], "customCss">, minify: Minify | null = minifier()): SiteButtonsCss {
  const source = theme.customCss?.buttons ?? "";
  if (!source.trim()) return { css: "" };

  const { ok, problems } = checkButtonsCss(source);
  if (!ok) {
    const listed = problems
      .slice(0, SHOWN_PROBLEMS)
      .map(({ line, column, code, detail }) => `line ${line}, column ${column}: ${code}${detail ? ` (${detail.slice(0, 60)})` : ""}`)
      .join("; ");
    const more = problems.length > SHOWN_PROBLEMS ? `; ${problems.length - SHOWN_PROBLEMS} more` : "";
    return { css: "", warning: `${WHERE}: left out, the site keeps the engine's button styles: ${listed}${more}.` };
  }

  const css = buttonsCssSheet(source);
  try {
    minify?.({ filename: "custom-buttons.css", code: new TextEncoder().encode(css), minify: true });
  } catch (error) {
    const { message = String(error), loc } = error as MinifyError;
    // The CSS starts on the sheet's second line (after "@layer custom.buttons {").
    const at = loc ? `line ${Math.max(1, loc.line - 1)}: ` : "";
    return { css: "", warning: `${WHERE}: left out, the site keeps the engine's button styles: the CSS minifier cannot read it (${at}${message}).` };
  }
  return { css };
}

/** "virtual:custom-css.css": the layer order, then the site's CSS in its layer (siteButtonsCss); "" for none. */
export function customCssModule({ css }: SiteButtonsCss): string {
  return css ? `${CSS_LAYER_ORDER}\n${css}` : "";
}
