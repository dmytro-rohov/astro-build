/**
 * Google Analytics 4, from site.json `analytics.gaId` (PUBLIC_GA_MEASUREMENT_ID
 * in the environment overrides it, e.g. for test builds).
 * Without a valid ID analytics is disabled. v3.27: whether the consent banner is shown is decided by
 * src/site/consent.ts (analytics is one of its categories); the choice lives in scripts/consent.ts.
 * Imports only "virtual:site/analytics" and the pure src/site/consent.ts, so it is safe in browser scripts.
 */
import { FACTORY_ANALYTICS_PROVIDER } from "@/site/consent";
import { factory, gaId } from "virtual:site/analytics";

const measurementId = gaId.trim();

export const ANALYTICS_CONFIG = {
  measurementId,
  enabled: /^G-[A-Z0-9]+$/.test(measurementId) && measurementId !== "G-XXXXXXXXXX",
  /** v3.28: Mytko Factory Analytics (scripts/factory-analytics.ts), or null. */
  factory,
} as const;

/** v3.28: the analytics providers the visitor is asked about (src/site/consent.ts consentPlan). */
export const analyticsProviders = (): string[] => [
  ...(ANALYTICS_CONFIG.enabled ? ["Google Analytics"] : []),
  ...(ANALYTICS_CONFIG.factory?.mode === "consent" ? [FACTORY_ANALYTICS_PROVIDER] : []),
];

/**
 * The provider's name in the consent scope (src/site/consent.ts); v3.28.1: the banner shows it with what it is
 * (providerName, the dictionary's cookies.factoryProvider).
 */
export { FACTORY_ANALYTICS_PROVIDER };
