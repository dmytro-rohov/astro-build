/**
 * v3.28: Mytko Factory Analytics, the site's side (site.json analytics.factory). First-party, privacy-first:
 *
 * - consent mode (the only one used): nothing at all happens before the visitor allows the "analytics" category of
 *   Factory Consent (scripts/consent.ts); a withdrawal stops it at once and forgets the tab's session id;
 * - no cookie, no localStorage, no fingerprint: the tab's random session id lives in sessionStorage (gone with the tab),
 *   a new one after 30 minutes without a page view;
 * - what is sent: the page's path (never its query), the referrer and the landing page's utm_* on a session's first
 *   page view only (the server keeps the referrer's host), and coarse clicks: a phone, an e-mail, WhatsApp, directions,
 *   a social network, a file type, a booking service, a call to action's section, a video started, a delivered form
 *   (with the form service's receipt), the site's own custom events (up to 20 names a page);
 * - how: sendBeacon with a text/plain body (no preflight, no answer read), fetch keepalive as the fallback.
 *
 * cookieless mode (prepared for a legal review, not used): page views only, no consent and no storage at all; an entry
 * is a page view from another site.
 */
import { ANALYTICS_CONFIG } from "@/config/analytics";
import { hasConsent, onConsentChange } from "@scripts/consent";
import { classify } from "@/site/analytics-events";

const SESSION = "mf-session";
const IDLE_MS = 30 * 60_000;
const BATCH = 20;
const FLUSH_MS = 1500;
const MAX_CUSTOM = 20;

type Event = { t: string; p: string; i: string; n?: 1; r?: string; u?: { s?: string; m?: string; c?: string; g?: 1 }; x?: string; rc?: string };

let started = false;
let active = false;
let queue: Event[] = [];
let timer: number | undefined;
let sid = "";
let customNames = new Set<string>();

const random = (bytes: number) => {
  const values = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...values)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

/** The tab's session: [id, whether this page view starts it]. sessionStorage only; consent mode only. */
function session(cookieless: boolean): [string, boolean] {
  if (cookieless) {
    let entry = true;
    try { entry = !document.referrer || new URL(document.referrer).hostname !== location.hostname; } catch { /* no referrer */ }
    return [random(16), entry];
  }
  const now = Date.now();
  try {
    const stored = JSON.parse(sessionStorage.getItem(SESSION) ?? "null") as { id?: string; at?: number } | null;
    if (stored?.id && /^[A-Za-z0-9_-]{16,40}$/.test(stored.id) && typeof stored.at === "number" && now - stored.at < IDLE_MS) {
      sessionStorage.setItem(SESSION, JSON.stringify({ id: stored.id, at: now }));
      return [stored.id, false];
    }
    const id = random(16);
    sessionStorage.setItem(SESSION, JSON.stringify({ id, at: now }));
    return [id, true];
  } catch {
    // Storage refused (a private window's rules): this page view is its own session.
    return [random(16), true];
  }
}

function send() {
  const config = ANALYTICS_CONFIG.factory;
  if (!config || !queue.length) return;
  window.clearTimeout(timer);
  timer = undefined;
  while (queue.length) {
    const body = JSON.stringify({ v: 1, s: config.site, sid, e: queue.splice(0, BATCH) });
    const blob = new Blob([body], { type: "text/plain;charset=UTF-8" });
    if (!navigator.sendBeacon?.(config.endpoint, blob)) {
      void fetch(config.endpoint, { method: "POST", body, keepalive: true, mode: "no-cors", credentials: "omit", headers: { "Content-Type": "text/plain;charset=UTF-8" } }).catch(() => undefined);
    }
  }
}

function track(event: Omit<Event, "p" | "i"> & { p?: string }) {
  if (!active) return;
  queue.push({ p: location.pathname.slice(0, 300) || "/", i: random(9), ...event });
  // A page view goes at once (a visitor may leave within a second); clicks wait for the batch or the page's end.
  if (event.t === "page_view" || queue.length >= BATCH) send();
  else if (timer === undefined) timer = window.setTimeout(() => send(), FLUSH_MS);
}

function onClick(event: MouseEvent) {
  const element = (event.target as Element | null)?.closest?.("a[href], button.button, [data-booking]");
  if (!element) return;
  const anchor = element.closest("a[href]") as HTMLAnchorElement | null;
  const kind = classify({
    href: anchor?.getAttribute("href") ?? undefined,
    isButton: element.classList.contains("button") || Boolean(anchor?.classList.contains("button")),
    booking: element.hasAttribute("data-booking"),
    section: (element.closest("[data-section-type]") as HTMLElement | null)?.dataset.sectionType,
  });
  if (kind) track(kind);
}

/**
 * One page view: the tab's session (a new one after 30 minutes without a page view), and when it starts the session,
 * where the visit came from. Also a page shown again from the back/forward cache (pageshow, persisted): the visitor
 * sees it again, so it counts as a page view of the same session.
 */
function pageView(cookieless: boolean) {
  const [id, first] = session(cookieless);
  sid = id;
  const params = new URLSearchParams(location.search);
  const utm = { s: params.get("utm_source") ?? undefined, m: params.get("utm_medium") ?? undefined, c: params.get("utm_campaign") ?? undefined, ...(params.has("gclid") ? { g: 1 as const } : {}) };
  const hasUtm = Object.values(utm).some((value) => value !== undefined);
  track({ t: "page_view", ...(first ? { n: 1 as const, ...(document.referrer ? { r: document.referrer.slice(0, 2048) } : {}), ...(hasUtm ? { u: utm } : {}) } : {}) });
}

function begin(cookieless: boolean) {
  if (active) return;
  active = true;
  pageView(cookieless);
}

function stop() {
  active = false;
  queue = [];
  window.clearTimeout(timer);
  timer = undefined;
  try { sessionStorage.removeItem(SESSION); } catch { /* nothing kept */ }
}

/** Starts the collector once per page: now if allowed, else when the visitor allows analytics. */
export function startFactoryAnalytics(): void {
  const config = ANALYTICS_CONFIG.factory;
  if (!config || started || navigator.webdriver) return;
  started = true;
  const cookieless = config.mode === "cookieless";
  if (cookieless || hasConsent("analytics")) begin(cookieless);
  if (!cookieless) onConsentChange((choices) => (choices.analytics ? begin(false) : stop()));

  document.addEventListener("click", onClick, { capture: true, passive: true });
  document.addEventListener("auxclick", onClick, { capture: true, passive: true });
  // A delivered message (ContactForm: the form service's receipt) and a video the visitor started (EmbedFrame).
  window.addEventListener("site:form-sent", (event) => {
    const receipt = (event as CustomEvent<{ receipt?: string }>).detail?.receipt;
    if (typeof receipt === "string" && receipt.length <= 400) track({ t: "form_submit", rc: receipt });
  });
  window.addEventListener("site:embed-load", (event) => {
    const detail = (event as CustomEvent<{ kind?: string; provider?: string; byClick?: boolean }>).detail;
    if (detail?.kind === "video" && detail.byClick) track({ t: "video_play", ...(detail.provider ? { x: detail.provider.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40) } : {}) });
  });
  window.addEventListener("pagehide", () => send());
  window.addEventListener("pageshow", (event) => { if (event.persisted && active) pageView(cookieless); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") send(); });

  // The site's own events: window.siteAnalytics.track("name"), names of a-z 0-9 _ -, up to 20 a page.
  (window as unknown as { siteAnalytics?: { track(name: string): void } }).siteAnalytics = {
    track(name: string) {
      const value = String(name).toLowerCase();
      if (!/^[a-z0-9][a-z0-9_-]{0,39}$/.test(value)) return;
      if (!customNames.has(value) && customNames.size >= MAX_CUSTOM) return;
      customNames.add(value);
      track({ t: "custom", x: value });
    },
  };
}

/** Tests only: back to before startFactoryAnalytics. */
export function resetFactoryAnalytics() {
  started = false;
  stop();
  customNames = new Set();
}
