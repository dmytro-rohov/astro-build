/**
 * Google Analytics 4 behind the visitor's consent. v3.27: the choice itself lives in scripts/consent.ts (the
 * "analytics" category of Factory Consent); this module loads gtag.js once it is allowed and clears its cookies when
 * it is withdrawn.
 */
import { ANALYTICS_CONFIG } from "@/config/analytics";
import { consentEvents, hasConsent, openConsentSettings, saveConsent } from "@scripts/consent";

export type AnalyticsConsentStatus = "granted" | "denied";

declare global {
  interface Window {
    dataLayer: unknown[];
    gtag?: (..._args: unknown[]) => void;
  }
}

let analyticsLoadPromise: Promise<void> | null = null;

/** The analytics choice: granted only once the visitor allowed the category. */
export function getAnalyticsConsent(): AnalyticsConsentStatus {
  return hasConsent("analytics") ? "granted" : "denied";
}

function initializeDataLayer(): void {
  window.dataLayer = window.dataLayer ?? [];

  if (typeof window.gtag !== "function") {
    // gtag.js expects the native `arguments` object, not a rest array.
    window.gtag = function gtag(): void {
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer.push(arguments);
    };
  }
}

export function setGoogleConsent(status: AnalyticsConsentStatus): void {
  if (!window.gtag) {
    return;
  }

  window.gtag("consent", "update", {
    analytics_storage: status,
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  });
}

export function clearAnalyticsCookies(): void {
  const cookieNames = document.cookie
    .split(";")
    .map((cookie) => cookie.trim().split("=")[0])
    .filter((name) => name === "_ga" || name.startsWith("_ga_"));

  const hostnameParts = window.location.hostname.split(".");
  const rootDomain =
    hostnameParts.length >= 2
      ? `.${hostnameParts.slice(-2).join(".")}`
      : window.location.hostname;

  for (const name of cookieNames) {
    document.cookie =
      `${name}=; Max-Age=0; Path=/; SameSite=Lax`;

    document.cookie =
      `${name}=; Max-Age=0; Path=/; Domain=${rootDomain}; SameSite=Lax`;
  }
}

export function loadGoogleAnalytics(): Promise<void> {
  if (analyticsLoadPromise) {
    return analyticsLoadPromise;
  }

  analyticsLoadPromise = new Promise((resolve, reject) => {
    const { measurementId } = ANALYTICS_CONFIG;

    if (!ANALYTICS_CONFIG.enabled) {
      analyticsLoadPromise = null;

      // v3.28.4: the hint for a developer only in a development build, never in a site's script.
      reject(
        new Error(
          import.meta.env.DEV ? "Analytics is disabled. Set PUBLIC_GA_MEASUREMENT_ID (G-…) in .env." : "Analytics is disabled.",
        ),
      );

      return;
    }

    initializeDataLayer();

    window.gtag?.("consent", "default", {
      analytics_storage: "denied",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
    });

    window.gtag?.("js", new Date());

    const configureAnalytics = (): void => {
      window.gtag?.("consent", "update", {
        analytics_storage: "granted",
        ad_storage: "denied",
        ad_user_data: "denied",
        ad_personalization: "denied",
      });

      window.gtag?.("config", measurementId, {
        send_page_view: true,
        debug_mode: import.meta.env.DEV,
      });

      resolve();
    };

    const existingScript =
      document.querySelector<HTMLScriptElement>(
        `script[data-ga-measurement-id="${measurementId}"]`,
      );

    if (existingScript) {
      if (existingScript.dataset.loaded === "true") {
        configureAnalytics();
        return;
      }

      existingScript.addEventListener(
        "load",
        configureAnalytics,
        { once: true },
      );

      existingScript.addEventListener(
        "error",
        () => {
          analyticsLoadPromise = null;
          reject(new Error("Google Analytics script failed to load."));
        },
        { once: true },
      );

      return;
    }

    const script = document.createElement("script");

    script.async = true;
    script.src =
      `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(
        measurementId,
      )}`;

    script.dataset.gaMeasurementId = measurementId;

    script.addEventListener(
      "load",
      () => {
        script.dataset.loaded = "true";
        configureAnalytics();
      },
      { once: true },
    );

    script.addEventListener(
      "error",
      () => {
        analyticsLoadPromise = null;
        reject(new Error("Google Analytics script failed to load."));
      },
      { once: true },
    );

    document.head.append(script);
  });

  return analyticsLoadPromise;
}

/** Only analytics allowed or refused (the other categories keep their choice). */
export async function setAnalyticsConsent(status: AnalyticsConsentStatus): Promise<void> {
  saveConsent({ functional: hasConsent("functional"), marketing: hasConsent("marketing"), analytics: status === "granted" });
  await applyAnalyticsConsent();
}

/** Analytics as the visitor's choice says: loaded when allowed, Google told and its cookies cleared when not. */
export async function applyAnalyticsConsent(): Promise<void> {
  if (!ANALYTICS_CONFIG.enabled) return;
  if (hasConsent("analytics")) {
    await loadGoogleAnalytics();
  } else {
    setGoogleConsent("denied");
    clearAnalyticsCookies();
  }
}

export function trackAnalyticsEvent(
  eventName: string,
  parameters: Record<string, string | number | boolean> = {},
): void {
  if (!hasConsent("analytics")) {
    return;
  }

  if (!window.gtag) {
    return;
  }

  window.gtag("event", eventName, parameters);
}

export const openCookieSettings = openConsentSettings;

export const analyticsConsentEvents = consentEvents;
