/**
 * Characters no text of site.json may hold (fields.ts: text, multilineText, richTextLite): control characters (except
 * tab and line breaks), zero-width space, LRM/RLM and bidi overrides/isolates: invisible, break HTML parsing or spoof
 * text direction. v3.27.2: a module of its own, without Zod: the editor bridge checks the texts of a contact form shown
 * live with the same rule (src/site/editor-bridge.ts) and its script must not bring Zod along.
 */
// eslint-disable-next-line no-control-regex -- matching control characters is the point
export const UNSAFE_CHARACTERS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069]/;
