/**
 * Loads and validates a site directory (SITE_DIR): site.json + assets/assets.json.
 * Runs in Node (astro.config, build scripts, CLI, tests) — no Vite or Astro imports.
 * Any problem throws a SiteValidationError with one readable line per issue.
 */
import fs from "node:fs";
import path from "node:path";
import { imageSize } from "image-size";
import type { z } from "zod";
import { schemaVersionProblem } from "./migrations";
import { sectionTypes } from "./registry";
import { SPOTLIGHT_ITEMS } from "../sections/testimonials/schema";
import type { ImageSlot } from "./schema/fields";
import { AssetsSchema, type Assets } from "./schema/assets";
import { META_IMAGE_SLOTS, SiteSchema, type Site } from "./schema/site";
import { BlogSchema } from "./schema/blog";
import { findImageSlots, valuesAt } from "./schema/slots";
import { contentSchemaOf, CUSTOM_TYPE } from "../sections/custom/layout";
import { fontFamilies, fontPairs, pairScripts, scriptsForLanguage } from "../design-system/fonts/library";
import { checkContrast, resolveTheme } from "../design-system/theme";
import { BUTTON_KINDS, buttonIssues, fixButtonStyles, type ButtonIssue, type ButtonPalette } from "../design-system/theme/buttons";
import { siteButtonsCss } from "./custom-css";

export const DEFAULT_SITE_DIR = "sites/_demo";

export type LoadedSite = {
  /** Absolute path of the site directory. */
  dir: string;
  site: Site;
  assets: Assets;
  /** Non-blocking notes for the build report (legal review, missing data…). */
  warnings: string[];
};

export class SiteValidationError extends Error {
  constructor(
    public readonly file: string,
    public readonly issues: string[],
  ) {
    super(`Invalid ${file}:\n${issues.map((issue) => `  - ${issue}`).join("\n")}`);
    this.name = "SiteValidationError";
  }
}

/** Absolute site directory from an explicit path, SITE_DIR or the demo site. */
export function resolveSiteDir(dir = process.env.SITE_DIR || DEFAULT_SITE_DIR): string {
  return path.resolve(process.cwd(), dir);
}

/** "pages[0].sections[2].content.title: Too big…" */
export function formatIssues(issues: z.core.$ZodIssue[]): string[] {
  return issues.map((issue) => {
    const where = issue.path.reduce<string>(
      (result, key) => (typeof key === "number" ? `${result}[${key}]` : result ? `${result}.${String(key)}` : String(key)),
      "",
    );

    return where ? `${where}: ${issue.message}` : issue.message;
  });
}

function readJson(file: string): unknown {
  if (!fs.existsSync(file)) {
    throw new SiteValidationError(path.basename(file), [`File not found: ${file}`]);
  }

  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    throw new SiteValidationError(path.basename(file), [`Not valid JSON: ${(error as Error).message}`]);
  }
}

/** Every "asset:<id>" string anywhere in the site, with its path. */
function collectAssetRefs(value: unknown, at: string, found: { id: string; at: string }[] = []) {
  if (typeof value === "string" && value.startsWith("asset:")) {
    found.push({ id: value.slice("asset:".length), at });
  } else if (Array.isArray(value)) {
    value.forEach((item, index) => collectAssetRefs(item, `${at}[${index}]`, found));
  } else if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      collectAssetRefs(item, at ? `${at}.${key}` : key, found);
    }
  }

  return found;
}

const formatPath = (at: (string | number)[]) =>
  at.reduce<string>((result, key) => (typeof key === "number" ? `${result}[${key}]` : result ? `${result}.${key}` : key), "");

/** Size and proportion checks for every image used in a slot. */
function checkImageSlots(site: Site, assets: Assets, dir: string): string[] {
  const issues: string[] = [];
  const uses: { ref: unknown; slot: ImageSlot; at: (string | number)[] }[] = [];

  uses.push(
    { ref: site.meta.logo, slot: META_IMAGE_SLOTS.logo, at: ["meta", "logo"] },
    { ref: site.meta.icon, slot: META_IMAGE_SLOTS.icon, at: ["meta", "icon"] },
    { ref: site.meta.seo.image, slot: META_IMAGE_SLOTS.ogImage, at: ["meta", "seo", "image"] },
  );

  site.pages.forEach((page, pageIndex) => {
    uses.push({ ref: page.seo.image, slot: META_IMAGE_SLOTS.ogImage, at: ["pages", pageIndex, "seo", "image"] });

    page.sections.forEach((section, sectionIndex) => {
      // v3.13: a custom section's slots come from its layout's fields.
      const layout = section.type === CUSTOM_TYPE ? site.customLayouts?.[section.variant] : undefined;
      const content = layout ? contentSchemaOf(layout.fields) : sectionTypes.find((candidate) => candidate.type === section.type)?.content;
      if (!content) return;

      for (const { path, slot } of findImageSlots(content)) {
        for (const found of valuesAt(section.content, path)) {
          uses.push({ ref: found.value, slot, at: ["pages", pageIndex, "sections", sectionIndex, "content", ...found.at] });
        }
      }
    });
  });

  // v3.9: covers, photos and galleries of the blog's posts, the author's portrait.
  if (site.blog) {
    for (const { path, slot } of findImageSlots(BlogSchema)) {
      for (const found of valuesAt(site.blog, path)) uses.push({ ref: found.value, slot, at: ["blog", ...found.at] });
    }
  }

  for (const { ref, slot, at } of uses) {
    if (typeof ref !== "string") continue;

    const entry = assets[ref.replace(/^asset:/, "")];
    if (!entry) continue; // reported as an unknown asset

    const where = formatPath(at);
    const isSvg = /\.svg$/i.test(entry.file);

    if (isSvg) {
      if (!slot.svg) issues.push(`${where}: "${ref}" is an SVG; this slot needs a photo (JPG, PNG, WebP or AVIF).`);
      continue;
    }

    let size: { width?: number; height?: number };

    try {
      size = imageSize(fs.readFileSync(path.join(dir, "assets", entry.file)));
    } catch {
      issues.push(`${where}: "${ref}" (${entry.file}) is not a readable image.`);
      continue;
    }

    const width = size.width ?? 0;
    const height = size.height ?? 0;

    // Width left after cropping to the slot's proportions.
    const croppedWidth = slot.aspect ? Math.min(width, Math.floor((height * slot.aspect[0]) / slot.aspect[1])) : width;

    if (croppedWidth < slot.minWidth) {
      const ratio = slot.aspect ? ` cropped to ${slot.aspect[0]}:${slot.aspect[1]}` : "";
      issues.push(
        `${where}: "${ref}" is ${width}×${height}px; this slot needs at least ${slot.minWidth}px width${ratio} (got ${croppedWidth}px).`,
      );
    }
  }

  return issues;
}

function availableLanguages(): string[] {
  const dictionaries = path.resolve(process.cwd(), "src/i18n/dictionaries");

  return fs
    .readdirSync(dictionaries)
    .filter((file) => file.endsWith(".ts") && file !== "index.ts")
    .map((file) => file.replace(/\.ts$/, ""));
}

export function loadSite(dir = resolveSiteDir()): LoadedSite {
  const siteFile = path.join(dir, "site.json");
  const raw = readJson(siteFile);
  const versionProblem = schemaVersionProblem(raw);

  if (versionProblem) throw new SiteValidationError("site.json", [versionProblem]);

  const parsed = SiteSchema.safeParse(raw);

  if (!parsed.success) {
    throw new SiteValidationError("site.json", formatIssues(parsed.error.issues));
  }

  const site = parsed.data;
  const issues: string[] = [];

  const languages = availableLanguages();
  if (!languages.includes(site.lang)) {
    issues.push(`lang: no dictionary for "${site.lang}". Add src/i18n/dictionaries/${site.lang}.ts or use one of: ${languages.join(", ")}.`);
  }

  const assetsFile = path.join(dir, "assets", "assets.json");
  let assets: Assets = {};

  if (fs.existsSync(assetsFile)) {
    const parsedAssets = AssetsSchema.safeParse(readJson(assetsFile));

    if (!parsedAssets.success) {
      throw new SiteValidationError("assets/assets.json", formatIssues(parsedAssets.error.issues));
    }

    assets = parsedAssets.data;

    for (const [id, entry] of Object.entries(assets)) {
      if (!fs.existsSync(path.join(dir, "assets", entry.file))) {
        issues.push(`assets/assets.json: "${id}" points to a missing file assets/${entry.file}.`);
      }
    }
  }

  for (const ref of collectAssetRefs(site, "")) {
    if (!assets[ref.id]) {
      issues.push(`${ref.at}: unknown asset "asset:${ref.id}" (add it to assets/assets.json).`);
    }
  }

  if (!issues.length) {
    issues.push(...checkImageSlots(site, assets, dir));
  }

  // Fonts must cover the language's script (e.g. Cyrillic for "uk").
  const theme = resolveTheme(site.theme);
  const missingScripts = scriptsForLanguage(site.lang).filter((script) => !pairScripts(theme.fontPair).includes(script));

  if (missingScripts.length) {
    const pair = fontPairs[theme.fontPair];
    const suitable = Object.keys(fontPairs).filter((id) =>
      scriptsForLanguage(site.lang).every((script) => pairScripts(id as keyof typeof fontPairs).includes(script)),
    );
    issues.push(
      `theme.fontPair: "${theme.fontPair}" (${fontFamilies[pair.heading].family} + ${fontFamilies[pair.body].family}) has no ${missingScripts.join(", ")} glyphs needed for lang "${site.lang}". Use one of: ${suitable.join(", ")}.`,
    );
  }

  // Generated colors are adjusted automatically; manual overrides must pass as they are.
  for (const failure of checkContrast(theme)) {
    issues.push(
      `theme.overrides.${failure.scheme}: ${failure.foreground} on ${failure.background} has contrast ${failure.ratio}:1, WCAG AA needs ${failure.required}:1.`,
    );
  }

  if (issues.length) {
    throw new SiteValidationError("site.json", issues);
  }

  const buttonsCssWarning = siteButtonsCss(site.theme).warning;
  const warnings = [
    "privacy: the privacy policy is generated from a template — have it reviewed (controller, legal bases, retention) before launch.",
    ...(site.business.email ? [] : ["business.email: no public email — the privacy policy and contact sections show no email address."]),
    ...(site.meta.url || process.env.SITE_URL ? [] : ["meta.url: not set — canonical links and the sitemap use http://localhost:4321."]),
    ...(site.blog && !site.blog.posts.length ? ['blog.posts: the blog has no posts yet; its lists show "coming soon".'] : []),
    ...(site.layout.article && !site.blog ? ["layout.article: the site has no blog, so the article layout is not used."] : []),
    // v3.11: the site's button styles are its own choice: weak contrast is a warning (in the scheme
    // the site shows first); where a kind would vanish, the theme's adapted buttons stay (cssVars.ts).
    // v3.12: the build fixes those colors (cssVars.ts) unless the operator keeps them; the warning says which.
    ...buttonWarnings(site.theme, theme[theme.colorScheme === "dark" ? "dark" : "light"]),
    // v3.27.1: the site's own button CSS that fails the check is left out of the build (src/site/custom-css.ts).
    ...(buttonsCssWarning ? [buttonsCssWarning] : []),
    // Only the schemes the site can show (both for "auto").
    ...theme.adjustments
      .filter((adjustment) => theme.colorScheme === "auto" || adjustment.scheme === theme.colorScheme)
      .map((adjustment) => `theme.accent: ${adjustment.from} was adjusted to ${adjustment.to} (${adjustment.scheme} scheme) to meet WCAG AA.`),
    ...site.pages.flatMap((page, pageIndex) =>
      page.sections.flatMap((section, sectionIndex) => {
        if (section.type !== "testimonials") return [];

        const where = `pages[${pageIndex}].sections[${sectionIndex}]`;
        const { items } = section.content;
        const withoutPhoto = items.filter((item) => !item.avatar).length;
        return [
          ...(section.variant === "spotlight" && items.length > SPOTLIGHT_ITEMS
            ? [`${where}: the "spotlight" variant shows the first ${SPOTLIGHT_ITEMS} of ${items.length} testimonials — use "cards" to show all.`]
            : []),
          ...(section.variant === "portraits" && withoutPhoto
            ? [`${where}: the "portraits" variant shows big initials for ${withoutPhoto} of ${items.length} testimonials without a photo (avatar) — add photos or use "quote-cards".`]
            : []),
        ];
      }),
    ),
    ...site.pages.flatMap((page, pageIndex) =>
      page.sections.flatMap((section, sectionIndex) =>
        section.type === "contact" && section.variant === "map" && !section.content.mapUrl && !site.business.address?.street && !site.business.address?.city
          ? [`pages[${pageIndex}].sections[${sectionIndex}]: the "map" variant has no place to show (no mapUrl, no business.address) — add one or use "form-split".`]
          : [],
      ),
    ),
  ];

  return { dir, site, assets, warnings };
}

const BUTTON_CHECKS: Record<ButtonIssue["check"], string> = { text: "the label", hoverText: "the label on hover", shape: "the button against the page" };

function buttonWarning(issue: ButtonIssue): string {
  return `theme.buttons.${issue.kind}: ${BUTTON_CHECKS[issue.check]} (${issue.foreground} on ${issue.background}) has contrast ${issue.ratio}:1, WCAG AA asks for ${issue.required}:1.`;
}

/** The contrast problems of the site's button styles and what the build does about them (fixButtonStyles). */
function buttonWarnings(theme: Site["theme"], palette: ButtonPalette): string[] {
  const issues = BUTTON_KINDS.flatMap((kind) => buttonIssues(kind, theme.buttons?.[kind], palette));
  if (!issues.length) return [];
  if (theme.allowLowContrastButtons) {
    return issues.map((issue) => `${buttonWarning(issue)} Kept as set (theme.allowLowContrastButtons).`);
  }

  const { fixes } = fixButtonStyles(theme.buttons, palette);
  return [
    ...issues.map(buttonWarning),
    ...BUTTON_KINDS.flatMap((kind) => {
      const changed = fixes.filter((fix) => fix.kind === kind).map((fix) => `${fix.property} ${fix.from} → ${fix.to}`);
      return changed.length ? [`theme.buttons.${kind}: the build uses the nearest colors that pass: ${changed.join(", ")} (theme.allowLowContrastButtons keeps the site's).`] : [];
    }),
  ];
}
