/**
 * Vite plugin that exposes the validated site to the build:
 * - "virtual:site"                → { site, assets, siteDir, noindex, siteUrl } (server/build code; v3.12 noindex:
 *   the build is a SITE_NOINDEX one, src/config/indexing.ts; v3.18 siteUrl: the origin the build is given,
 *   SITE_URL or meta.url, "" without one)
 * - "virtual:site/analytics"      → { gaId, factory } only, safe to import in browser scripts
 * - "virtual:section-components"  → { sectionComponents } for the variants the site uses
 *   (its components bring their styles, so unused variants add no CSS)
 * - "virtual:layout-components"   → { layoutComponents } the same for the footer variant (and v3.9 the
 *   article layout of a site with a blog)
 * - "virtual:navbar-style"         → imports the style file of the site's navbar variant (v3.5)
 * - "virtual:custom-layouts.css"  → v3.13: the checked, scoped CSS of the custom layouts the site's sections use
 *   (src/sections/custom/css.ts), imported by the custom section's component
 * - "virtual:custom-css.css"      → v3.27.1: the site's own checked button CSS (theme.customCss.buttons) in the last
 *   cascade layer (src/site/custom-css.ts), imported by BaseLayout after the engine's styles; "" without one
 * - "virtual:editor-bridge"       → { EditorBridge, editorOrigin }: the editor preview bridge, only
 *   when the build has an editor origin (v3.6); otherwise null and the bridge is not even imported
 * - "virtual:form-icons"           → v3.27.2 { formIcons }: the drawing of every icon a contact form field may show, by
 *   name (src/site/form-icons.ts), for a preview build's form (ContactForm.astro); {} in other builds
 * The site is re-validated whenever site.json or assets.json change (dev server).
 */
import path from "node:path";
import type { Plugin } from "vite";
import { layoutComponentPaths, navbarStylePaths, sectionComponentPaths } from "./components";
import { loadSite } from "./loader";
import { compileCss } from "../sections/custom/css";
import { customCssModule, siteButtonsCss } from "./custom-css";
import { formIconDrawings } from "./form-icons";
import { CUSTOM_TYPE } from "../sections/custom/layout";
import type { Site } from "./schema/site";
import { gaMeasurementId } from "./ga-id";

const SITE_ID = "virtual:site";
const ANALYTICS_ID = "virtual:site/analytics";
const COMPONENTS_ID = "virtual:section-components";
const LAYOUT_COMPONENTS_ID = "virtual:layout-components";
const NAVBAR_STYLE_ID = "virtual:navbar-style";
const EDITOR_BRIDGE_ID = "virtual:editor-bridge";
const CUSTOM_CSS_ID = "virtual:custom-layouts.css";
const SITE_CSS_ID = "virtual:custom-css.css";
const FORM_ICONS_ID = "virtual:form-icons";
const IDS = [SITE_ID, ANALYTICS_ID, COMPONENTS_ID, LAYOUT_COMPONENTS_ID, NAVBAR_STYLE_ID, EDITOR_BRIDGE_ID, CUSTOM_CSS_ID, SITE_CSS_ID, FORM_ICONS_ID];
const CUSTOM_COMPONENT = "@/sections/custom/Custom.astro";

/** v3.13: the names of the custom layouts the site's sections use. */
const usedCustomLayouts = (site: Site) => [
  ...new Set(site.pages.flatMap((page) => page.sections.filter((section) => section.type === CUSTOM_TYPE).map((section) => section.variant))),
];

/** Imports the components of the section variants used on the site's pages, in registry order. */
function sectionComponentsModule(site: Site): string {
  const used = new Set(site.pages.flatMap((page) => page.sections.map((section) => `${section.type}/${section.variant}`)));
  const files: string[] = [];
  const entries: string[] = [];

  for (const [type, variants] of Object.entries(sectionComponentPaths)) {
    const variantEntries = Object.entries(variants)
      .filter(([variant]) => used.has(`${type}/${variant}`))
      .map(([variant, file]) => {
        // One component may serve several variants: import it once.
        const index = files.includes(file) ? files.indexOf(file) : files.push(file) - 1;
        return `${JSON.stringify(variant)}: Component${index}`;
      });

    if (variantEntries.length > 0) {
      entries.push(`${JSON.stringify(type)}: { ${variantEntries.join(", ")} }`);
    }
  }

  // v3.13: one component draws every custom layout.
  const custom = usedCustomLayouts(site);
  if (custom.length) {
    const index = files.push(CUSTOM_COMPONENT) - 1;
    entries.push(`${JSON.stringify(CUSTOM_TYPE)}: { ${custom.map((name) => `${JSON.stringify(name)}: Component${index}`).join(", ")} }`);
  }

  return [
    ...files.map((file, index) => `import Component${index} from ${JSON.stringify(file)};`),
    `export const sectionComponents = { ${entries.join(", ")} };`,
  ].join("\n");
}

/**
 * Imports the component of each layout element's variant (footer: one per site). v3.9: the article
 * layout only for a site with a blog ("classic" when the site picks none).
 */
function layoutComponentsModule(site: Site): string {
  const entries = Object.entries(layoutComponentPaths).flatMap(([type, variants]) => {
    if (type === "article") return site.blog ? [[type, variants[site.layout.article?.variant ?? "classic"]] as const] : [];
    const variant = site.layout[type as "navbar" | "footer"].variant;
    return [[type, variants[variant]] as const];
  });

  return [
    ...entries.map(([, file], index) => `import Component${index} from ${JSON.stringify(file)};`),
    `export const layoutComponents = { ${entries.map(([type], index) => `${JSON.stringify(type)}: Component${index}`).join(", ")} };`,
  ].join("\n");
}

export function siteVitePlugin(siteDir: string, options: { gaId: string; editorOrigin: string; noindex: boolean; siteUrl: string }): Plugin {
  const resolved = (id: string) => `\0${id}`;

  return {
    name: "mytko-site",
    resolveId(id) {
      if (IDS.includes(id)) {
        return resolved(id);
      }
    },
    load(id) {
      if (!IDS.some((known) => id === resolved(known))) {
        return;
      }

      this.addWatchFile(path.join(siteDir, "site.json"));
      this.addWatchFile(path.join(siteDir, "assets", "assets.json"));

      const { site, assets } = loadSite(siteDir);

      if (id === resolved(ANALYTICS_ID)) {
        // Resolved in astro.config (env/.env override, then site.json), same as the CSP. v3.28.4: checked here, at build
        // time (src/site/ga-id.ts): the browser gets a real ID or "".
        // v3.28: Factory Analytics (site.json analytics.factory): the endpoint, the public site key and the mode only.
        const factory = site.analytics.factory ? { endpoint: site.analytics.factory.endpoint, site: site.analytics.factory.site, mode: site.analytics.factory.mode } : null;
        return `export const gaId = ${JSON.stringify(gaMeasurementId(options.gaId))};\nexport const factory = ${JSON.stringify(factory)};`;
      }

      if (id === resolved(EDITOR_BRIDGE_ID)) {
        // Resolved in astro.config (PREVIEW_EDITOR_ORIGIN): preview builds for the factory editor only.
        return options.editorOrigin
          ? `export { default as EditorBridge } from "@/components/EditorBridge.astro";\nexport const editorOrigin = ${JSON.stringify(options.editorOrigin)};`
          : `export const EditorBridge = null;\nexport const editorOrigin = "";`;
      }

      if (id === resolved(FORM_ICONS_ID)) {
        // v3.27.2: preview builds only; a production page has no icon templates.
        return `export const formIcons = ${JSON.stringify(options.editorOrigin ? formIconDrawings() : {})};`;
      }

      if (id === resolved(CUSTOM_CSS_ID)) {
        return usedCustomLayouts(site)
          .map((name) => compileCss(name, site.customLayouts?.[name]?.css ?? "").css)
          .join("\n");
      }

      if (id === resolved(SITE_CSS_ID)) {
        // v3.27.1: CSS that fails the check is left out; the build says so (and report.json, the loader's warnings).
        const buttonsCss = siteButtonsCss(site.theme);
        if (buttonsCss.warning) this.warn(buttonsCss.warning);
        return customCssModule(buttonsCss);
      }

      if (id === resolved(COMPONENTS_ID)) {
        return sectionComponentsModule(site);
      }

      if (id === resolved(LAYOUT_COMPONENTS_ID)) {
        return layoutComponentsModule(site);
      }

      if (id === resolved(NAVBAR_STYLE_ID)) {
        const file = navbarStylePaths[site.layout.navbar.variant];
        return file ? `import ${JSON.stringify(file)};` : "export {};";
      }

      return [
        `export const site = ${JSON.stringify(site)};`,
        `export const assets = ${JSON.stringify(assets)};`,
        `export const siteDir = ${JSON.stringify(siteDir)};`,
        `export const noindex = ${JSON.stringify(options.noindex)};`,
        `export const siteUrl = ${JSON.stringify(options.siteUrl)};`,
      ].join("\n");
    },
  };
}
