import fs from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";
import { ENGINE_ICONS, ICON_NAMES, icons, lucideName } from "../../src/design-system/icons/library";
import { formIconDrawings, svgInner } from "../../src/site/form-icons";

const LUCIDE = path.resolve("node_modules/lucide-static/icons");

test("every icon of the set exists in lucide-static and has keywords", () => {
  expect(ICON_NAMES.length).toBeGreaterThanOrEqual(100);

  for (const name of ICON_NAMES) {
    expect(fs.existsSync(path.join(LUCIDE, `${lucideName(name)}.svg`)), name).toBe(true);
    expect(icons[name].keywords.split(",").length, name).toBeGreaterThanOrEqual(2);
  }
});

test("the engine's own icons are part of the set", () => {
  for (const name of ENGINE_ICONS) expect(ICON_NAMES).toContain(name);
});

// v3.27.2: a preview build's form draws every icon a field may show from these (ContactForm.astro, "virtual:form-icons").
test("the form icons' drawings: every icon of the set, the inside of its <svg> only", () => {
  expect(svgInner('<!-- x -->\n<svg\n  class="lucide"\n  viewBox="0 0 24 24"\n>\n  <path d="M1 2" />\n  <circle cx="1" />\n</svg>\n')).toBe('<path d="M1 2" /><circle cx="1" />');
  const drawings = formIconDrawings();
  expect(Object.keys(drawings)).toEqual([...ICON_NAMES]);
  for (const [name, drawing] of Object.entries(drawings)) {
    expect(drawing, name).toMatch(/^<(path|circle|rect|line|polyline|polygon|ellipse|g)\b/);
    expect(drawing, name).not.toMatch(/<svg|<!--|<script|\son\w+=/i);
  }
});
