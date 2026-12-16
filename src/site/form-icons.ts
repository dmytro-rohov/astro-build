/**
 * v3.27.2: the drawing of every icon a contact form field may show (the engine's set, Lucide), for the icon templates
 * of a preview build's form (ContactForm.astro, "virtual:form-icons"): the editor shows a field's new icon at once,
 * also one the site's sprite lacks (it holds only the icons the site uses, scripts/build-icons.ts). Node only: read
 * by the build from the lucide-static package, the same files the sprite is made of.
 */
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { ICON_NAMES, lucideName } from "../design-system/icons/library";

/** The inside of an icon's <svg> (its paths, circles…): comments and the white space between tags left out. */
export function svgInner(svg: string): string {
  const inner = /<svg\b[^>]*>([\s\S]*)<\/svg>/.exec(svg.replace(/<!--[\s\S]*?-->/g, ""))?.[1] ?? "";
  return inner.replace(/>\s+</g, "><").trim();
}

/** Every icon of the set by its name: the inside of its <svg> (a 24 by 24 drawing in the stroke of the <svg> around it). */
export function formIconDrawings(): Record<string, string> {
  const require = createRequire(import.meta.url);
  const dir = path.join(path.dirname(require.resolve("lucide-static/package.json")), "icons");
  return Object.fromEntries(ICON_NAMES.map((name) => [name, svgInner(fs.readFileSync(path.join(dir, `${lucideName(name)}.svg`), "utf8"))]));
}
