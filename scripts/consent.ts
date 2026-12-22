/**
 * v3.27: the visitor's consent in the browser (Factory Consent; the plan is src/site/consent.ts). One record per
 * site in localStorage["site-consent"]: { version, scope, categories, updatedAt }. Nothing optional runs until its
 * category is true there; no record (no decision yet) means every optional category is off.
 *
 * The banner (CookieConsent.astro) carries the plan in its data attributes, so this module needs no site data:
 * data-consent-version, data-consent-scope, data-consent-categories. A page without the banner has nothing to ask:
 * every optional category stays off (embeds load on their own click).
 *
 * Everything that needs consent asks here: hasConsent(category) now, onConsentChange(callback) later. Elements
 * waiting for a category are switched on by activateConsented(): <script type="text/plain" data-consent-category
 * ="marketing" data-src="https://…"> becomes a real script once the category is allowed (the site's CSP still
 * decides which hosts may run). v3.35: the owner's own tools (data-consent-own, src/components/OwnTools.astro) also
 * carry inline code (the element's text) and their attributes; they run in the page's order. window.siteConsent exposes the same for code that is not bundled with the engine.
 */
import { OPTIONAL_CATEGORIES, scopeCovers, type OptionalCategory } from "@/site/consent";

export type ConsentChoices = Record<OptionalCategory, boolean>;

type Stored = { version: number; scope: string; categories: ConsentChoices; updatedAt: string };

const STORAGE_KEY = "site-consent";
/** Before v3.27 the banner stored only the analytics choice: { status, version: 1, updatedAt }. */
const LEGACY_KEY = "site-analytics-consent";

const CHANGE_EVENT = "site:consent-change";
const OPEN_EVENT = "site:open-cookie-settings";

const NONE: ConsentChoices = { functional: false, analytics: false, marketing: false };

// The last choice of this page when storage is blocked (private windows, strict settings).
let memory: ConsentChoices | null = null;

type Plan = { version: number; scope: string; categories: OptionalCategory[] };

/** The plan of this page, from the banner; null when the site asks for nothing. */
export function consentPlanOfPage(): Plan | null {
  const banner = document.querySelector<HTMLElement>("[data-cookie-consent]");
  if (!banner) return null;
  const categories = (banner.dataset.consentCategories ?? "").split(/\s+/).filter((name): name is OptionalCategory => (OPTIONAL_CATEGORIES as readonly string[]).includes(name));
  return { version: Number(banner.dataset.consentVersion) || 1, scope: banner.dataset.consentScope ?? "", categories };
}

function read(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function isStored(value: unknown): value is Stored {
  if (!value || typeof value !== "object") return false;
  const stored = value as Partial<Stored>;
  return typeof stored.version === "number" && typeof stored.scope === "string" && typeof stored.updatedAt === "string" &&
    !!stored.categories && OPTIONAL_CATEGORIES.every((category) => typeof stored.categories?.[category] === "boolean");
}

/** The analytics choice of a banner before v3.27, as a record for a page that asks only about analytics. */
function legacy(plan: Plan): Stored | null {
  const old = read(LEGACY_KEY) as { status?: string; version?: number; updatedAt?: string } | null;
  if (!old || old.version !== 1 || (old.status !== "granted" && old.status !== "denied") || plan.version !== 1) return null;
  if (plan.categories.some((category) => category !== "analytics")) return null;
  return { version: 1, scope: plan.scope, categories: { ...NONE, analytics: old.status === "granted" }, updatedAt: old.updatedAt ?? new Date().toISOString() };
}

/**
 * The visitor's choice for this site as it is now, or null when it must be asked (no choice yet, a new version, or
 * something new to ask about since).
 */
export function getConsent(): ConsentChoices | null {
  const plan = consentPlanOfPage();
  if (!plan) return null;
  const stored = read(STORAGE_KEY);
  const record = isStored(stored) ? stored : legacy(plan);
  if (!record || record.version !== plan.version || !scopeCovers(record.scope, plan.scope)) return null;
  return { ...record.categories };
}

/** Whether a category may run now. "necessary" always may; an optional one only after the visitor allowed it. */
export function hasConsent(category: OptionalCategory | "necessary"): boolean {
  if (category === "necessary") return true;
  return currentConsent()?.[category] === true;
}

/**
 * Saves the visitor's choice (categories the page does not ask about stay off) and tells everything waiting for it.
 * Returns the categories that were withdrawn (true before, false now): what already ran must be stopped.
 */
export function saveConsent(choices: Partial<ConsentChoices>): OptionalCategory[] {
  const plan = consentPlanOfPage();
  if (!plan) return [];
  const before = currentConsent() ?? NONE;
  const categories = Object.fromEntries(OPTIONAL_CATEGORIES.map((category) => [category, plan.categories.includes(category) && choices[category] === true])) as ConsentChoices;
  const record: Stored = { version: plan.version, scope: plan.scope, categories, updatedAt: new Date().toISOString() };

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
    localStorage.removeItem(LEGACY_KEY);
  } catch {
    // Storage blocked: the choice holds for this page only (the banner asks again on the next one).
  }
  memory = categories;

  const withdrawn = OPTIONAL_CATEGORIES.filter((category) => before[category] && !categories[category]);
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: { categories, withdrawn } }));
  activateConsented();
  return withdrawn;
}

/** The choice of this page, stored or (storage blocked) remembered for the page's life. */
export const currentConsent = (): ConsentChoices | null => getConsent() ?? memory;

/** Calls back with the new choices whenever the visitor saves one. Returns the function that stops listening. */
export function onConsentChange(callback: (categories: ConsentChoices, withdrawn: OptionalCategory[]) => void): () => void {
  const listener = (event: Event) => {
    const { categories, withdrawn } = (event as CustomEvent<{ categories: ConsentChoices; withdrawn: OptionalCategory[] }>).detail;
    callback(categories, withdrawn);
  };
  window.addEventListener(CHANGE_EVENT, listener);
  return () => window.removeEventListener(CHANGE_EVENT, listener);
}

/** Opens the consent settings (the banner), e.g. from a "Cookie settings" link. */
export function openConsentSettings(): void {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT));
}

/** Runs the scripts waiting for a category that is allowed now (each once). */
export function activateConsented(): void {
  const choices = currentConsent();
  for (const waiting of document.querySelectorAll<HTMLScriptElement>('script[type="text/plain"][data-consent-category]:not([data-consent-done])')) {
    const category = waiting.dataset.consentCategory as OptionalCategory;
    const own = waiting.hasAttribute("data-consent-own");
    if (!choices?.[category] || (!waiting.dataset.src && !own)) continue;
    const script = document.createElement("script");
    if (own) {
      // The tool's attributes (data-domain, defer…); the engine's markers stay on the waiting element.
      for (const { name, value } of [...waiting.attributes]) {
        if (name === "type" || name === "data-src" || name === "data-module" || name.startsWith("data-consent")) continue;
        script.setAttribute(name, value);
      }
      if (waiting.hasAttribute("data-module")) script.type = "module";
    }
    if (waiting.dataset.src) {
      script.src = waiting.dataset.src;
      // An own tool's scripts keep the page's order unless the tool asked for async.
      script.async = own ? waiting.hasAttribute("async") : true;
    } else {
      script.text = waiting.text;
    }
    waiting.dataset.consentDone = "";
    waiting.after(script);
  }
}

export const consentEvents = { change: CHANGE_EVENT, openSettings: OPEN_EVENT } as const;

declare global {
  interface Window {
    siteConsent?: {
      has: typeof hasConsent;
      onChange: typeof onConsentChange;
      open: typeof openConsentSettings;
    };
  }
}

window.siteConsent ??= { has: hasConsent, onChange: onConsentChange, open: openConsentSettings };
