/**
 * Google Analytics 4, from site.json `analytics.gaId` (PUBLIC_GA_MEASUREMENT_ID
 * in the environment overrides it, e.g. for test builds).
 * Without a valid ID analytics is disabled (v3.28.4: decided at build time, src/site/ga-id.ts: the module gets a real
 * ID or "", so no check or placeholder ships to the browser). v3.27: whether the consent banner is shown is decided by
 * src/site/consent.ts (analytics is one of its categories); the choice lives in scripts/consent.ts.
 * Imports only "virtual:site/analytics" and the pure src/site/consent.ts, so it is safe in browser scripts.
 */
import { FACTORY_ANALYTICS_PROVIDER } from "@/site/consent";
import { factory, gaId } from "virtual:site/analytics";

export const ANALYTICS_CONFIG = {
  measurementId: gaId,
  enabled: gaId !== "",
  /** v3.28: Mytko Factory Analytics (scripts/factory-analytics.ts), or null. */
  factory,
} as const;

/** v3.28: the analytics providers the visitor is asked about (src/site/consent.ts consentPlan). */
export const analyticsProviders = (): string[] => [
  ...(ANALYTICS_CONFIG.enabled ? ["Google Analytics"] : []),
  ...(ANALYTICS_CONFIG.factory?.mode === "consent" ? [FACTORY_ANALYTICS_PROVIDER] : []),
];

/** The provider's name in the consent banner and its scope (defined in src/site/consent.ts). */
export { FACTORY_ANALYTICS_PROVIDER };
