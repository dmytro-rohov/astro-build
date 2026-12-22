/**
 * v3.35: the site's consent plan with everything that asks: Google Analytics and Mytko Factory Analytics
 * (src/config/analytics.ts) and the owner's own tools (src/site/own-tools.ts). For the banner, the footer and the
 * privacy page (they all read the same plan).
 */
import { analyticsProviders } from "@/config/analytics";
import { consentPlan } from "@/site/consent";
import { ownProviders } from "@/site/own-tools";
import { site } from "virtual:site";

export const siteConsentPlan = () => consentPlan(site, [...analyticsProviders(), ...ownProviders(site, "analytics")], ownProviders(site, "marketing"));
