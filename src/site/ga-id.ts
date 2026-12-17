/**
 * v3.28.4: the GA4 Measurement ID a build ships ("virtual:site/analytics", src/site/vite-plugin.ts), checked at build
 * time: the trimmed ID when it is one ("G-" and capital letters or digits) and not the placeholder of an example
 * .env, else "" (Google Analytics off). The check and its placeholder stay out of the browser's scripts.
 */
const PLACEHOLDER = "G-XXXXXXXXXX";

export function gaMeasurementId(value: string): string {
  const id = value.trim();
  return /^G-[A-Z0-9]+$/.test(id) && id !== PLACEHOLDER ? id : "";
}
