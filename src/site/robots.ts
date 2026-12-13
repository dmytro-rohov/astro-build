/**
 * v3.27: the robots rules of a site. A page's robots meta from its directives (pages[].seo.robots) and the checks of
 * a site's own robots.txt (meta.seo.robotsTxt). Pure TS (tests, astro.config.mjs, the schema).
 *
 * "Do not index" is always noindex (meta), never a Disallow: a crawler that may not fetch a page never sees its
 * noindex. The engine only refuses what is broken (not a rule, a rule outside a group, a relative sitemap); whether
 * rules are wise is the publisher's question (the Factory's panel warns about them).
 */

/** Optional robots directives of one page, on top of index/noindex. */
export type RobotsDirectives = {
  nofollow?: boolean;
  noarchive?: boolean;
  nosnippet?: boolean;
  noimageindex?: boolean;
  /** Longest text snippet in characters; -1: no limit, 0: none. */
  maxSnippet?: number;
  maxImagePreview?: "none" | "standard" | "large";
};

/**
 * The robots meta of a page. Indexable: "index, follow, max-image-preview:large" (the engine's default since v3.12)
 * with the page's directives; not indexable: "noindex, follow" (or nofollow). Directives about snippets mean
 * nothing on a page that is not indexed, so they are left out there.
 */
export function robotsContent(noindex: boolean, directives: RobotsDirectives = {}): string {
  const follow = directives.nofollow ? "nofollow" : "follow";
  if (noindex) return `noindex, ${follow}`;

  return [
    "index",
    follow,
    ...(directives.noarchive ? ["noarchive"] : []),
    ...(directives.nosnippet ? ["nosnippet"] : []),
    ...(directives.noimageindex ? ["noimageindex"] : []),
    ...(directives.maxSnippet !== undefined ? [`max-snippet:${directives.maxSnippet}`] : []),
    `max-image-preview:${directives.maxImagePreview ?? "large"}`,
  ].join(", ");
}

/** Longest robots.txt a site may have (Google reads the first 500 KiB; a hand-written file is far shorter). */
export const ROBOTS_TXT_MAX = 16_384;

export type RobotsTxtProblem = { line: number; message: string };

// eslint-disable-next-line no-control-regex -- control characters are the point
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const RULE = /^([A-Za-z][A-Za-z-]*)\s*:\s*(.*)$/;
const GROUP_RULES = new Set(["allow", "disallow", "crawl-delay", "clean-param"]);

/** The rules of a robots.txt, one per line that has one: { line, field (lowercase), value }. Comments and blank lines are skipped. */
export function robotsTxtRules(text: string): { line: number; field: string; value: string }[] {
  return text.split(/\r?\n/).flatMap((raw, index) => {
    const line = raw.replace(/#.*$/, "").trim();
    const match = RULE.exec(line);
    return match ? [{ line: index + 1, field: match[1].toLowerCase(), value: match[2].trim() }] : [];
  });
}

/**
 * What makes a robots.txt broken (crawlers would skip or misread it): a line that is no rule, an Allow or Disallow
 * before any User-agent, a path that does not start with "/" or "*", a Sitemap that is not an absolute http(s) URL,
 * control characters, a file over ROBOTS_TXT_MAX. Unknown fields are allowed: crawlers ignore them.
 */
export function robotsTxtProblems(text: string): RobotsTxtProblem[] {
  if (text.length > ROBOTS_TXT_MAX) return [{ line: 0, message: `robots.txt is longer than ${ROBOTS_TXT_MAX} characters.` }];

  const problems: RobotsTxtProblem[] = [];
  let agent = false;

  text.split(/\r?\n/).forEach((raw, index) => {
    const line = index + 1;
    if (CONTROL.test(raw)) {
      problems.push({ line, message: "Contains control characters." });
      return;
    }

    const rule = raw.replace(/#.*$/, "").trim();
    if (!rule) return;

    const match = RULE.exec(rule);
    if (!match) {
      problems.push({ line, message: `Not a robots.txt rule (expected "Field: value"): ${rule.slice(0, 60)}` });
      return;
    }

    const field = match[1].toLowerCase();
    const value = match[2].trim();

    if (field === "user-agent") {
      if (!value) problems.push({ line, message: "User-agent needs a value (\"*\" for every crawler)." });
      agent = true;
    } else if (GROUP_RULES.has(field)) {
      if (!agent) problems.push({ line, message: `${match[1]} before any User-agent line.` });
      if ((field === "allow" || field === "disallow") && value && !/^[/*]/.test(value)) {
        problems.push({ line, message: `${match[1]} path must start with "/" or "*".` });
      }
    } else if (field === "sitemap") {
      try {
        if (!/^https?:$/.test(new URL(value).protocol)) throw new Error("protocol");
      } catch {
        problems.push({ line, message: "Sitemap must be an absolute http(s) URL." });
      }
    }
  });

  return problems;
}

/** The text served as robots.txt: line endings "\n", no trailing spaces, one final newline. */
export function normalizeRobotsTxt(text: string): string {
  const lines = text.split(/\r?\n/).map((line) => line.replace(/\s+$/, ""));
  while (lines.length && !lines.at(-1)) lines.pop();
  return `${lines.join("\n")}\n`;
}
