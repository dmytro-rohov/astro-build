/**
 * v3.27: a site's own structured data (meta.seo.jsonLd, pages[].seo.jsonLd): schema.org nodes the publisher writes
 * by hand, added to the page's one @graph after the nodes the engine makes. Pure TS (the schema, tests).
 *
 * The nodes are data: they are serialized with serializeJsonLd (no "</script>" can close the tag) and never run.
 * Whether they describe what the page really shows is the publisher's responsibility (Google's structured data
 * policies); the engine only refuses what is not schema.org JSON-LD or too big.
 */

export const JSONLD_MAX_NODES = 20;
export const JSONLD_MAX_BYTES = 32_768;
export const JSONLD_MAX_DEPTH = 12;

type Node = Record<string, unknown>;

const SCHEMA_ORG = /^https?:\/\/schema\.org\/?$/;

const isPlainObject = (value: unknown): value is Node =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function depthOf(value: unknown): number {
  if (Array.isArray(value)) return 1 + Math.max(0, ...value.map(depthOf));
  if (isPlainObject(value)) return 1 + Math.max(0, ...Object.values(value).map(depthOf));
  return 0;
}

/** Why a list of nodes cannot go into the page, one message per problem (empty: fine). */
export function jsonLdProblems(nodes: unknown[]): string[] {
  const problems: string[] = [];

  if (nodes.length > JSONLD_MAX_NODES) problems.push(`At most ${JSONLD_MAX_NODES} nodes.`);

  nodes.forEach((node, index) => {
    const at = `Node ${index + 1}`;
    if (!isPlainObject(node)) {
      problems.push(`${at}: must be an object.`);
      return;
    }

    const type = node["@type"];
    const typed = typeof type === "string" ? type.trim() !== "" : Array.isArray(type) && type.length > 0 && type.every((entry) => typeof entry === "string" && entry.trim() !== "");
    if (!typed) problems.push(`${at}: needs "@type" (e.g. "Service").`);

    const context = node["@context"];
    if (context !== undefined && !(typeof context === "string" && SCHEMA_ORG.test(context))) {
      problems.push(`${at}: only the schema.org vocabulary ("@context": "https://schema.org") is supported.`);
    }

    if ("@graph" in node) problems.push(`${at}: give the nodes as a list, not inside "@graph".`);
    if (depthOf(node) > JSONLD_MAX_DEPTH) problems.push(`${at}: nested deeper than ${JSONLD_MAX_DEPTH} levels.`);
  });

  if (new TextEncoder().encode(JSON.stringify(nodes)).length > JSONLD_MAX_BYTES) {
    problems.push(`Longer than ${JSONLD_MAX_BYTES / 1024} KB.`);
  }

  return problems;
}

/** A node as it goes into the page's @graph: without its own @context (the graph has schema.org's). */
export function graphNode(node: Node): Node {
  return Object.fromEntries(Object.entries(node).filter(([key]) => key !== "@context"));
}
