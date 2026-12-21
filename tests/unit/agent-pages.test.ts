import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import { builtPage, htmlToMarkdown, llmsTxt, markdownPath, ownerFacts, pageMarkdown, pagePathOf, writeAgentPages, jsonLdNodes } from "../../src/site/agent-pages";

// v3.31: the site for AI assistants (src/site/agent-pages.ts): Markdown of every indexable page and /llms.txt.
const ORIGIN = "https://kwiaty.example";

const graph = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", "@id": `${ORIGIN}/#website`, name: "Kwiaciarnia Róża", url: `${ORIGIN}/` },
    {
      "@type": ["Florist"], "@id": `${ORIGIN}/#organization`, name: "Kwiaciarnia Róża", telephone: "+48 600 100 200", email: "kontakt@kwiaty.example",
      address: { "@type": "PostalAddress", streetAddress: "ul. Kwiatowa 1", postalCode: "50-001", addressLocality: "Wrocław", addressCountry: "PL" },
      areaServed: ["Wrocław", { "@type": "City", name: "Oława" }],
      openingHoursSpecification: [
        { "@type": "OpeningHoursSpecification", dayOfWeek: ["https://schema.org/Monday", "https://schema.org/Tuesday"], opens: "09:00:00", closes: "17:00:00" },
        { "@type": "OpeningHoursSpecification", dayOfWeek: "Saturday", opens: "10:00", closes: "14:00" },
      ],
      priceRange: "$$", knowsAbout: ["bukiety ślubne", "wieńce"], hasMap: "https://maps.google.com/?cid=1",
      sameAs: ["https://www.instagram.com/roza", "https://maps.google.com/?cid=1"],
    },
    { "@type": "WebPage", name: "Kwiaciarnia Róża" },
  ],
};

const page = (options: { path: string; title: string; description?: string; robots?: string; canonical?: string | null; main: string; jsonld?: unknown }) => `<!doctype html>
<html lang="pl"><head><meta charset="utf-8" />
<title>${options.title}</title>
${options.description ? `<meta name="description" content="${options.description}" />` : ""}
<meta name="robots" content="${options.robots ?? "index, follow"}" />
${options.canonical === null ? "" : `<link rel="canonical" href="${options.canonical ?? ORIGIN + options.path}" />`}
${options.jsonld ? `<script type="application/ld+json">${JSON.stringify(options.jsonld)}</script>` : ""}
</head><body><a class="skip-link" href="#main-content">Przejdź do treści</a><nav><a href="/">Start</a></nav>
<main id="main-content">${options.main}</main><footer>Stopka</footer><span hidden data-signature data-text="x"></span></body></html>`;

test("the page's <main> as Markdown: headings, lists, links made absolute; navigation, controls and hidden text left out", () => {
  const html = page({ path: "/", title: "Start", main: `
    <h1>Kwiaty na <em>każdą</em> okazję</h1>
    <p>Bukiety od <strong>79 zł</strong>. <a href="/oferta">Oferta</a> · <a href="#kontakt">Niżej</a></p>
    <ul><li>Dostawa w 2 godziny</li><li>Karty &amp; wstążki</li></ul>
    <div aria-hidden="true">dekoracja</div><button type="button">Zamów</button><span class="visually-hidden">(nowa karta)</span>
    <form><label>Imię <input name="name" /></label></form>
    <details><summary>Czy dowozicie?</summary><p>Tak, w całym Wrocławiu.</p></details>` });
  expect(htmlToMarkdown(html, ORIGIN)).toBe([
    "# Kwiaty na *każdą* okazję",
    `Bukiety od **79 zł**. [Oferta](${ORIGIN}/oferta) · Niżej`,
    "- Dostawa w 2 godziny\n- Karty & wstążki",
    "### Czy dowozicie?",
    "Tak, w całym Wrocławiu.",
  ].join("\n\n"));
});

test("a built page has its Markdown only when it is indexable here: noindex, no canonical or a canonical elsewhere have none", () => {
  expect(builtPage(page({ path: "/o-nas", title: "O nas | Kwiaciarnia Róża", description: "Kim jesteśmy", main: "<h1>O nas</h1>" }), ORIGIN, "/o-nas")).toMatchObject({ path: "/o-nas", url: `${ORIGIN}/o-nas`, title: "O nas | Kwiaciarnia Róża", description: "Kim jesteśmy", lang: "pl" });
  expect(builtPage(page({ path: "/kontakt/wyslane", title: "Wysłane", robots: "noindex, follow", main: "" }), ORIGIN, "/kontakt/wyslane")).toBeUndefined();
  expect(builtPage(page({ path: "/x", title: "X", canonical: null, main: "" }), ORIGIN, "/x")).toBeUndefined();
  expect(builtPage(page({ path: "/kopia", title: "Kopia", canonical: `${ORIGIN}/oryginal`, main: "" }), ORIGIN, "/kopia")).toBeUndefined();
  expect(builtPage(page({ path: "/obca", title: "Obca", canonical: "https://inny.example/obca", main: "" }), ORIGIN, "/obca")).toBeUndefined();
  expect(markdownPath("/")).toBe("/index.md");
  expect(markdownPath("/blog/wiosna")).toBe("/blog/wiosna.md");
  expect(pagePathOf("index.html")).toBe("/");
  expect(pagePathOf(path.join("o-nas", "index.html"))).toBe("/o-nas");
  expect(pagePathOf("o-nas.html")).toBe("/o-nas");
});

test("a page's Markdown starts with its title, description, address and language", () => {
  const built = builtPage(page({ path: "/o-nas", title: "O nas | Kwiaciarnia Róża", description: "Kim &quot;jesteśmy&quot;", main: "<h1>O nas</h1><p>Od 1998 roku.</p>" }), ORIGIN, "/o-nas")!;
  expect(pageMarkdown(built, ORIGIN)).toBe(`---\ntitle: "O nas | Kwiaciarnia Róża"\ndescription: "Kim \\"jesteśmy\\""\nurl: "${ORIGIN}/o-nas"\nlanguage: "pl"\n---\n\n# O nas\n\nOd 1998 roku.\n`);
});

test("the owner's facts come from the JSON-LD: address, area, phone, e-mail, hours, prices, topics, map, profiles", () => {
  const nodes = jsonLdNodes(page({ path: "/", title: "Start", main: "", jsonld: graph }));
  expect(ownerFacts(nodes)).toEqual([
    "- Type (schema.org): Florist",
    "- Address: ul. Kwiatowa 1, 50-001 Wrocław, PL",
    "- Area served: Wrocław, Oława",
    "- Phone: +48 600 100 200",
    "- E-mail: kontakt@kwiaty.example",
    "- Opening hours: Monday, Tuesday 09:00-17:00; Saturday 10:00-14:00",
    "- Price range: $$",
    "- Topics: bukiety ślubne, wieńce",
    "- Map: https://maps.google.com/?cid=1",
    "- Profiles: https://www.instagram.com/roza",
  ]);
  expect(ownerFacts(jsonLdNodes("<script type=\"application/ld+json\">{broken</script>"))).toEqual([]);
  expect(ownerFacts([{ "@type": "WebSite", name: "Tylko serwis" }])).toEqual([]);
});

test("after the build: a .md beside every indexable page and llms.txt (home first, the blog apart); nothing for the others", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "agent-pages-"));
  const put = async (file: string, html: string) => {
    await mkdir(path.dirname(path.join(dir, file)), { recursive: true });
    await writeFile(path.join(dir, file), html);
  };
  await put("index.html", page({ path: "/", title: "Kwiaciarnia Róża", description: "Kwiaty we Wrocławiu od 1998 roku.", jsonld: graph, main: "<h1>Kwiaty</h1>" }));
  await put("oferta/index.html", page({ path: "/oferta", title: "Oferta | Kwiaciarnia Róża", description: "Bukiety i wieńce.", main: "<h1>Oferta</h1>" }));
  await put("blog/index.html", page({ path: "/blog", title: "Blog | Kwiaciarnia Róża", main: "<h1>Blog</h1>" }));
  await put("blog/wiosna/index.html", page({ path: "/blog/wiosna", title: "Wiosenne bukiety | Kwiaciarnia Róża", description: "Co kwitnie w marcu.", main: "<h1>Wiosna</h1>" }));
  await put("404.html", page({ path: "/404", title: "Nie ma", robots: "noindex, follow", canonical: null, main: "<h1>404</h1>" }));
  await put("privacy/index.html", page({ path: "/privacy", title: "Prywatność", robots: "noindex, follow", main: "<h1>Prywatność</h1>" }));
  await put("kopia/index.html", page({ path: "/kopia", title: "Kopia", canonical: `${ORIGIN}/oferta`, main: "<h1>Kopia</h1>" }));

  const written = await writeAgentPages(dir, ORIGIN, { name: "Kwiaciarnia Róża", blogPath: "/blog" });
  expect(written).toEqual(["/index.md", "/blog.md", "/blog/wiosna.md", "/oferta.md", "/llms.txt"]);
  expect(await readFile(path.join(dir, "oferta.md"), "utf8")).toContain("# Oferta");
  expect(await readFile(path.join(dir, "blog", "wiosna.md"), "utf8")).toContain(`url: "${ORIGIN}/blog/wiosna"`);
  const llms = await readFile(path.join(dir, "llms.txt"), "utf8");
  expect(llms).toBe([
    "# Kwiaciarnia Róża",
    "",
    "> Kwiaty we Wrocławiu od 1998 roku.",
    "",
    ...ownerFacts(jsonLdNodes(await readFile(path.join(dir, "index.html"), "utf8"))),
    "",
    "Every page below is also available as Markdown (the links), the same text as the page itself.",
    "",
    "## Pages",
    "",
    `- [Kwiaciarnia Róża](${ORIGIN}/index.md): Kwiaty we Wrocławiu od 1998 roku.`,
    `- [Blog](${ORIGIN}/blog.md)`,
    `- [Oferta](${ORIGIN}/oferta.md): Bukiety i wieńce.`,
    "",
    "## Blog",
    "",
    `- [Wiosenne bukiety](${ORIGIN}/blog/wiosna.md): Co kwitnie w marcu.`,
    "",
  ].join("\n"));
  // A site without one indexable page (all noindex): no llms.txt.
  const empty = await mkdtemp(path.join(os.tmpdir(), "agent-pages-"));
  await writeFile(path.join(empty, "index.html"), page({ path: "/", title: "Ukryta", robots: "noindex, follow", main: "" }));
  expect(await writeAgentPages(empty, ORIGIN, { name: "Ukryta" })).toEqual([]);
  expect(llmsTxt([], ORIGIN, { name: "Pusta" })).toContain("# Pusta");
});
