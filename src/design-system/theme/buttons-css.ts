/**
 * v3.27.1: a developer's own CSS for the site's buttons (site.json theme.customCss.buttons, the Factory panel's
 * "Zaawansowane" field). One pure check, no imports: the build (src/site/custom-css.ts), the editor bridge's live
 * preview (factory:custom-css) and the Factory (the catalog's button-styles.mjs) judge the same text the same way.
 *
 * It refuses, it never strips: CSS with any problem is not used at all (the build skips it with a warning, the bridge
 * keeps what it showed). Every problem has its line and column (1-based) and a code the Factory words for the client:
 * - forbidden-token: anything that loads or runs something, or could leave the style sheet (`url(`, `@import`, `<`, a
 *   backslash escape...), anywhere, also in comments and strings;
 * - unbalanced / unterminated: braces, parentheses, brackets; comments and strings;
 * - at-rule: only @media, @supports and @container around rules, and @keyframes whose name starts with "button";
 * - not-buttons: every selector must style a button: its subject (the last compound) is a button (the class `.button`
 *   or `.button--<kind>`, or `:is()`/`:where()` of those) or lies inside one (`.button--primary .icon`); no `+` or `~`,
 *   and `:has()`, `:not()`, `:is()`, `:where()` take button classes only. The page, the consent banner and its
 *   "cookie settings" link are never selected;
 * - position / z-index: no overlays (no fixed or sticky, z-index at most 10);
 * - content: no text drawn by CSS (it could fake a word such as "Akceptuj" on a button): `content` is "" or none;
 * - syntax: what the build's CSS minifier could not read: a declaration outside a rule or without a colon, a nested
 *   rule, a keyframe that is not from, to or a %, a selector going on after a pseudo-element, a condition of @media,
 *   @supports or @container that does not read ("(min-width 40rem)", "and" and "or" together), a second "!";
 * - too-long: more than BUTTONS_CSS_MAX characters (nothing else is checked then).
 * In the page (buttonsCssSheet, the build's and the bridge's one transform) every selector is scoped out of the site's
 * header (scopeButtonsCss): its buttons keep the theme's look.
 */

/** At most this many characters (theme.customCss.buttons). */
export const BUTTONS_CSS_MAX = 4096;

/** The cascade layer the CSS is put in (the last one: it wins over the engine's own button styles). */
export const BUTTONS_CSS_LAYER = "custom.buttons";

export const BUTTONS_CSS_CODES = [
  "forbidden-token", "unbalanced", "unterminated", "at-rule", "not-buttons", "position", "z-index", "content", "syntax", "too-long",
] as const;
export type ButtonsCssCode = (typeof BUTTONS_CSS_CODES)[number];

/** A problem: where (1-based line and column) and what; `detail` is the token, at-rule, selector or declaration. */
export type ButtonsCssProblem = { line: number; column: number; code: ButtonsCssCode; detail?: string };
export type ButtonsCssCheck = { ok: boolean; problems: ButtonsCssProblem[] };

/** Refused anywhere, case-insensitive (the longer token first where one contains another). */
export const BUTTONS_CSS_FORBIDDEN = [
  "url(", "@import", "@font-face", "@charset", "@namespace", "expression(", "javascript:", "behavior:", "-moz-binding",
  "</", "<", "\\", "image-set(", "image(", "cross-fade(", "element(", "src(", "paint(", "attr(",
] as const;

// At-rules already refused as forbidden tokens: not reported twice.
const FORBIDDEN_AT_RULES = new Set(["import", "font-face", "charset", "namespace"]);
const GROUP_AT_RULES = new Set(["media", "supports", "container"]);
const KEYFRAMES_NAME = /^button[A-Za-z0-9_-]*$/;
const KEYFRAME_SELECTOR = /^(?:from|to|\d{1,3}(?:\.\d+)?%)$/i;
const PROPERTY = /^(?:--[A-Za-z0-9_-]+|-?[A-Za-z_][A-Za-z0-9_-]*)$/;
const IMPORTANT = /\s*!\s*important\s*$/i;
const POSITIONS = new Set(["static", "relative", "absolute", "initial", "unset", "revert", "revert-layer"]);
const Z_INDEX_KEYWORDS = new Set(["auto", "initial", "unset", "revert", "revert-layer"]);
/** The highest z-index the CSS may set (the consent controls sit at 20, src/styles/state/_state.scss). */
export const BUTTONS_CSS_Z_INDEX_MAX = 10;
const CONTENT_VALUES = new Set(['""', "''", "none"]);
// Properties that can draw a text of their own (a list marker, the end of a cut text, a hyphen, emphasis marks).
const TEXT_PROPERTIES = new Set(["list-style", "list-style-type", "text-overflow", "hyphenate-character", "text-emphasis", "text-emphasis-style"]);
const NTH = new Set(["nth-child", "nth-last-child", "nth-of-type", "nth-last-of-type"]);
const AN_PLUS_B = /^\s*(?:odd|even|[+-]?\d*n(?:\s*[+-]\s*\d+)?|[+-]?\d+)\s*$/i;
const IDENT = /^(?:--|-?[A-Za-z_\u0080-\uffff])[A-Za-z0-9_\u0080-\uffff-]*/;
const BUTTON_CLASSES = /^\s*(?:\.button(?:--[A-Za-z0-9_-]+)?)+\s*$/;
const ATTRIBUTE = /^\[\s*-?[A-Za-z_][A-Za-z0-9_-]*\s*(?:[~|^$*]?=\s*(?:"[^"]*"|'[^']*'|-?[A-Za-z_][A-Za-z0-9_-]*)\s*(?:[iIsS]\s*)?)?\]$/;

const isButtonClass = (name: string) => name === "button" || (name.startsWith("button--") && name.length > "button--".length);
const isSpace = (char: string | undefined) => char === " " || char === "\t" || char === "\n" || char === "\r" || char === "\f";

/**
 * What every selector's subject gets in the page: the site's header (src/layouts/Header.astro: every navbar variant and
 * its phone menu are inside it) keeps the theme's buttons, so this CSS never draws there (the header is a layer of its
 * own over the page, z-index 200: a button there could cover the consent controls).
 */
export const BUTTONS_CSS_OUTSIDE = ":not(.site-header *)";

/**
 * The CSS as the build and the bridge put it on the page (one transform for both): every selector of a rule scoped out
 * of the site's header (scopeButtonsCss), in its cascade layer; "" for none. Only for CSS that passed checkButtonsCss.
 */
export function buttonsCssSheet(css: string): string {
  return css.trim() ? `@layer ${BUTTONS_CSS_LAYER} {\n${scopeButtonsCss(css)}\n}\n` : "";
}

/**
 * Every selector of every rule (also inside @media, @supports and @container; not the keyframes) with
 * BUTTONS_CSS_OUTSIDE on its subject, before a pseudo-element: `.button--primary::after` becomes
 * `.button--primary:not(.site-header *)::after`, `.button .icon` becomes `.button .icon:not(.site-header *)`.
 * Comments and strings stay as they are. CSS that fails checkButtonsCss is returned unchanged (it is never used).
 */
export function scopeButtonsCss(css: string): string {
  const { problems, subjects } = analyse(css);
  if (problems.length) return css;
  let scoped = css;
  for (const at of [...subjects].sort((a, b) => b - a)) scoped = `${scoped.slice(0, at)}${BUTTONS_CSS_OUTSIDE}${scoped.slice(at)}`;
  return scoped;
}

/** v3.27.1: checks a developer's CSS for the site's buttons (see above). Empty or white space only is fine. */
export function checkButtonsCss(css: string): ButtonsCssCheck {
  const { problems } = analyse(css);
  return { ok: problems.length === 0, problems };
}

/** The check's problems (in the order of the text) and, for scopeButtonsCss, where each selector's subject ends. */
function analyse(css: string): { problems: ButtonsCssProblem[]; subjects: number[] } {
  const problems: ButtonsCssProblem[] = [];
  const subjects: number[] = [];
  const lineStarts = [0];
  // Lines up to the limit only (a longer text is refused at the limit).
  for (let index = 0; index < Math.min(css.length, BUTTONS_CSS_MAX + 1); index++) if (css[index] === "\n") lineStarts.push(index + 1);
  const report = (index: number, code: ButtonsCssCode, detail?: string) => {
    let line = 0;
    while (line + 1 < lineStarts.length && lineStarts[line + 1] <= index) line++;
    problems.push({ line: line + 1, column: index - lineStarts[line] + 1, code, ...(detail ? { detail } : {}) });
  };
  const done = () => {
    problems.sort((a, b) => a.line - b.line || a.column - b.column);
    return { problems, subjects };
  };

  if (css.length > BUTTONS_CSS_MAX) {
    report(BUTTONS_CSS_MAX, "too-long", String(css.length));
    return done();
  }

  // Forbidden tokens, anywhere.
  const lower = css.toLowerCase();
  const taken = new Set<number>();
  for (const token of BUTTONS_CSS_FORBIDDEN) {
    for (let at = lower.indexOf(token); at >= 0; at = lower.indexOf(token, at + 1)) {
      if (taken.has(at)) continue;
      for (let index = at; index < at + token.length; index++) taken.add(index);
      report(at, "forbidden-token", token);
    }
  }

  // Comments and strings; braces, parentheses and brackets. `plain`: comments blanked (line breaks kept); `masked`:
  // also the words of strings blanked ("_"), so nothing in them counts as CSS.
  const plain = css.split("");
  const masked = css.split("");
  const pairs = new Map<number, number>();
  const open: number[] = [];
  const closers: Record<string, string> = { "}": "{", ")": "(", "]": "[" };
  let readable = true;

  for (let index = 0; index < css.length; index++) {
    const char = css[index];
    if (char === "/" && css[index + 1] === "*") {
      const end = css.indexOf("*/", index + 2);
      const last = end < 0 ? css.length - 1 : end + 1;
      for (let at = index; at <= last; at++) if (css[at] !== "\n") plain[at] = masked[at] = " ";
      if (end < 0) {
        report(index, "unterminated", "/*");
        readable = false;
      }
      index = last;
      continue;
    }
    if (char === '"' || char === "'") {
      let at = index + 1;
      while (at < css.length && css[at] !== char && css[at] !== "\n" && css[at] !== "\r" && css[at] !== "\f") at += css[at] === "\\" ? 2 : 1;
      if (at >= css.length || css[at] !== char) {
        report(index, "unterminated", char);
        readable = false;
      }
      for (let inside = index + 1; inside < Math.min(at, css.length); inside++) masked[inside] = "_";
      index = at;
      continue;
    }
    if (char === "{" || char === "(" || char === "[") open.push(index);
    else if (char in closers) {
      const opener = open.at(-1);
      if (opener !== undefined && css[opener] === closers[char]) pairs.set(open.pop()!, index);
      else {
        report(index, "unbalanced", char);
        readable = false;
      }
    }
  }
  for (const index of open) {
    report(index, "unbalanced", css[index]);
    readable = false;
  }
  if (!readable) return done();

  const text = masked.join("");
  const shown = (start: number, end: number) => plain.slice(start, end).join("").replace(/\s+/g, " ").trim();
  const skipSpace = (index: number, end: number) => {
    while (index < end && isSpace(text[index])) index++;
    return index;
  };
  /** The next `{` or `;` outside parentheses and brackets, or `end`. */
  const stopOf = (index: number, end: number) => {
    while (index < end) {
      const char = text[index];
      if (char === "(" || char === "[") index = pairs.get(index)! + 1;
      else if (char === "{" || char === ";") return index;
      else index++;
    }
    return end;
  };
  /** Parts of text[start, end) split at commas outside parentheses and brackets: [start, end) of each. */
  const commaParts = (start: number, end: number) => {
    const parts: [number, number][] = [];
    let from = start;
    for (let index = start; index < end; index++) {
      const char = text[index];
      if (char === "(" || char === "[") index = pairs.get(index)!;
      else if (char === ",") {
        parts.push([from, index]);
        from = index + 1;
      }
    }
    parts.push([from, end]);
    return parts;
  };

  const declaration = (start: number, end: number) => {
    let colon = start;
    while (colon < end && text[colon] !== ":") colon = text[colon] === "(" || text[colon] === "[" ? pairs.get(colon)! + 1 : colon + 1;
    const property = text.slice(start, colon).trim();
    if (colon >= end || !PROPERTY.test(property)) {
      report(start, "syntax", shown(start, end));
      return;
    }
    const name = property.toLowerCase().replace(/^-(?:webkit|moz|ms|o)-/, "");
    const value = text.slice(colon + 1, end).replace(IMPORTANT, "").trim().toLowerCase();
    // Another "!" (a second !important, an old browser hack): the build's CSS minifier cannot read it.
    if (value.includes("!")) report(start, "syntax", shown(start, end));
    if (name === "position" && !POSITIONS.has(value)) report(start, "position", shown(start, end));
    if (name === "z-index" && !Z_INDEX_KEYWORDS.has(value) && !(/^[+-]?\d+$/.test(value) && Number(value) <= BUTTONS_CSS_Z_INDEX_MAX)) report(start, "z-index", shown(start, end));
    if (name === "content" && !CONTENT_VALUES.has(value)) report(start, "content", shown(start, end));
    if (TEXT_PROPERTIES.has(name) && /"_+"|'_+'/.test(value)) report(start, "content", shown(start, end));
  };

  const declarations = (start: number, end: number) => {
    let index = start;
    while ((index = skipSpace(index, end)) < end) {
      const stop = stopOf(index, end);
      if (stop < end && text[stop] === "{") {
        // A nested rule (CSS nesting) or an at-rule inside a rule.
        report(index, text[index] === "@" ? "at-rule" : "syntax", shown(index, stop));
        index = pairs.get(stop)! + 1;
        continue;
      }
      if (text[index] === "@") report(index, "at-rule", shown(index, stop));
      else if (text.slice(index, stop).trim()) declaration(index, stop);
      index = stop + 1;
    }
  };

  /**
   * Where a selector's subject ends: before its first pseudo-element, else after its last character. The subject is
   * the last compound: after the last white space or `>` outside parentheses and brackets (`+` and `~` are refused).
   */
  const subjectEnd = (from: number, to: number) => {
    let end = to;
    while (end > from && isSpace(text[end - 1])) end--;
    let compound = from;
    for (let index = from; index < end; index++) {
      const char = text[index];
      if (char === "(" || char === "[") index = pairs.get(index)!;
      else if (isSpace(char) || char === ">") compound = index + 1;
    }
    for (let index = compound; index < end; index++) {
      const char = text[index];
      if (char === "(" || char === "[") index = pairs.get(index)!;
      else if (char === ":" && (text[index + 1] === ":" || LEGACY_PSEUDO_ELEMENT.test(text.slice(index)))) return index;
    }
    return end;
  };

  const selectors = (start: number, end: number) => {
    for (const [from, to] of commaParts(start, end)) {
      const at = skipSpace(from, to);
      const verdict = selectorVerdict(text.slice(from, to));
      if (verdict !== "ok") report(at, verdict, shown(from, to));
      else subjects.push(subjectEnd(from, to));
    }
  };

  const keyframeSelectors = (start: number, end: number) => {
    for (const [from, to] of commaParts(start, end)) {
      if (!KEYFRAME_SELECTOR.test(text.slice(from, to).trim())) report(skipSpace(from, to), "syntax", shown(from, to));
    }
  };

  const block = (start: number, end: number, keyframes: boolean) => {
    let index = start;
    while ((index = skipSpace(index, end)) < end) {
      if (text[index] === ";") {
        index++;
        continue;
      }
      const stop = stopOf(index, end);
      const close = stop < end && text[stop] === "{" ? pairs.get(stop)! : undefined;

      if (text[index] === "@") {
        const name = (IDENT.exec(text.slice(index + 1))?.[0] ?? "").toLowerCase();
        const prelude = text.slice(index + 1 + name.length, stop).trim();
        if (close !== undefined && !keyframes && GROUP_AT_RULES.has(name)) {
          if (!conditionOk(name as GroupAtRule, prelude)) report(index, "syntax", shown(index, stop));
          block(stop + 1, close, false);
        }
        else if (close !== undefined && !keyframes && name === "keyframes" && KEYFRAMES_NAME.test(prelude)) block(stop + 1, close, true);
        else if (!FORBIDDEN_AT_RULES.has(name)) report(index, "at-rule", shown(index, stop));
        index = close === undefined ? stop + 1 : close + 1;
        continue;
      }

      if (close === undefined) {
        // A declaration outside a rule.
        report(index, "syntax", shown(index, stop));
        index = stop + 1;
        continue;
      }
      if (keyframes) keyframeSelectors(index, stop);
      else selectors(index, stop);
      declarations(stop + 1, close);
      index = close + 1;
    }
  };

  block(0, text.length, false);
  return done();
}

type GroupAtRule = "media" | "supports" | "container";
type ConditionToken = { kind: "ident"; name: string } | { kind: "group"; inner: string } | { kind: "function"; name: string; inner: string } | { kind: "comma" };

// The functions a condition may use besides (…): @supports selector(), font-tech(), font-format(); @container style(), scroll-state().
const CONDITION_FUNCTIONS: Record<GroupAtRule, string[]> = { media: [], supports: ["selector", "font-tech", "font-format"], container: ["style", "scroll-state"] };
const JOINERS = new Set(["and", "or", "not", "only", "none"]);
const FEATURE = /^-{0,2}[A-Za-z][A-Za-z0-9_-]*\s*(?::\s*[^:\s][^:]*)?$/;
// A range: "width >= 40rem", "40rem <= width < 60rem" ("<" itself is a forbidden token).
const RANGE = /^[^<=>:\s][^<=>:]*(?:<=|>=|<|>|=)\s*[^<=>:\s][^<=>:]*(?:(?:<=|>=|<|>)\s*[^<=>:\s][^<=>:]*)?$/;

/** The words, (…) groups, functions and commas of an at-rule's condition; undefined for anything else (a number, a colon…). */
function conditionTokens(source: string): ConditionToken[] | undefined {
  const tokens: ConditionToken[] = [];
  const closeOf = (open: number) => {
    let depth = 0;
    for (let at = open; at < source.length; at++) {
      if (source[at] === "(") depth++;
      else if (source[at] === ")" && --depth === 0) return at;
    }
    return -1;
  };
  let index = 0;
  while (index < source.length) {
    const char = source[index];
    if (isSpace(char)) index++;
    else if (char === ",") {
      tokens.push({ kind: "comma" });
      index++;
    } else if (char === "(") {
      const close = closeOf(index);
      if (close < 0) return undefined;
      tokens.push({ kind: "group", inner: source.slice(index + 1, close) });
      index = close + 1;
    } else {
      const name = IDENT.exec(source.slice(index))?.[0];
      if (!name) return undefined;
      index += name.length;
      if (source[index] === "(") {
        const close = closeOf(index);
        if (close < 0) return undefined;
        tokens.push({ kind: "function", name: name.toLowerCase(), inner: source.slice(index + 1, close) });
        index = close + 1;
      } else tokens.push({ kind: "ident", name: name.toLowerCase() });
    }
  }
  return tokens;
}

/** What one (…) holds: a feature ("hover", "min-width: 40rem", "width >= 40rem", "display: grid") or a condition again. */
function featureOk(rule: GroupAtRule, inner: string): boolean {
  const text = inner.trim();
  if (!text) return false;
  if (/^(?:\(|not\s*\(|[A-Za-z-]+\()/i.test(text)) {
    const tokens = conditionTokens(text);
    return Boolean(tokens && sequenceOk(rule, tokens));
  }
  return FEATURE.test(text) || RANGE.test(text);
}

/** [not] condition [and condition]… or [or condition]… (one of them, not both). */
function sequenceOk(rule: GroupAtRule, tokens: ConditionToken[]): boolean {
  const condition = (token: ConditionToken | undefined) =>
    token?.kind === "group"
      ? featureOk(rule, token.inner)
      : token?.kind === "function" && CONDITION_FUNCTIONS[rule].includes(token.name) && token.inner.trim() !== "";
  let at = tokens[0]?.kind === "ident" && tokens[0].name === "not" ? 1 : 0;
  if (!condition(tokens[at++])) return false;
  let joiner = "";
  while (at < tokens.length) {
    const word = tokens[at];
    if (word.kind !== "ident" || (word.name !== "and" && word.name !== "or") || (joiner && joiner !== word.name)) return false;
    joiner = word.name;
    if (!condition(tokens[at + 1])) return false;
    at += 2;
  }
  return true;
}

/**
 * Whether the condition of an @media, @supports or @container reads (what the build's CSS minifier refuses: "(min-width
 * 40rem)", "screen and(…)", "and" and "or" together, "@supports display: grid", "@container foo bar"…).
 */
function conditionOk(rule: GroupAtRule, prelude: string): boolean {
  const tokens = conditionTokens(prelude);
  if (!tokens) return false;
  if (rule === "supports") return sequenceOk(rule, tokens);
  if (rule === "container") {
    // An optional container name first.
    const named = tokens[0]?.kind === "ident" && !JOINERS.has(tokens[0].name) ? 1 : 0;
    return tokens.length === named ? named === 1 : sequenceOk(rule, tokens.slice(named));
  }

  // @media: queries separated by commas; none at all is every medium.
  if (!tokens.length) return true;
  const queries: ConditionToken[][] = [[]];
  for (const token of tokens) {
    if (token.kind === "comma") queries.push([]);
    else queries.at(-1)!.push(token);
  }
  const word = (token: ConditionToken | undefined) => (token?.kind === "ident" ? token.name : undefined);
  return queries.every((query) => {
    const first = word(query[0]);
    const prefixed = first === "only" || first === "not";
    // A query of conditions only: "(hover)", "not (hover)", "(min-width: 40rem) and (hover: hover)".
    if (first === undefined || (JOINERS.has(first) && !(prefixed && word(query[1]) !== undefined))) return query.length > 0 && sequenceOk(rule, query);
    // [only | not] type [and [not] condition]…
    let at = prefixed ? 1 : 0;
    const type = word(query[at++]);
    if (type === undefined || JOINERS.has(type)) return false;
    while (at < query.length) {
      if (word(query[at]) !== "and") return false;
      const negated = word(query[at + 1]) === "not" ? 1 : 0;
      const group = query[at + 1 + negated];
      if (group?.kind !== "group" || !featureOk(rule, group.inner)) return false;
      at += 2 + negated;
    }
    return true;
  });
}

type Compound = { empty: boolean; button: boolean; element: boolean };
type SelectorVerdict = "ok" | "not-buttons" | "syntax";

// Simple selectors that are not a button's: refused as not-buttons; ones that do not read: syntax.
const NOT_BUTTONS = -2;
const UNREADABLE = -1;
const LEGACY_PSEUDO_ELEMENTS = new Set(["before", "after", "first-line", "first-letter"]);
const LEGACY_PSEUDO_ELEMENT = /^:(?:before|after|first-line|first-letter)(?![A-Za-z0-9_-])/i;

/** Whether one selector (strings may be blanked) styles buttons only (selectorVerdict). */
export const isButtonSelector = (selector: string) => selectorVerdict(selector) === "ok";

/**
 * One selector: "ok" when its subject is a button or lies inside one; "not-buttons" for anything else, also `+`, `~`,
 * namespaces, `&` and functional pseudo-classes other than :not(), :is(), :where(), :has() of button classes, :nth-*()
 * (An+B), :lang() and :dir(); "syntax" for what does not read (a compound after a pseudo-element, a dangling `>`…).
 */
export function selectorVerdict(selector: string): SelectorVerdict {
  const source = selector.trim();
  if (!source) return "not-buttons";

  const fresh = (): Compound => ({ empty: true, button: false, element: false });
  let compound = fresh();
  let insideButton = false;
  let spaced = false;
  let index = 0;

  while (index < source.length) {
    const char = source[index];
    if (isSpace(char)) {
      spaced = true;
      index++;
      continue;
    }
    if (char === ">") {
      // Nothing before it, or after a pseudo-element.
      if (compound.empty || compound.element) return "syntax";
      insideButton ||= compound.button;
      compound = fresh();
      spaced = false;
      index++;
      continue;
    }
    // Siblings (+, ~), namespaces and the column combinator (|), nesting (&).
    if (char === "+" || char === "~" || char === "|" || char === "&") return "not-buttons";

    if (spaced && !compound.empty) {
      if (compound.element) return "syntax";
      insideButton ||= compound.button;
      compound = fresh();
    }
    spaced = false;
    // After a pseudo-element only pseudo-classes (::before:hover).
    if (compound.element && char !== ":") return "syntax";
    const next = simpleSelector(source, index, compound);
    if (next === NOT_BUTTONS) return "not-buttons";
    if (next < 0) return "syntax";
    index = next;
  }

  if (compound.empty) return "syntax";
  return compound.button || insideButton ? "ok" : "not-buttons";
}

/** Reads one simple selector at `index` into the compound: the index after it, NOT_BUTTONS or UNREADABLE. */
function simpleSelector(source: string, index: number, compound: Compound): number {
  const char = source[index];
  const identAt = (at: number) => IDENT.exec(source.slice(at))?.[0] ?? "";
  compound.empty = false;

  if (char === "*") return index + 1;
  if (char === "." || char === "#") {
    const name = identAt(index + 1);
    if (!name) return UNREADABLE;
    if (char === "." && isButtonClass(name)) compound.button = true;
    return index + 1 + name.length;
  }
  if (char === "[") {
    const close = source.indexOf("]", index);
    return close > 0 && ATTRIBUTE.test(source.slice(index, close + 1)) ? close + 1 : UNREADABLE;
  }
  if (char === ":") {
    const element = source[index + 1] === ":";
    let at = index + (element ? 2 : 1);
    const name = identAt(at);
    if (!name) return UNREADABLE;
    at += name.length;
    if (source[at] !== "(") {
      if (element || LEGACY_PSEUDO_ELEMENTS.has(name.toLowerCase())) compound.element = true;
      return at;
    }
    // ::part(), ::slotted(), ::highlight()...
    if (element) return NOT_BUTTONS;

    let depth = 0;
    let close = at;
    for (; close < source.length; close++) {
      if (source[close] === "(") depth++;
      else if (source[close] === ")" && --depth === 0) break;
    }
    if (close >= source.length) return UNREADABLE;
    const args = source.slice(at + 1, close);
    const pseudo = name.toLowerCase();
    if (pseudo === "not" || pseudo === "is" || pseudo === "where" || pseudo === "has") {
      if (!args.split(",").every((part) => BUTTON_CLASSES.test(part))) return NOT_BUTTONS;
      if (pseudo === "is" || pseudo === "where") compound.button = true;
    } else if (NTH.has(pseudo)) {
      if (!AN_PLUS_B.test(args)) return /\bof\b/i.test(args) ? NOT_BUTTONS : UNREADABLE;
    } else if (pseudo === "lang") {
      if (!/^\s*[A-Za-z][A-Za-z0-9-]*(?:\s*,\s*[A-Za-z][A-Za-z0-9-]*)*\s*$/.test(args)) return UNREADABLE;
    } else if (pseudo === "dir") {
      if (!/^\s*(?:ltr|rtl)\s*$/i.test(args)) return UNREADABLE;
    } else return NOT_BUTTONS;
    return close + 1;
  }
  const name = identAt(index);
  return name && !name.startsWith("--") ? index + name.length : UNREADABLE;
}
