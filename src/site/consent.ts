/**
 * v3.27: what a site asks its visitors' consent for (Factory Consent). Pure TS (CookieConsent.astro, the footer,
 * the privacy page, tests). The browser side is scripts/consent.ts; this module only decides what the banner offers.
 *
 * Categories: necessary (always on, never asked: the consent choice itself, the contact form), functional (the
 * site's embeds: maps, video, booking), analytics (Google Analytics 4 today) and marketing (none yet: the place for
 * pixels and ad tags). Every technology is put in the category of what it really does; nothing optional is ever
 * "necessary".
 *
 * The banner asks on a first visit only when the site uses something that runs without a click of its own: analytics
 * or marketing. Embeds alone ask at the embed: each one loads only after the visitor clicks it (that click, after the
 * notice of what it sends, is the consent for that one embed); "remember" stores the functional category so the next
 * ones load by themselves, and the "Cookie settings" controls (every site with an optional category) change or
 * withdraw it.
 */
import { embedProvider, siteEmbedUrls } from "./embeds";
import type { Site } from "./schema/site";

export const CONSENT_CATEGORIES = ["necessary", "functional", "analytics", "marketing"] as const;
export type ConsentCategory = (typeof CONSENT_CATEGORIES)[number];
export type OptionalCategory = Exclude<ConsentCategory, "necessary">;
export const OPTIONAL_CATEGORIES: readonly OptionalCategory[] = ["functional", "analytics", "marketing"];

/** Categories that need the banner: their technology runs on page load once allowed, not after a click of its own. */
const BANNER_CATEGORIES: readonly OptionalCategory[] = ["analytics", "marketing"];

export type ConsentUse = { category: OptionalCategory; providers: string[] };

export type ConsentPlan = {
  /** The optional categories the site uses, in a fixed order, with the providers behind each. */
  uses: ConsentUse[];
  /** Whether the banner asks on a first visit (analytics or marketing). */
  banner: boolean;
  /**
   * Whether the site has consent settings at all (any optional category, embeds too): the "Cookie settings" controls,
   * the stored choice, the embeds' "remember" box. Without a first-visit banner when only embeds ask.
   */
  settings: boolean;
  /**
   * What the visitor is asked about, as text ("analytics:Google Analytics|functional:YouTube"). A stored choice
   * covers the site while every entry of this scope is in the scope it was given for: a new provider or category
   * asks again, a removed one does not.
   */
  scope: string;
  /** consent.version: raised by the publisher to ask everybody again. */
  version: number;
  position: "bottom" | "bottom-start" | "bottom-end";
  tone: "inverse" | "surface";
  title?: string;
  description?: string;
};

/**
 * v3.28: Mytko Factory Analytics as a provider of the analytics category. The scope keeps this name in every language
 * (a stored choice stays valid); v3.28.1: the visitor reads it with what it is (providerName).
 */
export const FACTORY_ANALYTICS_PROVIDER = "Mytko Factory";

/**
 * The site's consent plan. `analytics`: the analytics providers asked about (src/config/analytics.ts
 * analyticsProviders: Google Analytics, v3.28 Mytko Factory), or true for Google Analytics alone (before 3.28).
 */
export function consentPlan(site: Pick<Site, "pages"> & Partial<Pick<Site, "blog" | "consent">>, analytics: boolean | string[]): ConsentPlan {
  const embeds = [...new Set(siteEmbedUrls(site).flatMap((url) => embedProvider(url)?.label ?? []))].sort();
  const analyticsProviders = analytics === true ? ["Google Analytics"] : analytics === false ? [] : analytics;
  const uses: ConsentUse[] = [
    ...(embeds.length ? [{ category: "functional" as const, providers: embeds }] : []),
    ...(analyticsProviders.length ? [{ category: "analytics" as const, providers: analyticsProviders }] : []),
  ];
  const consent = site.consent ?? {};

  return {
    uses,
    banner: uses.some((use) => BANNER_CATEGORIES.includes(use.category)),
    settings: uses.length > 0,
    scope: scopeOf(uses),
    version: consent.version ?? 1,
    position: consent.position ?? "bottom",
    tone: consent.tone ?? "inverse",
    ...(consent.title ? { title: consent.title } : {}),
    ...(consent.description ? { description: consent.description } : {}),
  };
}

/** Whether the site asks about analytics alone (no embeds, no marketing). */
export const analyticsOnly = (plan: Pick<ConsentPlan, "uses">) => plan.uses.length === 1 && plan.uses[0].category === "analytics";

/** v3.28.1: whether the only thing the site asks about is Mytko Factory Analytics (no Google Analytics, no embeds). */
export const onlyFactoryAnalytics = (plan: Pick<ConsentPlan, "uses">) =>
  analyticsOnly(plan) && plan.uses[0].providers.length === 1 && plan.uses[0].providers[0] === FACTORY_ANALYTICS_PROVIDER;

/**
 * The banner's text: the site's own (consent.description), else the one for analytics alone (v3.28.1: Mytko Factory
 * alone counts visits without cookies, `descriptionFactory`; with Google Analytics its cookies), else the one for
 * several categories.
 */
export function bannerDescription(
  plan: Pick<ConsentPlan, "uses" | "description">,
  texts: { description: string; descriptionFactory: string; descriptionMany: string },
): string {
  if (plan.description) return plan.description;
  if (onlyFactoryAnalytics(plan)) return texts.descriptionFactory;
  return analyticsOnly(plan) ? texts.description : texts.descriptionMany;
}

/**
 * v3.28.1: a provider as the visitor reads it: Mytko Factory with what it is, in the site's language (the dictionary's
 * cookies.factoryProvider, "Mytko Factory (visit statistics)"); every other one by its own name.
 */
export const providerName = (provider: string, factoryName: string) => (provider === FACTORY_ANALYTICS_PROVIDER ? factoryName : provider);

/** The scope text of some uses: "category:provider,provider" entries joined by "|". */
export const scopeOf = (uses: ConsentUse[]) => uses.map((use) => `${use.category}:${use.providers.join(",")}`).join("|");

/** The entries of a scope, one per category and provider ("analytics:Google Analytics"). */
export function scopeEntries(scope: string): string[] {
  return scope.split("|").filter(Boolean).flatMap((part) => {
    const [category, providers = ""] = part.split(":");
    return providers.split(",").filter(Boolean).map((provider) => `${category}:${provider}`);
  });
}

/** Whether a choice given for `given` still covers `current`: nothing new was added since. */
export const scopeCovers = (given: string, current: string) => {
  const known = new Set(scopeEntries(given));
  return scopeEntries(current).every((entry) => known.has(entry));
};
