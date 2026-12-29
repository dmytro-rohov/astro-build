/**
 * Content Security Policy built from site.json: only the hosts a site really
 * uses are allowed — Google Analytics when analytics is configured, the form
 * service in remote contact mode, the providers of the site's embeds (embed
 * sections, contact and hours-location maps; frames are blocked otherwise). Used by astro.config.mjs.
 * v3.19: a preview build for the factory editor (editorOrigin) may also frame the editor: its panel beside the
 * preview opened in its own tab (EditorBridge.astro). Production builds never get it.
 * v3.34: the hash of the welcome screen's switch in the <head> (src/site/branding.ts), on a site that has one.
 * v3.35: a site with the owner's own tools (analytics.own, src/site/own-tools.ts): the hash of each tool's inline code
 * (exactly that code may run, once the visitor allows it), and https sources for scripts, requests and images, because
 * such tools load and send to hosts of their own that the site cannot list (Clarity, a pixel). A site without them
 * keeps the strict policy.
 */
import { createHash } from "node:crypto";
import { brandingOf, preloaderHash } from "./branding";
import { embedProvider, siteEmbedUrls } from "./embeds";
import type { Site } from "./schema/site";

const GA = {
  script: ["https://www.googletagmanager.com"],
  img: ["https://www.googletagmanager.com", "https://*.google-analytics.com"],
  connect: ["https://www.googletagmanager.com", "https://*.google-analytics.com", "https://*.analytics.google.com"],
};

type DirectiveName =
  | "default-src" | "img-src" | "connect-src" | "font-src" | "manifest-src"
  | "object-src" | "base-uri" | "form-action" | "frame-src";

/** Matches Astro's CspDirective type ("<directive> <sources>"). */
export type Directive = `${DirectiveName}${string}`;

/** v3.26: style sources beyond Astro's own hashes ("attribute": style="…" attributes only). */
export type StyleResource = string | { resource: string; kind: "element" | "attribute" | "default" };

export type SiteCsp = {
  directives: Directive[];
  scriptResources: string[];
  /** v3.34: the hashes of the engine's own inline scripts Astro does not hash itself (the welcome screen's switch). */
  scriptHashes: `sha256-${string}`[];
  styleResources: StyleResource[];
};

/** Origins of the embeds of a site (maps, booking, video). */
export function embedOrigins(site: Pick<Site, "pages"> & Partial<Pick<Site, "blog">>): string[] {
  const urls = siteEmbedUrls(site);
  return [...new Set(urls.map((url) => embedProvider(url)?.origin).filter((origin): origin is string => Boolean(origin)))].sort();
}

/** v3.35: the hashes of the owner's tools' inline code, as Astro's CSP wants them ("sha256-…", Astro adds the quotes). */
export function ownCodeHashes(site: Partial<Pick<Site, "analytics">>): `sha256-${string}`[] {
  const codes = (site.analytics?.own ?? []).flatMap((tool) => tool.scripts.flatMap((script) => (script.code ? [script.code] : [])));
  return [...new Set(codes)].map((code) => `sha256-${createHash("sha256").update(code).digest("base64")}` as const);
}

/** v3.28: the origin Factory Analytics sends to (analytics.factory.endpoint), or "". */
export function collectOrigin(site: Partial<Pick<Site, "analytics">>): string {
  const endpoint = site.analytics?.factory?.endpoint;
  if (!endpoint) return "";
  try { return new URL(endpoint).origin; } catch { return ""; }
}

export function cspForSite(
  site: Pick<Site, "contact" | "pages"> & Partial<Pick<Site, "blog" | "analytics" | "factoryCredit" | "preloader">>,
  gaId: string,
  editorOrigin = "",
): SiteCsp {
  const analytics = Boolean(gaId);
  const frames = [...embedOrigins(site), ...(editorOrigin ? [editorOrigin] : [])];
  const formOrigin = site.contact.mode === "remote" ? new URL(site.contact.endpoint).origin : undefined;
  const preloader = brandingOf(site).preloader;
  // v3.35: the owner's own tools load and send to their own hosts (https only).
  const own = (site.analytics?.own ?? []).length > 0;

  const list = (...values: (string | false | undefined)[]) => values.filter(Boolean).join(" ");
  const directive = (name: DirectiveName, ...values: (string | false | undefined)[]): Directive => `${name} ${list(...values)}`;

  return {
    directives: [
      directive("default-src", "'self'"),
      directive("img-src", "'self'", "data:", ...(analytics ? GA.img : []), own && "https:"),
      directive("connect-src", "'self'", ...(analytics ? GA.connect : []), formOrigin, collectOrigin(site), own && "https:"),
      directive("font-src", "'self'"),
      directive("manifest-src", "'self'"),
      directive("object-src", "'none'"),
      directive("base-uri", "'self'"),
      directive("form-action", "'self'", formOrigin),
      directive("frame-src", ...(frames.length ? frames : ["'none'"])),
      // No frame-ancestors here: prerendered pages get the policy in a <meta> tag, where browsers ignore it.
      // v3.37: server.mjs sends this policy as a header too and adds it there (Caddy: deploy/Caddyfile.example).
    ],
    scriptResources: ["'self'", ...(analytics ? GA.script : []), ...(own ? ["https:"] : [])],
    scriptHashes: [...(preloader ? [preloaderHash(preloader)] : []), ...ownCodeHashes(site)],
    // v3.26: a preview build lets the editor's text popup set words apart in a bold heading (the browser un-bolds them with
    // style="font-weight: …" attributes); style elements keep Astro's hashes, scripts stay as strict. Production: none.
    styleResources: editorOrigin ? ["'self'", { resource: "'unsafe-inline'", kind: "attribute" }] : [],
  };
}
