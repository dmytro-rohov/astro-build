/**
 * v3.31: the site for AI assistants (ChatGPT, Claude, Gemini, Perplexity and the like), written after the build
 * (astro.config.mjs, the "mytko-agent-pages" integration): every indexable page also as Markdown at its address with
 * ".md" (/about.md, /index.md for the home page) and /llms.txt (llmstxt.org): the site's name and description, the
 * business facts of its JSON-LD (the owner's node: address, phone, hours, area…), then every page with its
 * description and its Markdown address. Made from the built HTML, so it always says what the pages say; only the
 * page's <main> goes in, never what is decoration or a control (icons, buttons, forms, aria-hidden parts, the texts
 * for screen readers only). Nothing of it shows on the site itself. Never in a SITE_NOINDEX build (the previews) nor
 * on a site kept out of search (meta.seo.noindex); never for a page with noindex or a canonical elsewhere.
 */
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

// ---- HTML → Markdown (the same rules as the Mytko Factory app's own pages) ------------------------------------------

type Element = { tag: string; attrs: Record<string, string>; children: Node[] };
type Node = Element | string;

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
/** Never text for a reader: drawings, controls, scripts, the navigation (the page lists its own links). */
const SKIP = new Set(["script", "style", "svg", "template", "noscript", "button", "form", "input", "select", "textarea", "iframe", "nav", "img", "picture", "video", "audio", "canvas", "dialog"]);
const BLOCK = new Set(["p", "div", "section", "article", "header", "footer", "aside", "main", "figure", "figcaption", "blockquote", "ul", "ol", "li", "h1", "h2", "h3", "h4", "h5", "h6", "details", "summary", "dl", "dt", "dd", "table", "thead", "tbody", "tr", "hr"]);
const HEADING = /^h([1-6])$/;
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", middot: "·", hellip: "…", ndash: "-", laquo: "«", raquo: "»" };
const decode = (text: string) => text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (whole, name: string) => {
  if (name[0] === "#") {
    const code = name[1].toLowerCase() === "x" ? Number.parseInt(name.slice(2), 16) : Number.parseInt(name.slice(1), 10);
    return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
  }
  return ENTITIES[name.toLowerCase()] ?? whole;
});

/** The engine's own HTML (well formed, quoted attributes) as a tree; a stray closing tag closes up to its element. */
function parse(html: string): Element {
  const root: Element = { tag: "#root", attrs: {}, children: [] };
  const stack: Element[] = [root];
  const token = /<!--[\s\S]*?-->|<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|[^<]+|</g;
  for (const match of html.matchAll(token)) {
    const [whole, closing, opening, rawAttrs, selfClosing] = match;
    const top = stack[stack.length - 1];
    if (whole.startsWith("<!--")) continue;
    if (closing) {
      const name = closing.toLowerCase();
      const at = stack.map((element) => element.tag).lastIndexOf(name);
      if (at > 0) stack.length = at;
      continue;
    }
    if (opening) {
      const attrs: Record<string, string> = {};
      for (const attr of (rawAttrs ?? "").matchAll(/([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) attrs[attr[1].toLowerCase()] = decode(attr[2] ?? attr[3] ?? attr[4] ?? "");
      const element: Element = { tag: opening.toLowerCase(), attrs, children: [] };
      top.children.push(element);
      if (!selfClosing && !VOID.has(element.tag)) stack.push(element);
      continue;
    }
    top.children.push(decode(whole));
  }
  return root;
}

const hidden = (element: Element) =>
  SKIP.has(element.tag) || "hidden" in element.attrs || "popover" in element.attrs || element.attrs["aria-hidden"] === "true" || element.attrs["data-md"] === "skip" ||
  /(?:^|\s)(?:visually-hidden|sr-only)(?:\s|$)/.test(element.attrs.class ?? "");
const isBlock = (node: Node): boolean => typeof node !== "string" && !hidden(node) && (BLOCK.has(node.tag) || node.children.some(isBlock));

// A soft break between inline parts (<strong>Title</strong><span>Text</span>): a space, unless there is one already.
const SOFT = "\u0001";
// eslint-disable-next-line no-control-regex -- the soft break is a control character on purpose (never in a page's text)
const tidy = (text: string) => text.replace(/\u0001/g, " ").replace(/\s+/g, " ").replace(/ ([,.;:!?)])/g, "$1").replace(/\( /g, "(").trim();

/** An address for a reader outside the site: absolute; page anchors and scripts are no address. */
function hrefOf(element: Element, origin: string): string | undefined {
  const href = element.attrs.href?.trim();
  if (!href || href.startsWith("#") || /^javascript:/i.test(href)) return undefined;
  if (/^(?:https?:|mailto:|tel:)/i.test(href)) return href;
  return href.startsWith("/") ? origin + href : undefined;
}

/** The inline text of an element (links, emphasis), its blocks joined by " · " when it has any (a link card). */
function inline(node: Node, origin: string): string {
  if (typeof node === "string") return node;
  if (hidden(node)) return "";
  if (node.tag === "br") return " ";
  const nested = node.children.some(isBlock);
  const inner = nested ? node.children.map((child) => tidy(inline(child, origin))).filter(Boolean).join(" · ") : node.children.map((child) => inline(child, origin)).join("");
  const text = tidy(inner);
  if (!text) return "";
  if (node.tag === "a") {
    const href = hrefOf(node, origin);
    return href ? `${SOFT}[${text}](${href})${SOFT}` : `${SOFT}${text}${SOFT}`;
  }
  if (node.tag === "strong" || node.tag === "b") return `${SOFT}**${text}**${SOFT}`;
  if (node.tag === "em" || node.tag === "i") return `${SOFT}*${text}*${SOFT}`;
  if (node.tag === "code") return `${SOFT}\`${text}\`${SOFT}`;
  return `${SOFT}${inner}${SOFT}`;
}

/** The Markdown blocks of an element: headings, paragraphs, lists, quotes, questions (details), tables. */
function blocks(node: Node, origin: string, list?: { ordered: boolean; index: number }): string[] {
  if (typeof node === "string") {
    const text = tidy(node);
    return text ? [text] : [];
  }
  if (hidden(node)) return [];
  const heading = HEADING.exec(node.tag);
  if (heading) {
    const text = tidy(inline(node, origin));
    return text ? [`${"#".repeat(Number(heading[1]))} ${text}`] : [];
  }
  if (node.tag === "hr") return ["---"];
  // A card that is one link: one line with its address.
  if (node.tag === "a" && node.children.some(isBlock)) {
    const text = tidy(inline(node, origin));
    return text ? [text] : [];
  }
  if (node.tag === "ul" || node.tag === "ol") {
    // Plain items one under another (one block); an item that is a small section stands apart.
    const state = { ordered: node.tag === "ol", index: 0 };
    const out: string[] = [];
    let items: string[] = [];
    for (const child of node.children) {
      // The line breaks between the items in the HTML are no break in the list.
      if (typeof child === "string" && !child.trim()) continue;
      const parts = blocks(child, origin, state);
      const item = typeof child !== "string" && child.tag === "li" && !child.children.some(isBlock);
      if (item) items.push(...parts);
      else {
        if (items.length) out.push(items.join("\n"));
        items = [];
        out.push(...parts);
      }
    }
    if (items.length) out.push(items.join("\n"));
    return out;
  }
  if (node.tag === "li") {
    // A list item with its own headings or paragraphs (a step, a card) reads as a small section, not as one bullet.
    if (node.children.some(isBlock)) return node.children.flatMap((child) => blocks(child, origin));
    const text = tidy(inline(node, origin));
    if (!text) return [];
    const marker = list?.ordered ? `${++list.index}.` : "-";
    return [`${marker} ${text}`];
  }
  if (node.tag === "summary") {
    const text = tidy(inline(node, origin));
    return text ? [`### ${text}`] : [];
  }
  if (node.tag === "blockquote") return node.children.flatMap((child) => blocks(child, origin)).map((line) => `> ${line}`);
  if (node.tag === "dt") {
    const text = tidy(inline(node, origin));
    return text ? [`**${text}**`] : [];
  }
  if (node.tag === "table") return table(node, origin);
  if (!isBlock(node)) {
    const text = tidy(inline(node, origin));
    return text ? [text] : [];
  }
  // A container: its block children each on their own, the inline runs between them as paragraphs.
  const out: string[] = [];
  let run: Node[] = [];
  const flush = () => {
    const text = tidy(run.map((child) => inline(child, origin)).join(""));
    if (text) out.push(text);
    run = [];
  };
  for (const child of node.children) {
    if (isBlock(child)) {
      flush();
      out.push(...blocks(child, origin));
    } else run.push(child);
  }
  flush();
  return out;
}

function table(node: Element, origin: string): string[] {
  const rows: Element[] = [];
  const collect = (element: Element) => {
    for (const child of element.children) {
      if (typeof child === "string" || hidden(child)) continue;
      if (child.tag === "tr") rows.push(child);
      else collect(child);
    }
  };
  collect(node);
  const lines = rows.map((row) => `| ${row.children.filter((cell): cell is Element => typeof cell !== "string" && (cell.tag === "td" || cell.tag === "th")).map((cell) => tidy(inline(cell, origin)).replace(/\|/g, "\\|")).join(" | ")} |`);
  if (lines.length) lines.splice(1, 0, `|${" --- |".repeat((lines[0].match(/ \| /g)?.length ?? 0) + 1)}`);
  return lines.length ? [lines.join("\n")] : [];
}

/** The text of a page's <main> as Markdown (links absolute to `origin`). */
export function htmlToMarkdown(html: string, origin: string): string {
  const main = /<main\b[\s\S]*?<\/main>/i.exec(html)?.[0] ?? html;
  return blocks(parse(main), origin).join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
}

// ---- one page ------------------------------------------------------------------------------------------------------

const attrOf = (tag: string, name: string) => decode(new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? "");
const tagOf = (html: string, pattern: RegExp) => pattern.exec(html)?.[0] ?? "";

export type BuiltPage = { path: string; url: string; title: string; description: string; lang: string; html: string };

/**
 * A built page as the AI pages see it, or undefined when it has none: noindex (robots meta), no canonical, or a
 * canonical elsewhere (another page or another site says the same).
 */
export function builtPage(html: string, origin: string, pagePath: string): BuiltPage | undefined {
  const robots = attrOf(tagOf(html, /<meta\s[^>]*name="robots"[^>]*>/i), "content");
  if (/noindex/i.test(robots)) return undefined;
  const canonical = attrOf(tagOf(html, /<link\s[^>]*rel="canonical"[^>]*>/i), "href");
  if (!canonical) return undefined;
  let url: URL;
  try { url = new URL(canonical); } catch { return undefined; }
  const own = new URL(pagePath, origin);
  if (url.origin !== own.origin || (url.pathname.replace(/\/+$/, "") || "/") !== (own.pathname.replace(/\/+$/, "") || "/")) return undefined;
  return {
    path: own.pathname.replace(/\/+$/, "") || "/",
    url: url.href,
    title: decode(/<title>([^<]*)<\/title>/i.exec(html)?.[1] ?? "").trim(),
    description: attrOf(tagOf(html, /<meta\s[^>]*name="description"[^>]*>/i), "content"),
    lang: attrOf(tagOf(html, /<html\b[^>]*>/i), "lang"),
    html,
  };
}

/** A page's Markdown address: "/" is /index.md, the others add ".md". */
export const markdownPath = (pagePath: string) => (pagePath === "/" ? "/index.md" : `${pagePath.replace(/\/+$/, "")}.md`);

const yaml = (value: string) => JSON.stringify(value);

/** One page as Markdown: front matter (title, description, address, language), then the text of its <main>. */
export function pageMarkdown(page: BuiltPage, origin: string): string {
  const front = ["---", `title: ${yaml(page.title)}`, ...(page.description ? [`description: ${yaml(page.description)}`] : []), `url: ${yaml(page.url)}`, ...(page.lang ? [`language: ${yaml(page.lang)}`] : []), "---"];
  return `${front.join("\n")}\n\n${htmlToMarkdown(page.html, origin)}\n`;
}

// ---- the business facts of the JSON-LD -------------------------------------------------------------------------------

type JsonLdNode = Record<string, unknown>;
/** The JSON-LD nodes that describe the page, not the owner. */
const NOT_OWNER = new Set(["WebSite", "WebPage", "AboutPage", "ContactPage", "BreadcrumbList", "ListItem", "FAQPage", "Question", "Answer", "Blog", "BlogPosting", "ImageObject", "PostalAddress", "OpeningHoursSpecification", "GeoCoordinates", "Offer"]);

/** The nodes of the page's JSON-LD (one @graph or plain nodes); a script that is no JSON gives none. */
export function jsonLdNodes(html: string): JsonLdNode[] {
  const nodes: JsonLdNode[] = [];
  for (const match of html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const data = JSON.parse(match[1]) as JsonLdNode | JsonLdNode[];
      for (const node of Array.isArray(data) ? data : [data]) {
        if (Array.isArray(node["@graph"])) nodes.push(...(node["@graph"] as JsonLdNode[]));
        else nodes.push(node);
      }
    } catch {
      // Not ours to fix here: no facts from it.
    }
  }
  return nodes;
}

const types = (node: JsonLdNode) => [node["@type"]].flat().filter((type): type is string => typeof type === "string");
const strings = (value: unknown): string[] => [value].flat().flatMap((item) => (typeof item === "string" ? [item] : item && typeof item === "object" && typeof (item as JsonLdNode).name === "string" ? [(item as JsonLdNode).name as string] : []));
const DAY = /(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|PublicHolidays)$/;

/** Opening hours as people write them: "Monday, Tuesday 09:00-17:00". */
function hours(value: unknown): string | undefined {
  const specs = [value].flat().filter((spec): spec is JsonLdNode => Boolean(spec) && typeof spec === "object");
  const lines = specs.flatMap((spec) => {
    const days = [spec.dayOfWeek].flat().flatMap((day) => (typeof day === "string" ? [DAY.exec(day)?.[1] ?? day] : []));
    return days.length && typeof spec.opens === "string" && typeof spec.closes === "string" ? [`${days.join(", ")} ${spec.opens.slice(0, 5)}-${spec.closes.slice(0, 5)}`] : [];
  });
  return lines.length ? lines.join("; ") : undefined;
}

/** The owner's facts for llms.txt: what its JSON-LD says (the business or the person), one "Label: value" each. */
export function ownerFacts(nodes: JsonLdNode[]): string[] {
  const owner = nodes.find((node) => typeof node.name === "string" && types(node).length > 0 && !types(node).some((type) => NOT_OWNER.has(type)));
  if (!owner) return [];
  const address = owner.address && typeof owner.address === "object" ? (owner.address as JsonLdNode) : undefined;
  const place = address ? [address.streetAddress, [address.postalCode, address.addressLocality].filter(Boolean).join(" "), address.addressRegion, address.addressCountry].filter((part) => typeof part === "string" && part).join(", ") : "";
  const facts: [string, string | undefined][] = [
    ["Type (schema.org)", types(owner).join(", ")],
    ["Address", place || undefined],
    ["Area served", strings(owner.areaServed).join(", ") || undefined],
    ["Phone", typeof owner.telephone === "string" ? owner.telephone : undefined],
    ["E-mail", typeof owner.email === "string" ? owner.email : undefined],
    ["Opening hours", hours(owner.openingHoursSpecification)],
    ["Price range", typeof owner.priceRange === "string" ? owner.priceRange : undefined],
    ["Topics", strings(owner.knowsAbout).join(", ") || undefined],
    ["Map", typeof owner.hasMap === "string" ? owner.hasMap : undefined],
    ["Profiles", strings(owner.sameAs).filter((url) => url !== owner.hasMap).join(", ") || undefined],
  ];
  return facts.flatMap(([label, value]) => (value ? [`- ${label}: ${value}`] : []));
}

// ---- llms.txt ------------------------------------------------------------------------------------------------------

/** A page's title without the site's name ("About | Studio" → "About"). */
const shortTitle = (title: string, siteName: string) => title.replace(new RegExp(`\\s*[|·–-]\\s*${siteName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`), "").trim() || title;

/** /llms.txt (llmstxt.org): the site, its owner's facts, its pages (the blog's posts apart), each with its Markdown. */
export function llmsTxt(pages: BuiltPage[], origin: string, options: { name: string; blogPath?: string }): string {
  const home = pages.find((page) => page.path === "/");
  const nodes = home ? jsonLdNodes(home.html) : [];
  const facts = ownerFacts(nodes);
  const inBlog = (page: BuiltPage) => Boolean(options.blogPath && page.path !== options.blogPath && page.path.startsWith(`${options.blogPath}/`));
  const line = (page: BuiltPage) => `- [${shortTitle(page.title, options.name)}](${origin}${markdownPath(page.path)})${page.description ? `: ${page.description}` : ""}`;
  const lines = [`# ${options.name}`, ""];
  if (home?.description) lines.push(`> ${home.description}`, "");
  if (facts.length) lines.push(...facts, "");
  lines.push("Every page below is also available as Markdown (the links), the same text as the page itself.", "", "## Pages", "");
  lines.push(...pages.filter((page) => !inBlog(page)).map(line));
  const posts = pages.filter(inBlog);
  if (posts.length) lines.push("", "## Blog", "", ...posts.map(line));
  return `${lines.join("\n")}\n`;
}

// ---- after the build -------------------------------------------------------------------------------------------------

/** The page address of a built HTML file: index.html → /, about/index.html and about.html → /about. */
export function pagePathOf(file: string): string {
  const parts = file.split(path.sep).join("/").replace(/\.html$/, "").split("/");
  if (parts.at(-1) === "index") parts.pop();
  return `/${parts.join("/")}`.replace(/\/+$/, "") || "/";
}

async function htmlFiles(dir: string, base = dir): Promise<string[]> {
  const found: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await htmlFiles(full, base)));
    else if (entry.name.endsWith(".html")) found.push(path.relative(base, full));
  }
  return found;
}

/**
 * Writes the AI pages into a built site: <page>.md beside every indexable page and /llms.txt. The home page first,
 * then the others by address. Returns the addresses written (tests, the build's log).
 */
export async function writeAgentPages(outDir: string, origin: string, options: { name: string; blogPath?: string }): Promise<string[]> {
  const pages: BuiltPage[] = [];
  for (const file of await htmlFiles(outDir)) {
    const page = builtPage(await readFile(path.join(outDir, file), "utf8"), origin, pagePathOf(file));
    if (page) pages.push(page);
  }
  pages.sort((a, b) => (a.path === "/" ? -1 : b.path === "/" ? 1 : a.path.localeCompare(b.path)));
  const written: string[] = [];
  for (const page of pages) {
    const target = path.join(outDir, ...markdownPath(page.path).split("/").filter(Boolean));
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, pageMarkdown(page, origin));
    written.push(markdownPath(page.path));
  }
  if (pages.length) {
    await writeFile(path.join(outDir, "llms.txt"), llmsTxt(pages, origin, options));
    written.push("/llms.txt");
  }
  return written;
}
