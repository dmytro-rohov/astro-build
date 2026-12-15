import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { BUTTONS_CSS_Z_INDEX_MAX, checkButtonsCss } from "../../src/design-system/theme/buttons-css";
import { zIndex } from "../../src/design-system/tokens/core/zindex";
import { CSS_LAYER_ORDER, customCssModule, siteButtonsCss } from "../../src/site/custom-css";
import { loadSite } from "../../src/site/loader";
import { SiteSchema } from "../../src/site/schema/site";

const VALID = ".button--primary:hover { letter-spacing: 0.08em; }\n@keyframes button-shine { from { opacity: 1 } to { opacity: 0.8 } }";

/** The demo site with theme.customCss.buttons, in a folder of its own. */
function demoWith(buttons: string | undefined): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "custom-css-"));
  fs.cpSync("sites/_demo", dir, { recursive: true });
  const file = path.join(dir, "site.json");
  const site = JSON.parse(fs.readFileSync(file, "utf8"));
  site.theme = { ...site.theme, ...(buttons === undefined ? {} : { customCss: { buttons } }) };
  fs.writeFileSync(file, JSON.stringify(site));
  return dir;
}

describe("v3.27.1 theme.customCss.buttons in the build", () => {
  test("the layer order is the style sheets' own, the site's CSS last", () => {
    const layers = fs.readFileSync("src/styles/abstracts/_layers.scss", "utf8");
    expect(layers).toContain(CSS_LAYER_ORDER);
    expect(CSS_LAYER_ORDER).toMatch(/, motion, custom;$/);
  });

  test("valid CSS: in the style sheet after the layer order, in the layer custom.buttons, scoped out of the header", () => {
    const scoped = VALID.replace(".button--primary:hover", ".button--primary:hover:not(.site-header *)");
    expect(siteButtonsCss({ customCss: { buttons: VALID } })).toEqual({ css: `@layer custom.buttons {\n${scoped}\n}\n` });
    expect(customCssModule(siteButtonsCss({ customCss: { buttons: VALID } }))).toBe(`${CSS_LAYER_ORDER}\n@layer custom.buttons {\n${scoped}\n}\n`);
  });

  test("no CSS: nothing in the style sheet, no warning", () => {
    for (const theme of [{}, { customCss: {} }, { customCss: { buttons: " \n" } }]) {
      expect(siteButtonsCss(theme)).toEqual({ css: "" });
      expect(customCssModule(siteButtonsCss(theme))).toBe("");
    }
  });

  test("CSS that fails the check: left out with a warning that says where and why", () => {
    const result = siteButtonsCss({ customCss: { buttons: ".button { color: red }\nbody { display: none }\n.button { position: fixed }" } });
    expect(result.css).toBe("");
    expect(result.warning).toBe(
      "theme.customCss.buttons: left out, the site keeps the engine's button styles: line 2, column 1: not-buttons (body); line 3, column 11: position (position: fixed).",
    );
    expect(customCssModule(siteButtonsCss({ customCss: { buttons: "body { display: none }" } }))).toBe("");
  });

  test("CSS the check lets through but the build's CSS minifier cannot read: left out with a warning, never a failed build", () => {
    const refusing = () => {
      throw Object.assign(new Error("Unexpected token Ident(\"bar\")"), { loc: { line: 3, column: 8 } });
    };
    const result = siteButtonsCss({ customCss: { buttons: ".button { color: red }\n@media (hover) { .button { color: blue } }" } }, refusing);
    expect(result).toEqual({ css: "", warning: "theme.customCss.buttons: left out, the site keeps the engine's button styles: the CSS minifier cannot read it (line 2: Unexpected token Ident(\"bar\"))." });
    // The build's own minifier (Lightning CSS) reads what the check lets through.
    expect(siteButtonsCss({ customCss: { buttons: VALID } }).css).not.toBe("");
  });

  test("the schema takes it (no length limit there: too long is a warning too), developers' field only", () => {
    const site = JSON.parse(fs.readFileSync("sites/_demo/site.json", "utf8"));
    site.theme.customCss = { buttons: "x".repeat(10_000) };
    expect(SiteSchema.safeParse(site).success).toBe(true);
    site.theme.customCss = { buttons: VALID, links: "a { color: red }" };
    expect(SiteSchema.safeParse(site).success).toBe(false);
    expect(siteButtonsCss({ customCss: { buttons: "x".repeat(10_000) } }).warning).toMatch(/too-long \(10000\)/);
  });

  test("the loader's warnings (report.json) say it, the site stays valid", () => {
    const valid = demoWith(VALID);
    const invalid = demoWith("* { display: none }");
    try {
      expect(loadSite(valid).warnings.filter((warning) => warning.startsWith("theme.customCss"))).toEqual([]);
      expect(loadSite(invalid).warnings.filter((warning) => warning.startsWith("theme.customCss"))).toEqual([
        "theme.customCss.buttons: left out, the site keeps the engine's button styles: line 1, column 1: not-buttons (*).",
      ]);
    } finally {
      fs.rmSync(valid, { recursive: true, force: true });
      fs.rmSync(invalid, { recursive: true, force: true });
    }
  });

  test("the consent controls stay over the most the CSS may draw, the banner over them", () => {
    const state = fs.readFileSync("src/styles/state/_state.scss", "utf8");
    const rule = /\[data-cookie-settings\]:not\(\[data-cookie-reopen\]\),\s*\[data-consent-remember\]\s*\{([^}]*)\}/.exec(state);
    expect(rule, "the guarantee rule in _state.scss").not.toBeNull();
    // In the layer "state" (before "custom"), important: no later layer moves them.
    const layer = state.slice(0, rule!.index).match(/@layer\s+([\w-]+)\s*\{/g)?.at(-1);
    expect(layer).toBe("@layer state {");
    const layers = CSS_LAYER_ORDER.replace(/^@layer |;$/g, "").split(", ");
    expect(layers.indexOf("state")).toBeLessThan(layers.indexOf("custom"));
    expect(rule![1]).toMatch(/position:\s*relative\s*!important/);
    const z = Number(/z-index:\s*(\d+)\s*!important/.exec(rule![1])?.[1]);
    expect(z).toBeGreaterThan(BUTTONS_CSS_Z_INDEX_MAX);
    expect(z).toBeLessThan(Number(zIndex.toast));
    expect(checkButtonsCss(`.button { z-index: ${BUTTONS_CSS_Z_INDEX_MAX} }`).ok).toBe(true);
    expect(checkButtonsCss(`.button { z-index: ${BUTTONS_CSS_Z_INDEX_MAX + 1} }`).ok).toBe(false);

    // Every control that opens the consent choices: the footer's and the privacy page's (the rule above) and the
    // minimised banner, fixed at the toast level like the banner. A new one: check that it is covered, then list it.
    const files = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? files(path.join(dir, entry.name)) : [path.join(dir, entry.name)]));
    const controls = files("src").filter((file) => file.endsWith(".astro") && fs.readFileSync(file, "utf8").includes("data-cookie-settings"));
    expect(controls.sort()).toEqual(["src/components/CookieConsent.astro", "src/layouts/Footer.astro", "src/pages/privacy.astro"]);
    const consent = fs.readFileSync("src/components/CookieConsent.astro", "utf8");
    for (const name of ["cookie-consent", "cookie-consent-reopen"]) {
      expect(consent, name).toMatch(new RegExp(`\\.${name} \\{\\s*position: fixed;\\s*z-index: var\\(--z-index-toast\\);`));
    }
    expect(consent).toMatch(/class="cookie-consent-reopen"[^>]*data-cookie-reopen/s);
  });
});
