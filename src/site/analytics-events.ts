/**
 * v3.28: Factory Analytics' click classes (scripts/factory-analytics.ts). Pure TS (tests): what a click on a link or a
 * button is, as a type and a coarse detail: a social network, a file type, a booking service, a call to action's
 * section. Never the link's text, its address, a phone number or an e-mail address.
 */
const SOCIAL: [string, RegExp][] = [
  ["facebook", /(^|\.)(facebook\.com|fb\.com|fb\.me)$/], ["instagram", /(^|\.)instagram\.com$/], ["tiktok", /(^|\.)tiktok\.com$/],
  ["youtube", /(^|\.)(youtube\.com|youtu\.be)$/], ["linkedin", /(^|\.)linkedin\.com$/], ["x", /(^|\.)(x\.com|twitter\.com)$/],
  ["pinterest", /(^|\.)pinterest\.[a-z.]+$/], ["threads", /(^|\.)threads\.(net|com)$/], ["telegram", /(^|\.)t\.me$/],
];
/** v3.28.3: the social network of a host ("instagram"), or undefined (also the author card's link, src/site/blog.ts). */
export const socialNetwork = (host: string) => SOCIAL.find(([, pattern]) => pattern.test(host.toLowerCase().replace(/^www\./, "")))?.[0];
const BOOKING: [string, RegExp][] = [
  ["booksy", /(^|\.)booksy\.com$/], ["calendly", /(^|\.)calendly\.com$/], ["znanylekarz", /(^|\.)znanylekarz\.pl$/], ["fresha", /(^|\.)fresha\.com$/],
  ["treatwell", /(^|\.)treatwell\.[a-z.]+$/], ["simplybook", /(^|\.)simplybook\.[a-z.]+$/], ["setmore", /(^|\.)setmore\.com$/], ["moment", /(^|\.)moment\.pl$/],
];
const FILE = /\.(pdf|docx?|xlsx?|pptx?|odt|ods|odp|csv|txt|zip|rtf|epub)$/i;

/** What a click on a link or a button is, coarse (never its text, never an address or a number). */
export function classify(target: { href?: string; isButton: boolean; booking?: boolean; section?: string }, base = typeof location === "undefined" ? "https://example.invalid/" : location.href): { t: string; x?: string } | null {
  const href = target.href ?? "";
  if (/^tel:/i.test(href)) return { t: "click_phone" };
  if (/^mailto:/i.test(href)) return { t: "click_email" };
  if (/^whatsapp:/i.test(href)) return { t: "click_whatsapp" };
  let url: URL | undefined;
  try { url = href ? new URL(href, base) : undefined; } catch { url = undefined; }
  const host = url?.hostname.toLowerCase().replace(/^www\./, "") ?? "";
  if (url && (host === "wa.me" || host === "api.whatsapp.com" || host === "chat.whatsapp.com")) return { t: "click_whatsapp" };
  if (url && (/^(maps\.google\.|maps\.app\.goo\.gl$)/.test(host) || (/(^|\.)google\.[a-z.]+$/.test(host) && url.pathname.startsWith("/maps")) || (host === "goo.gl" && url.pathname.startsWith("/maps")))) return { t: "click_directions", x: "google-maps" };
  if (url && host === "maps.apple.com") return { t: "click_directions", x: "apple-maps" };
  if (url && /(^|\.)waze\.com$/.test(host)) return { t: "click_directions", x: "waze" };
  if (target.booking) return { t: "click_booking", x: "site" };
  const booking = BOOKING.find(([, test]) => test.test(host));
  if (url && booking) return { t: "click_booking", x: booking[0] };
  const social = SOCIAL.find(([, test]) => test.test(host));
  if (url && social) return { t: "click_social", x: social[0] };
  const file = url ? FILE.exec(url.pathname) : null;
  if (file) return { t: "click_file", x: file[1].toLowerCase() };
  if (target.isButton) {
    const section = (target.section ?? "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40);
    return { t: "click_cta", ...(section ? { x: section } : {}) };
  }
  return null;
}

