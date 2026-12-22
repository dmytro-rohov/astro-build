/**
 * v3.35: the site owner's own tools (site.json analytics.own): an analytics or marketing tool of their choice
 * (Plausible, Matomo, Umami, Microsoft Clarity, a pixel…), its scripts kept out of the page until the visitor allows its
 * category in the consent banner (scripts/consent.ts activateConsented). Pure TS: the schema's checks, the providers
 * the banner and the privacy page name, the attributes a waiting script carries.
 */
import type { Site } from "./schema/site";

export type OwnTool = NonNullable<Site["analytics"]["own"]>[number];
export type OwnScript = OwnTool["scripts"][number];
export type OwnCategory = OwnTool["category"];

/** Attributes a tool's script may carry onto the page (the rest is the engine's: type, src, the consent markers). */
export const OWN_ATTRIBUTE = /^(async|defer|crossorigin|integrity|referrerpolicy|id|data-[a-z0-9][a-z0-9-]{0,40})$/;

/**
 * Inline code that would end its script element early or change how the HTML around it is read: a closing tag, a
 * nested opening one, an HTML comment's start (the "double escaped" state of script data).
 */
export const UNSAFE_CODE = /<\/script|<script|<!--/i;

/** The tools' names of one category, in their order, each once (the consent plan, the privacy page). */
export function ownProviders(site: { analytics?: { own?: OwnTool[] } }, category: OwnCategory): string[] {
  return [...new Set((site.analytics?.own ?? []).filter((tool) => tool.category === category).map((tool) => tool.provider))];
}

/**
 * The attributes of the element that waits for consent (`<script type="text/plain">`): the category and the tool's name
 * for activateConsented, the source or nothing (inline code is the element's text), and the tool's own attributes
 * (data-domain, defer…), copied onto the real script when it runs. Nothing runs or loads from it before that.
 */
export function waitingAttributes(tool: OwnTool, script: OwnScript): Record<string, string> {
  return {
    ...(script.attributes ?? {}),
    type: "text/plain",
    "data-consent-category": tool.category,
    "data-consent-provider": tool.provider,
    "data-consent-own": "",
    ...(script.src ? { "data-src": script.src } : {}),
    ...(script.module ? { "data-module": "" } : {}),
  };
}
