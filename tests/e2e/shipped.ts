/**
 * v3.28.4: what a production build ships to a visitor, read over HTTP as a browser gets it: the raw HTML of the pages,
 * the scripts and styles written into them, every script they load (with the modules it imports) and every
 * stylesheet; and the comments left in them. A comment in a site's source is a tell of a generated site: only the
 * Factory signature (src/site/signature.ts sourceComment) may stay. Used by the editor bridge spec (the demo, no
 * editor) and the generic site spec (the fixture sites and the catalog).
 */
import type { APIRequestContext } from "@playwright/test";
import ts from "typescript";
import { WORDMARK } from "../../src/site/signature";

export type ShippedFile = { url: string; kind: "html" | "js" | "css"; text: string };

/** A stand-in origin: a reference that resolves to another one is not the site's own file. */
const BASE = "http://site.invalid";

/** The path of a reference of the site's own (a script's src, a stylesheet's href, an import), or null. */
function ownPath(reference: string, from: string): string | null {
  const url = new URL(reference, new URL(from, BASE));
  return url.origin === BASE ? url.pathname : null;
}

/** The pages' HTML, the scripts and styles in them, and every script and stylesheet they load (each file once). */
export async function shippedFiles(request: APIRequestContext, pages: readonly string[]): Promise<ShippedFile[]> {
  const files: ShippedFile[] = [];
  const queue: string[] = [];
  const seen = new Set<string>();
  const load = (reference: string, from: string) => {
    const file = ownPath(reference, from);
    if (file && !seen.has(file)) {
      seen.add(file);
      queue.push(file);
    }
  };

  for (const page of pages) {
    const html = await (await request.get(page)).text();
    files.push({ url: page, kind: "html", text: html });

    for (const [tag] of html.matchAll(/<(?:script|link)\b[^>]*>/g)) {
      const src = /\ssrc="([^"]+)"/.exec(tag)?.[1];
      const href = /\srel="(?:stylesheet|modulepreload)"/.test(tag) ? /\shref="([^"]+)"/.exec(tag)?.[1] : undefined;
      for (const reference of [src, href]) if (reference) load(reference, page);
    }

    for (const [, element, attributes, body] of html.matchAll(/<(script|style)\b([^>]*)>([\s\S]*?)<\/\1>/g)) {
      if (element === "style") files.push({ url: `${page} <style>`, kind: "css", text: body });
      else if (!/\ssrc=/.test(attributes) && !/\stype="application\/ld\+json"/.test(attributes)) files.push({ url: `${page} <script>`, kind: "js", text: body });
    }
  }

  for (let file = queue.shift(); file; file = queue.shift()) {
    const text = await (await request.get(file)).text();
    const kind = file.endsWith(".css") ? "css" : "js";
    files.push({ url: file, kind, text });
    // Static and dynamic imports alike.
    if (kind === "js") for (const imported of ts.preProcessFile(text, true, true).importedFiles) load(imported.fileName, file);
  }

  return files;
}

/** Every `<!--` of an HTML file, as far as its `-->`. */
export function htmlComments(html: string): string[] {
  return [...html.matchAll(/<!--[\s\S]*?(?:-->|$)/g)].map(([comment]) => comment);
}

/** The Factory signature: the page source comment with the "mytko factory" wordmark. */
export const isSignature = (comment: string) => comment.includes(WORDMARK.split("\n")[0]);

/**
 * Every comment of a stylesheet, wherever it is (a selector, a value, between a property and its colon): a "/*" in a
 * string, after a backslash or in an unquoted url() is none (CSS Syntax: a comment cannot be in a token).
 */
export function cssComments(css: string): string[] {
  const found: string[] = [];
  const url = /url\(\s*(?=[^\s"')])/iy;

  for (let i = 0; i < css.length; i++) {
    const char = css[i];
    url.lastIndex = i;

    if (char === "\\") {
      i++;
    } else if (char === '"' || char === "'") {
      for (i++; i < css.length && css[i] !== char; i++) if (css[i] === "\\") i++;
    } else if (char === "/" && css[i + 1] === "*") {
      const end = css.indexOf("*/", i + 2);
      const stop = end === -1 ? css.length : end + 2;
      found.push(css.slice(i, stop));
      i = stop - 1;
    } else if (url.test(css) && !/[\w-]/.test(css[i - 1] ?? "")) {
      const end = css.indexOf(")", i);
      i = end === -1 ? css.length : end;
    }
  }

  return found;
}

/**
 * Every comment of a script, from its syntax tree (a `//` in a string, a template or a regular expression is none): the
 * comments after each token on its line and the ones before the next token.
 */
export function jsComments(code: string): string[] {
  const file = ts.createSourceFile("shipped.js", code, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const found = new Map<number, string>();
  const visit = (node: ts.Node): void => {
    for (const range of [...(ts.getLeadingCommentRanges(code, node.pos) ?? []), ...(ts.getTrailingCommentRanges(code, node.end) ?? [])]) {
      found.set(range.pos, code.slice(range.pos, range.end));
    }
    // A JSDoc comment is a node of its own: found above, nothing of it to walk.
    if (node.kind < ts.SyntaxKind.FirstJSDocNode || node.kind > ts.SyntaxKind.LastJSDocNode) node.getChildren(file).forEach(visit);
  };
  visit(file);
  return [...found.entries()].sort(([a], [b]) => a - b).map(([, comment]) => comment);
}

/** The comments a file must not ship: every one, but an HTML page's Factory signature. */
export function shippedComments(file: ShippedFile): string[] {
  if (file.kind === "html") return htmlComments(file.text).filter((comment) => !isSignature(comment));
  return file.kind === "css" ? cssComments(file.text) : jsComments(file.text);
}
