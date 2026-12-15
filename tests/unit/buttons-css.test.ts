import { describe, expect, test } from "vitest";
import {
  BUTTONS_CSS_CODES, BUTTONS_CSS_LAYER, BUTTONS_CSS_MAX, BUTTONS_CSS_OUTSIDE, buttonsCssSheet, checkButtonsCss, isButtonSelector, scopeButtonsCss,
} from "../../src/design-system/theme/buttons-css";

/** The problems as "line:column code". */
const problems = (css: string) => checkButtonsCss(css).problems.map(({ line, column, code }) => `${line}:${column} ${code}`);
const ok = (css: string) => expect(checkButtonsCss(css), css).toEqual({ ok: true, problems: [] });

describe("checkButtonsCss: what passes", () => {
  test("empty or white space only", () => {
    ok("");
    ok("  \n\t ");
    ok("/* nothing yet */");
  });

  test("rules for buttons, their states, kinds, pseudo-elements and what is inside them", () => {
    ok(`.button--primary:hover { letter-spacing: 0.08em; box-shadow: 0 0 0 2px #fff, 0 0.5rem 1rem rgb(0 0 0 / 20%); }
.section .button--ghost { text-decoration: underline wavy; }
.button--primary .icon, .button svg path { fill: currentColor; }
.button:focus-visible { outline-offset: 4px !important; }
.button--secondary::after { content: ""; position: absolute; inset: 0; border-radius: inherit; z-index: -1; }
.button--secondary::before { content: none }
a.button.button--lg[aria-current="page"]:not(.button--ghost) > span { font-weight: 800; }
html[data-theme="dark"] .button--primary { color: #fff; }
:is(.button--primary, .button--secondary):active { transform: translateY(1px); }
.button:where(.button--ghost):nth-child(2n + 1):lang(pl) { --button-ghost-text: #123456; }
.button:has(.button--x) { z-index: 10; }
.button { position: relative; z-index: -3; }`);
  });

  test("@media, @supports, @container around rules; @keyframes button-…", () => {
    ok(`@media (min-width: 48rem) and (prefers-reduced-motion: no-preference) {
  .button--primary { animation: button-shine 2s ease-in-out infinite; }
  @supports (animation-timeline: view()) { .button { animation-timeline: view(); } }
}
@container (min-width: 30rem) { .button { padding-inline: 2rem; } }
@keyframes button-shine { from { opacity: 1 } 50%, 75.5% { opacity: 0.8 } to { opacity: 1 } }
@media print { @keyframes button-x { 0% { opacity: 0 } 100% { opacity: 1 } } }`);
  });

  test("the cascade layer it is put in, scoped out of the header, nothing for none", () => {
    expect(BUTTONS_CSS_LAYER).toBe("custom.buttons");
    expect(buttonsCssSheet(".button { color: red }")).toBe("@layer custom.buttons {\n.button:not(.site-header *) { color: red }\n}\n");
    expect(buttonsCssSheet(" \n")).toBe("");
  });
});

describe("scopeButtonsCss: the site's header keeps the theme's buttons", () => {
  test("the subject of every selector, before a pseudo-element", () => {
    expect(BUTTONS_CSS_OUTSIDE).toBe(":not(.site-header *)");
    expect(scopeButtonsCss(".button--primary::after { content: \"\" }")).toBe(".button--primary:not(.site-header *)::after { content: \"\" }");
    expect(scopeButtonsCss(".button:hover::before:hover { opacity: 0.5 }")).toBe(".button:hover:not(.site-header *)::before:hover { opacity: 0.5 }");
    expect(scopeButtonsCss(".button:after { content: none }")).toBe(".button:not(.site-header *):after { content: none }");
    expect(scopeButtonsCss(".button--primary:hover, .button:focus-visible { outline-offset: 4px }")).toBe(
      ".button--primary:hover:not(.site-header *), .button:focus-visible:not(.site-header *) { outline-offset: 4px }",
    );
    // What lies inside a button: the subject is the inner element.
    expect(scopeButtonsCss(".section .button--ghost .icon, .button > span ,a.button[href^=\"tel:\"] { color: red }")).toBe(
      ".section .button--ghost .icon:not(.site-header *), .button > span:not(.site-header *) ,a.button[href^=\"tel:\"]:not(.site-header *) { color: red }",
    );
    expect(scopeButtonsCss(":is(.button--primary, .button--secondary):active,\n.button:not(.button--ghost)::marker { color: red }")).toBe(
      ":is(.button--primary, .button--secondary):active:not(.site-header *),\n.button:not(.button--ghost):not(.site-header *)::marker { color: red }",
    );
  });

  test("inside @media, @supports and @container; keyframes, comments and strings untouched", () => {
    const css = `/* .button::after { } */
@media (min-width: 48rem) {
  @supports (display: grid) { .button--primary:hover { animation: button-shine 2s } }
  .button { font-family: "a::b", sans-serif }
}
@container card (min-width: 20rem) { .button--ghost::before { content: '' } }
@keyframes button-shine { from { opacity: 1 } 50%, to { opacity: 0.8 } }`;
    expect(scopeButtonsCss(css)).toBe(`/* .button::after { } */
@media (min-width: 48rem) {
  @supports (display: grid) { .button--primary:hover:not(.site-header *) { animation: button-shine 2s } }
  .button:not(.site-header *) { font-family: "a::b", sans-serif }
}
@container card (min-width: 20rem) { .button--ghost:not(.site-header *)::before { content: '' } }
@keyframes button-shine { from { opacity: 1 } 50%, to { opacity: 0.8 } }`);
  });

  test("CSS that fails the check is never scoped (it is never used); the scoped CSS reads", () => {
    expect(scopeButtonsCss("body { color: red }")).toBe("body { color: red }");
    expect(checkButtonsCss(scopeButtonsCss(".button { color: red }")).ok).toBe(false);
  });
});

describe("checkButtonsCss: refused with line and column", () => {
  test("forbidden tokens anywhere, also in comments and strings, any case", () => {
    expect(problems(".button { background: URL(x.png); }")).toEqual(["1:23 forbidden-token"]);
    expect(problems('@import "a.css";\n.button { color: red }')).toEqual(["1:1 forbidden-token"]);
    expect(problems("@font-face { font-family: x }")).toEqual(["1:1 forbidden-token"]);
    expect(problems('@charset "utf-8";')).toEqual(["1:1 forbidden-token"]);
    expect(problems("@namespace svg x;")).toEqual(["1:1 forbidden-token"]);
    expect(problems(".button { width: expression(alert(1)) }")).toEqual(["1:18 forbidden-token"]);
    expect(problems(".button { color: red } /* javascript:alert(1) */")).toEqual(["1:27 forbidden-token"]);
    expect(problems(".button { behavior: x; }")).toEqual(["1:11 forbidden-token"]);
    expect(problems(".button { -moz-binding: none }")).toEqual(["1:11 forbidden-token"]);
    expect(problems(".button { color: red } /* </style><script> */")).toEqual(["1:27 forbidden-token", "1:35 forbidden-token"]);
    expect(problems("@media (width < 40rem) { .button { color: red } }")).toEqual(["1:15 forbidden-token"]);
    // A backslash escape could spell any of them (u\72 l( is url().
    expect(problems(".button { background: u\\72 l(x) }")).toEqual(["1:24 forbidden-token"]);
    expect(problems(".button { background: image-set('a.png' 1x); mask: -webkit-image-set('b' 1x) }")).toEqual(["1:23 forbidden-token", "1:60 forbidden-token"]);
    expect(problems(".button { background: -moz-element(#x); }")).toEqual(["1:28 forbidden-token"]);
    expect(checkButtonsCss(".button { color: red }\n.button { background: url(x) }").problems).toEqual([{ line: 2, column: 23, code: "forbidden-token", detail: "url(" }]);
  });

  test("unbalanced braces, parentheses and brackets", () => {
    expect(problems(".button { color: red;")).toEqual(["1:9 unbalanced"]);
    expect(problems(".button { color: red; } }")).toEqual(["1:25 unbalanced"]);
    expect(problems(".button { width: calc(1px + 2px; }")).toEqual(["1:9 unbalanced", "1:22 unbalanced", "1:34 unbalanced"]);
    expect(problems(".button[aria-current { color: red }\n")).toEqual(["1:8 unbalanced"]);
  });

  test("unterminated comments and strings", () => {
    expect(problems(".button { color: red } /* note")).toEqual(["1:24 unterminated"]);
    // The string ends at the line break; the next quote opens another one, which takes the closing brace with it.
    expect(problems('.button::after { content: "\n" }')).toEqual(["1:16 unbalanced", "1:27 unterminated", "2:1 unterminated"]);
    expect(problems(".button { font-family: 'Inter }")).toEqual(["1:9 unbalanced", "1:24 unterminated"]);
  });

  test("at-rules other than @media, @supports, @container and @keyframes button-…", () => {
    expect(problems("@layer x { .button { color: red } }")).toEqual(["1:1 at-rule"]);
    expect(problems("@layer x;")).toEqual(["1:1 at-rule"]);
    expect(problems("@keyframes fade { from { opacity: 0 } }")).toEqual(["1:1 at-rule"]);
    expect(problems("@-webkit-keyframes button-x { from { opacity: 0 } }")).toEqual(["1:1 at-rule"]);
    expect(problems("@scope (.button) { span { color: red } }")).toEqual(["1:1 at-rule"]);
    expect(problems("@page { margin: 0 }")).toEqual(["1:1 at-rule"]);
    expect(problems("@property --x { syntax: '*'; inherits: false }")).toEqual(["1:1 at-rule"]);
    expect(problems(".button {\n  @media (min-width: 1px) { color: red }\n}")).toEqual(["2:3 at-rule"]);
    expect(problems(".button { @apply x; }")).toEqual(["1:11 at-rule"]);
    expect(problems("@keyframes button-x { from { opacity: 0 } @media print { to { opacity: 1 } } }")).toEqual(["1:43 at-rule"]);
  });

  test("selectors that do not style buttons", () => {
    for (const selector of [
      "body", ".navbar", "*", ".consent .button-x", ".cookie-consent", "button", ".buttons", ".button-row", ".button--",
      ".button ~ .cookie-consent", ".button + *", ".button+.x", "body:has(.button) .consent-x", ":not(.button)",
      ".button:not(:hover)", ".button:is(.x)", "#site-footer .button--primary ~ a", ".button | a", "svg|a.button", "& .button",
      ".button::part(x)", ".button:host(.x)", ".button:nth-child(2n of .x)", ".section:has(.button)", ".button >", "> .button", "",
    ]) {
      expect(isButtonSelector(selector), selector).toBe(false);
    }
    expect(problems("body, .button { color: red }")).toEqual(["1:1 not-buttons"]);
    expect(problems(".button,\n  .site-footer__cookie-settings { display: none }")).toEqual(["2:3 not-buttons"]);
    expect(problems("{ color: red }")).toEqual(["1:1 not-buttons"]);
    expect(checkButtonsCss(".button ~ .cookie-consent { opacity: 0 }").problems).toEqual([{ line: 1, column: 1, code: "not-buttons", detail: ".button ~ .cookie-consent" }]);
  });

  test("selectors that do", () => {
    for (const selector of [
      ".button--primary:hover", ".section .button--ghost", ".button--primary .icon", ".button:focus-visible", ".button--secondary::after",
      ".button svg", ".button > span", "main  .s-hero  .button--primary", ":where(.button--ghost)", ".button.button--sm",
      '.button[href^="tel:"]', ".button:nth-of-type(odd)", ".button:dir(rtl)", ".button *",
    ]) {
      expect(isButtonSelector(selector), selector).toBe(true);
    }
  });

  test("no overlays: no fixed or sticky position, z-index at most 10", () => {
    expect(problems(".button { position: fixed; }")).toEqual(["1:11 position"]);
    expect(problems(".button { position: STICKY !important }")).toEqual(["1:11 position"]);
    expect(problems(".button { position: -webkit-sticky }")).toEqual(["1:11 position"]);
    expect(problems(".button { position: var(--p) }")).toEqual(["1:11 position"]);
    expect(problems(".button { position: inherit }")).toEqual(["1:11 position"]);
    expect(problems("@keyframes button-x { to { position: fixed } }")).toEqual(["1:28 position"]);
    expect(problems(".button { z-index: 11 }")).toEqual(["1:11 z-index"]);
    expect(problems(".button {\n  z-index: 9999;\n}")).toEqual(["2:3 z-index"]);
    expect(problems(".button { z-index: var(--z-index-modal) }")).toEqual(["1:11 z-index"]);
    expect(problems(".button { z-index: calc(5 + 50) }")).toEqual(["1:11 z-index"]);
    expect(problems(".button { z-index: inherit }")).toEqual(["1:11 z-index"]);
    ok(".button { position: absolute; z-index: 10 } .button--ghost { position: static; z-index: auto }");
  });

  test("no text drawn by CSS: content is an empty string or none", () => {
    expect(problems('.button::after { content: "Akceptuj" }')).toEqual(["1:18 content"]);
    expect(problems(".button::before { content: counter(x) }")).toEqual(["1:19 content"]);
    expect(problems(".button::before { content: open-quote }")).toEqual(["1:19 content"]);
    expect(problems('.button::before { content: "" "x" }')).toEqual(["1:19 content"]);
    expect(problems('.button { display: list-item; list-style: inside "Akceptuj " }')).toEqual(["1:31 content"]);
    expect(problems('.button { text-overflow: "Akceptuj" }')).toEqual(["1:11 content"]);
    expect(problems(".button::after { content: attr(title) }")).toEqual(["1:18 content", "1:27 forbidden-token"]);
    ok(".button::after { content: '' } .button::before { content: none !important; font-family: \"Inter\", sans-serif }");
  });

  test("syntax: declarations outside a rule or without a colon, nested rules, keyframes other than from, to or %", () => {
    expect(problems("color: red;\n.button { color: red }")).toEqual(["1:1 syntax"]);
    expect(problems(".button { color red }")).toEqual(["1:11 syntax"]);
    expect(problems(".button { &:hover { color: red } }")).toEqual(["1:11 syntax"]);
    expect(problems(".button { .icon { color: red } }")).toEqual(["1:11 syntax"]);
    expect(problems(".button { --x: { a: b } }")).toEqual(["1:11 syntax"]);
    expect(problems("@keyframes button-x { .button { opacity: 0 } }")).toEqual(["1:23 syntax"]);
    expect(problems("@keyframes button-x { half { opacity: 0 } }")).toEqual(["1:23 syntax"]);
    // Selectors that do not read: a compound after a pseudo-element, a dangling combinator, a class without a name.
    for (const selector of [".button::before .icon", ".button::after.x", ".button:before > span", ".button >", "> .button", "1button", ".", ".button:nth-child(2n+)", ".button:lang()", ".button:lang(1)", ".button:dir(up)"]) {
      expect(problems(`${selector} { color: red }`), selector).toEqual(["1:1 syntax"]);
    }
    ok(".button::before:hover { opacity: 0.5 } .button:hover::after { opacity: 1 }");
  });

  test("syntax: conditions of @media, @supports and @container the build's CSS minifier cannot read, a second !", () => {
    for (const prelude of [
      "@media", "@media screen, print", "@media not all and (hover: none)", "@media (hover)", "@media (width >= 40rem)", "@media only screen and (min-width: 40rem)",
      "@media screen and not (hover)", "@media (min-width: 40rem) or (hover: hover)", "@media ((min-width: 1px))", "@media (not (hover))",
      "@supports (display: grid) and (not (display: inline-grid))", "@supports selector(:has(a))", "@supports not selector(:has(a))", "@supports (transform: rotate(5deg))",
      "@container card (min-width: 400px)", "@container card", "@container (inline-size > 30em)", "@container style(--x: 1)", "@container not (min-width: 1px)",
    ]) {
      ok(`${prelude} { .button { color: red } }`);
    }
    for (const prelude of [
      "@media (min-width 40rem)", "@media screen and(min-width: 1px)", "@media (min-width: 40rem) and", "@media (a: b) and (c: d) or (e: f)",
      "@media (min-width: 40rem) (hover: hover)", "@media ()", "@media (width: )", "@media screen,", "@supports display: grid", "@supports", "@container foo bar",
      "@container (min-width 1px)", "@container none (min-width: 1px)", "@container and (min-width: 1px)", "@container", "@media (a:b:c)",
      "@media (a = b = c)", "@media (width >= )", "@media (>= 40rem)", "@media only (hover)", "@container style()",
    ]) {
      expect(problems(`${prelude} { .button { color: red } }`), prelude).toEqual(["1:1 syntax"]);
    }
    expect(problems(".button { color: red !important !important }")).toEqual(["1:11 syntax"]);
    expect(problems(".button { color: red !ie }")).toEqual(["1:11 syntax"]);
    ok(".button { color: red ! important } .button--ghost { color: blue!IMPORTANT }");
  });

  test("too long: nothing else is checked", () => {
    const rule = ".button { color: red }\n";
    const long = rule.repeat(Math.ceil((BUTTONS_CSS_MAX + 1) / rule.length));
    expect(long.length).toBeGreaterThan(BUTTONS_CSS_MAX);
    const lines = Math.floor(BUTTONS_CSS_MAX / rule.length);
    expect(checkButtonsCss(long)).toEqual({ ok: false, problems: [{ line: lines + 1, column: BUTTONS_CSS_MAX - lines * rule.length + 1, code: "too-long", detail: String(long.length) }] });
    ok(long.slice(0, BUTTONS_CSS_MAX - (BUTTONS_CSS_MAX % rule.length)));
    expect(problems(`${"body{}".repeat(1000)}`)).toEqual(["1:4097 too-long"]);
  });

  test("every problem, in the order of the text, each with a known code", () => {
    const result = checkButtonsCss(".button { position: fixed; z-index: 99 }\nbody { color: red }\n@layer x;\n.button::after { content: 'x' }");
    expect(result.ok).toBe(false);
    expect(result.problems.map(({ line, column, code }) => `${line}:${column} ${code}`)).toEqual(["1:11 position", "1:28 z-index", "2:1 not-buttons", "3:1 at-rule", "4:18 content"]);
    for (const problem of result.problems) expect(BUTTONS_CSS_CODES).toContain(problem.code);
  });
});
