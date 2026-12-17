interface ImportMetaEnv {
  readonly SITE_URL?: string;
  readonly SITE_DIR?: string;
  readonly SITE_NOINDEX?: string;
  readonly PUBLIC_GA_MEASUREMENT_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module "virtual:site" {
  import type { Site } from "@/site/schema/site";
  import type { Assets } from "@/site/schema/assets";

  /** Validated site.json of SITE_DIR. */
  export const site: Site;
  export const assets: Assets;
  /** Absolute path of SITE_DIR. */
  export const siteDir: string;
  /** v3.12: SITE_NOINDEX build: no page may be indexed (src/config/indexing.ts). */
  export const noindex: boolean;
  /** v3.18: the origin the build is given (SITE_URL, else meta.url), "" when it falls back to localhost. */
  export const siteUrl: string;
}

declare module "virtual:site/analytics" {
  /** GA4 Measurement ID or "": the only site value shipped to the browser. v3.28.4: checked at build time (src/site/ga-id.ts). */
  export const gaId: string;
  /** v3.28: Factory Analytics (endpoint, the public site key, the mode) or null. */
  export const factory: { endpoint: string; site: string; mode: "consent" | "cookieless" } | null;
}

declare module "virtual:section-components" {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type SectionComponent = (props: any) => any;

  /** Section type → variant → component, for the variants used on the site (src/site/components.ts). */
  export const sectionComponents: Record<string, Record<string, SectionComponent>>;
}

declare module "virtual:layout-components" {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type LayoutComponent = (props: any) => any;

  /** Layout element → the component of the site's variant (src/site/components.ts). */
  export const layoutComponents: Record<string, LayoutComponent>;
}

/** Imports the style file of the site's navbar variant, if it has one (src/site/components.ts). */
declare module "virtual:navbar-style";

/** v3.13: the CSS of the site's custom layouts (src/sections/custom/css.ts). */
declare module "virtual:custom-layouts.css";

/** v3.27.1: the site's own button CSS (theme.customCss.buttons, src/site/custom-css.ts), "" without one. */
declare module "virtual:custom-css.css";

/** v3.27.2: the inside of every form icon's <svg> by name (src/site/form-icons.ts), {} unless a preview build. */
declare module "virtual:form-icons" {
  export const formIcons: Record<string, string>;
}

declare module "virtual:editor-bridge" {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type BridgeComponent = (props: any) => any;

  /** The editor preview bridge (src/components/EditorBridge.astro), null without an editor origin. */
  export const EditorBridge: BridgeComponent | null;
  /** PREVIEW_EDITOR_ORIGIN as an origin, "" for a normal build. */
  export const editorOrigin: string;
}
