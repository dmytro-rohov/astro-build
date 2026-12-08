/**
 * v3.26: a text's marks (**bold**, *italic*; no links): shown on the page (renderMarks), dropped where words must be
 * plain (marksToPlain), and the data fields that never take them (PLAIN_FIELDS). No imports: the editor's bridge runs
 * it in the browser too (richtext.ts would bring the schema, whose library the preview's CSP refuses).
 */

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

/** **bold** and *italic* of HTML-escaped words. */
export const emphasis = (value: string) => value.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/\*([^*]+)\*/g, "<em>$1</em>");

/**
 * v3.24: a description the client may mark with bold and italic (the editor's toolbar), shown inline: HTML-escaped
 * first, then **bold** and *italic*; no links and no line breaks (a description is one run of words; a link written in
 * it stays plain text). Empty for none.
 */
export function renderMarks(value: string | null | undefined): string {
  if (!value) return "";
  const html = emphasis(escapeHtml(value));
  // v3.26: words with marks in a span of their own: a text the site shows bold (a heading) with words the client set
  // apart shows those bold and the rest normal (.marks in base styles); words without marks stay as they were.
  return html.includes("<strong>") || html.includes("<em>") ? `<span class="marks">${html}</span>` : html;
}

/** v3.24: a text's words without its marks (meta tags, structured data, alt and aria texts: plain places). */
export function marksToPlain<T extends string | null | undefined>(value: T): T {
  return (typeof value === "string" ? value.replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\*([^*]+)\*/g, "$1") : value) as T;
}

/**
 * v3.26: one-line fields that are data, not words (numbers a counter reads, prices, times, years, the wordmark, a frame's
 * title, addresses): shown as written, never marked; the editor's popup offers no bold or italic for them.
 */
export const PLAIN_FIELDS = new Set(["value", "price", "period", "duration", "year", "start", "end", "wordmark", "frameTitle", "href", "email", "phone"]);
