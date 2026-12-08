/**
 * v3.26: every text the client may mark (bold, italic) shows its marks on the page and nowhere else as asterisks.
 * Takes a generated site (make-catalog), wraps the first word of every editable word field in **…** and the last one in
 * *…* (where the limit allows), builds it and scans the HTML: no "**" or "*word" in the page's words or attributes, no
 * <strong>/<em> inside an attribute, no asterisks in structured data. Data fields (numbers, prices, years, the
 * wordmark) are left alone: they stay plain.
 *
 * Usage: tsx scripts/site/marks-check.ts --site .generated/marks [--out .generated/marks-dist] [--no-build]
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { getFlag } from "./args";

type CatalogField = { path: string; fieldType?: string; editable?: boolean; max?: number; type?: string };
type CatalogPart = { type: string; content: CatalogField[] };

/** One-line fields that are data, not words: never marked (src/site/richtext.ts PLAIN_FIELDS). */
const PLAIN = new Set(["value", "price", "period", "duration", "year", "wordmark", "frameTitle", "href", "email", "phone", "start", "end", "alt"]);

const siteDir = getFlag("site") ?? ".generated/marks";
const out = getFlag("out") ?? ".generated/marks-dist";
const catalog = JSON.parse(fs.readFileSync("dist-catalog/catalog.json", "utf8")) as { sections: CatalogPart[]; layout: CatalogPart[] };

/** The word paths of a part: editable text and textarea fields, and the labels of editable links. */
function wordPaths(part: CatalogPart | undefined): { path: string; max: number }[] {
  if (!part) return [];
  const links = new Set(part.content.filter((field) => field.fieldType === "link" && field.editable).map((field) => field.path));
  return part.content.flatMap((field) => {
    const name = field.path.split(".").pop()!.replace("[]", "");
    if (PLAIN.has(name) || field.type !== "string") return [];
    const parent = field.path.replace(/\.label$/, "");
    const word = (field.editable && (field.fieldType === "text" || field.fieldType === "textarea")) || (name === "label" && links.has(parent));
    return word ? [{ path: field.path, max: field.max ?? 200 }] : [];
  });
}

/** The value with its first word bold and its last word italic, when the limit leaves room. */
function marked(value: string, max: number): string {
  const words = value.split(" ");
  if (!/[\p{L}\d]/u.test(words[0]) || value.length + 4 > max) return value;
  words[0] = `**${words[0]}**`;
  const last = words.length - 1;
  if (last > 0 && /^[\p{L}\d]+$/u.test(words[last]) && value.length + 6 <= max) words[last] = `*${words[last]}*`;
  return words.join(" ");
}

/** Every value at a path ("items[].title"): its holder and key, through the lists. */
function mark(content: unknown, at: string[], max: number, counter: { n: number }) {
  if (!content || typeof content !== "object") return;
  const [head, ...rest] = at;
  const list = head.endsWith("[]");
  const key = list ? head.slice(0, -2) : head;
  const value = (content as Record<string, unknown>)[key];
  if (list) {
    if (Array.isArray(value)) for (const item of value) mark(item, rest, max, counter);
    return;
  }
  if (rest.length) return mark(value, rest, max, counter);
  if (typeof value === "string") {
    const next = marked(value, max);
    if (next !== value) counter.n++;
    (content as Record<string, unknown>)[key] = next;
  }
}

const file = path.join(siteDir, "site.json");
const site = JSON.parse(fs.readFileSync(file, "utf8")) as { pages: { sections: { type: string; content: unknown }[] }[]; layout?: Record<string, { content?: unknown }> };
const counter = { n: 0 };
for (const page of site.pages) {
  for (const section of page.sections) {
    for (const field of wordPaths(catalog.sections.find((entry) => entry.type === section.type))) mark(section.content, field.path.split("."), field.max, counter);
  }
}
for (const [name, part] of Object.entries(site.layout ?? {})) {
  for (const field of wordPaths(catalog.layout.find((entry) => entry.type === name))) mark(part?.content, field.path.split("."), field.max, counter);
}
fs.writeFileSync(file, `${JSON.stringify(site, null, 2)}\n`);
console.log(`marked ${counter.n} texts in ${file}`);

if (process.argv.includes("--no-build")) process.exit(0);
execFileSync("npm", ["run", "site:build", "--", "--site", siteDir, "--out", out], { stdio: ["ignore", "ignore", "inherit"] });

// ---- the scan ---------------------------------------------------------------------------------------------------------
const problems: string[] = [];
const htmlFiles = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const full = path.join(dir, entry.name);
  return entry.isDirectory() ? htmlFiles(full) : entry.name.endsWith(".html") ? [full] : [];
});
const STAR = /\*\*|\*[\p{L}\d]|[\p{L}\d]\*/u;
for (const page of htmlFiles(out)) {
  const html = fs.readFileSync(page, "utf8");
  const where = path.relative(out, page);
  // Structured data: plain words only.
  for (const match of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    if (STAR.test(match[1]) || /<(strong|em)>/.test(match[1])) problems.push(`${where}: structured data: ${match[1].match(/.{0,60}(\*|<strong>|<em>).{0,40}/)?.[0]}`);
  }
  const body = html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<style[\s\S]*?<\/style>/g, "");
  // Attributes: plain words (the element and the attribute named).
  for (const match of body.matchAll(/<([a-zA-Z][\w-]*)((?:\s[^>]*)?)>/g)) {
    const owner = `<${match[1]}${/class="([^"]*)"/.exec(match[2])?.[1] ? ` .${/class="([^"]*)"/.exec(match[2])![1].split(" ")[0]}` : ""}>`;
    for (const attribute of match[2].matchAll(/\s([a-z-:]+)="([^"]*)"/g)) {
      if (attribute[1] !== "class" && (STAR.test(attribute[2]) || /&lt;(strong|em)|<(strong|em)/.test(attribute[2]))) problems.push(`attribute ${attribute[1]} of ${owner}`);
    }
  }
  // Words: no asterisks left (the element holding them named).
  for (const match of body.matchAll(/<([a-zA-Z][\w-]*)((?:\s[^>]*)?)>([^<]*)/g)) {
    if (!STAR.test(match[3])) continue;
    const kind = /class="([^"]*)"/.exec(match[2])?.[1].split(" ")[0];
    problems.push(`text in <${match[1]}${kind ? ` .${kind}` : ""}>: "${match[3].trim().slice(0, 60)}"`);
  }
  void where;
}
const counts = new Map<string, number>();
for (const line of problems) counts.set(line, (counts.get(line) ?? 0) + 1);
const unique = [...counts.keys()].sort();
for (const line of unique.slice(0, 300)) console.log(`✖ ${line} ×${counts.get(line)}`);
console.log(unique.length ? `✖ ${unique.length} places show marks as asterisks or HTML` : "✔ every mark shown, none leaked");
process.exit(unique.length ? 1 : 0);
