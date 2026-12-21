import { describe, expect, test } from "vitest";
import {
  assetIdsByFile, editorPanelUrls, imageMessage, imagePath, parseAccessMessage, parseButtonStyles, parseEditorMessage, previewEditorOrigin,
  popupPlace, previewLabel, richTextOf, runsToMarks, sectionOrder, shownText, sitePageLink, suggestionAction, textFieldOf, textMessage, visibleText,
} from "../../src/site/editor-bridge";
import { customCssUpdate, panelShift, parseContactForm, parsePanelShift, scrollTarget, snapPanelShift, stepPanelShift } from "../../src/site/editor-bridge";
import { PLACE_TEXT_MAX, autoScrollStep, nearestSlot, parsePlaceTexts, placeSlots, slotLabel } from "../../src/site/editor-bridge";
import { buttonAction, iconAddMessage, iconIn, iconMessage } from "../../src/site/editor-bridge";

const page = ["hero", "features", "pricing", "faq", "cta"];

describe("sectionOrder", () => {
  test("listed ids first, the rest after them in their current order", () => {
    expect(sectionOrder(page, ["hero", "faq", "features"])).toEqual(["hero", "faq", "features", "pricing", "cta"]);
    expect(sectionOrder(page, ["hero", "cta", "faq", "pricing", "features"])).toEqual(["hero", "cta", "faq", "pricing", "features"]);
    expect(sectionOrder(page, [])).toEqual(page);
  });

  test("the first section stays first (the page's h1)", () => {
    expect(sectionOrder(page, ["cta", "hero", "faq"])).toEqual(["hero", "cta", "faq", "features", "pricing"]);
    expect(sectionOrder(page, ["faq"])).toEqual(["hero", "faq", "features", "pricing", "cta"]);
  });

  test("unknown and repeated ids are ignored", () => {
    expect(sectionOrder(page, ["gallery", "faq", "faq", "team", "features"])).toEqual(["hero", "faq", "features", "pricing", "cta"]);
    expect(sectionOrder([], ["hero"])).toEqual([]);
  });
});

describe("parseEditorMessage", () => {
  test("layout: string ids only, missing lists are empty", () => {
    expect(parseEditorMessage({ type: "factory:layout", order: ["faq", 3, "hero"], hidden: ["cta"] })).toEqual({ type: "factory:layout", order: ["faq", "hero"], hidden: ["cta"] });
    expect(parseEditorMessage({ type: "factory:layout", order: "faq" })).toEqual({ type: "factory:layout", order: [], hidden: [] });
  });

  test("focus: an id or null", () => {
    expect(parseEditorMessage({ type: "factory:focus", id: "faq" })).toEqual({ type: "factory:focus", id: "faq" });
    expect(parseEditorMessage({ type: "factory:focus", id: null })).toEqual({ type: "factory:focus", id: null });
    expect(parseEditorMessage({ type: "factory:focus" })).toBeUndefined();
    expect(parseEditorMessage({ type: "factory:focus", id: 3 })).toBeUndefined();
  });

  test("anything else is ignored", () => {
    const fromPreview = [{ type: "factory:select", id: "faq" }, { type: "factory:image", section: "hero", asset: "img-1", src: "/a.webp", alt: "" }, { type: "factory:text", section: "faq" }];
    for (const data of [null, "factory:layout", 42, {}, { type: "factory:ready" }, ...fromPreview]) {
      expect(parseEditorMessage(data)).toBeUndefined();
    }
  });
});

describe("previewEditorOrigin", () => {
  test("the origin of an http(s) URL, empty when not set", () => {
    expect(previewEditorOrigin(undefined)).toBe("");
    expect(previewEditorOrigin("")).toBe("");
    expect(previewEditorOrigin("https://factory.mytko.dev")).toBe("https://factory.mytko.dev");
    expect(previewEditorOrigin("https://factory.mytko.dev/orders/12/")).toBe("https://factory.mytko.dev");
    expect(previewEditorOrigin("http://localhost:4339")).toBe("http://localhost:4339");
  });

  test("anything else stops the build", () => {
    for (const value of ["factory.mytko.dev", "*", "javascript:alert(1)", "file:///tmp"]) {
      expect(() => previewEditorOrigin(value), value).toThrow(/PREVIEW_EDITOR_ORIGIN/);
    }
  });
});

describe("v3.17 photos and texts", () => {
  const base = "https://preview-1006.factory.mytko.dev/oferta";

  test("each file's asset id; a file two ids share has none", () => {
    const ids = assetIdsByFile({
      "img-1": { file: "img-1-ab12cd34.webp" },
      "img-3": { file: "img-3.jpg" },
      logo: { file: "logo.svg" },
      hero: { file: "shared.jpg" },
      about: { file: "shared.jpg" },
    });
    expect(Object.fromEntries(ids)).toEqual({ "img-1-ab12cd34.webp": "img-1", "img-3.jpg": "img-3", "logo.svg": "logo", "shared.jpg": "" });
    expect(assetIdsByFile({}).size).toBe(0);
  });

  test("the path of the file the browser shows", () => {
    expect(imagePath("https://preview-1006.factory.mytko.dev/_astro/img-3.DrhLoewG_Z1KcIap.webp", base)).toBe("/_astro/img-3.DrhLoewG_Z1KcIap.webp");
    expect(imagePath("/_astro/hero.DrhLoewG_UR8Sp.webp", base)).toBe("/_astro/hero.DrhLoewG_UR8Sp.webp");
    expect(imagePath("https://cdn.example.com/x/a%20b.webp?w=3#f", base)).toBe("/x/a%20b.webp");
    expect(imagePath("data:image/png;base64,AAAA", base)).toBe("");
    expect(imagePath("", base)).toBe("");
  });

  test("a photo: section, asset id (null when unknown), path, alt", () => {
    expect(imageMessage("hero", { asset: "img-3", src: `${base.replace("/oferta", "")}/_astro/img-3-ab12cd34.DrhLoewG_Z1KcIap.webp`, alt: "Sala" }, base)).toEqual({
      type: "factory:image", section: "hero", asset: "img-3", src: "/_astro/img-3-ab12cd34.DrhLoewG_Z1KcIap.webp", alt: "Sala",
    });
    expect(imageMessage("latest-posts", { asset: "", src: "/_astro/shared.A_B.webp", alt: "" }, base)).toEqual({
      type: "factory:image", section: "latest-posts", asset: null, src: "/_astro/shared.A_B.webp", alt: "",
    });
    expect(imageMessage("gallery", { src: "/_astro/x.A_B.webp", alt: "x" }, base).asset).toBeNull();
  });

  test("a text: the section only", () => {
    expect(textMessage("faq")).toEqual({ type: "factory:text", section: "faq" });
  });
});

describe("v3.11 button styles", () => {
  test("a style is kept value by value; anything else is dropped", () => {
    expect(parseButtonStyles({
      primary: { background: "#12AB56", text: "#ffffff", border: "transparent", hover: { background: "#000000", text: "red" }, paddingX: 1.5, radius: "pill", weight: 700, uppercase: true, hoverEffect: "glow" },
      ghost: { text: "transparent", paddingX: 9, radius: "3", weight: 800, shadow: "huge", letterSpacing: Number.NaN },
      danger: { text: "#ffffff" },
    })).toEqual({
      primary: { background: "#12ab56", text: "#ffffff", border: "transparent", hover: { background: "#000000" }, paddingX: 1.5, radius: "pill", weight: 700, uppercase: true, hoverEffect: "glow" },
      ghost: {},
    });
  });

  test("numbers snap to their step (only what can be saved is shown)", () => {
    expect(parseButtonStyles({ primary: { paddingX: 1.3, borderWidth: 1.5, letterSpacing: 0.055 } })).toEqual({ primary: { paddingX: 1.25, borderWidth: 2, letterSpacing: 0.06 } });
  });

  test("text that would be CSS never passes", () => {
    expect(parseButtonStyles({ primary: { background: "red;} body{display:none", text: "url(x)", radius: "0; color: red" } })).toEqual({ primary: {} });
    expect(parseButtonStyles("primary")).toBeUndefined();
    expect(parseButtonStyles([])).toBeUndefined();
  });

  test("messages: a style (or null), a kind to highlight (or null)", () => {
    expect(parseEditorMessage({ type: "factory:button-style", styles: { primary: { radius: "0" } } })).toEqual({ type: "factory:button-style", styles: { primary: { radius: "0" } } });
    expect(parseEditorMessage({ type: "factory:button-style", styles: null })).toEqual({ type: "factory:button-style", styles: null });
    expect(parseEditorMessage({ type: "factory:button-style", styles: "x" })).toBeUndefined();
    expect(parseEditorMessage({ type: "factory:focus-buttons", kind: "ghost" })).toEqual({ type: "factory:focus-buttons", kind: "ghost" });
    expect(parseEditorMessage({ type: "factory:focus-buttons", kind: null })).toEqual({ type: "factory:focus-buttons", kind: null });
    expect(parseEditorMessage({ type: "factory:focus-buttons", kind: "danger" })).toBeUndefined();
  });
});

describe("v3.19 the preview in its own tab", () => {
  test("the panel's messages: hello, reload and close, nothing else on them", () => {
    for (const type of ["factory:hello", "factory:reload", "factory:close", "factory:detach", "factory:attach"] as const) {
      expect(parseEditorMessage({ type, extra: "<b>" })).toEqual({ type });
    }
    expect(parseEditorMessage({ type: "factory:open" })).toBeUndefined();
  });

  test("access: a boolean answer only", () => {
    expect(parseAccessMessage({ type: "factory:access", edit: true })).toEqual({ type: "factory:access", edit: true });
    expect(parseAccessMessage({ type: "factory:access", edit: false })).toEqual({ type: "factory:access", edit: false });
    for (const data of [null, "factory:access", { type: "factory:access" }, { type: "factory:access", edit: "yes" }, { type: "factory:ready", edit: true }]) {
      expect(parseAccessMessage(data)).toBeUndefined();
    }
  });

  test("the preview's label: the first label of a host under a domain, nothing for localhost or an IP address", () => {
    expect(previewLabel("20261123-gogzfa-a.preview.factory.mytko.dev")).toBe("20261123-gogzfa-a");
    expect(previewLabel("Bulka.Preview.Factory.Mytko.Dev")).toBe("bulka");
    expect(previewLabel("x.preview.localhost")).toBe("x");
    for (const host of ["localhost", "example.com", "127.0.0.1", "-bad.preview.factory.mytko.dev", "a_b.preview.factory.mytko.dev", ""]) {
      expect(previewLabel(host)).toBe("");
    }
  });

  test("the editor's pages for a preview", () => {
    expect(editorPanelUrls("https://factory.mytko.dev", "20261123-gogzfa-a")).toEqual({
      panel: "https://factory.mytko.dev/edycja/20261123-gogzfa-a",
      access: "https://factory.mytko.dev/edycja/20261123-gogzfa-a/dostep",
    });
  });
});

describe("the panel in a tab moved by its handle", () => {
  test("its place: a share of the room beside it from its edge, kept inside the window", () => {
    expect(panelShift(0, 1000)).toBe(0);
    expect(panelShift(250, 1000)).toBe(0.25);
    expect(panelShift(1000, 1000)).toBe(1);
    // Dragged past an edge: at that edge.
    expect(panelShift(-80, 1000)).toBe(0);
    expect(panelShift(1300, 1000)).toBe(1);
    // No room beside it (a window as wide as the panel): at its edge.
    expect(panelShift(40, 0)).toBe(0);
    expect(panelShift(40, -20)).toBe(0);
  });

  test("let go near an edge or the middle, it docks there; anywhere else it stays", () => {
    expect(snapPanelShift(0.03, 1000, 40)).toBe(0);
    expect(snapPanelShift(0.97, 1000, 40)).toBe(1);
    expect(snapPanelShift(0.47, 1000, 40)).toBe(0.5);
    expect(snapPanelShift(0.535, 1000, 40)).toBe(0.5);
    expect(snapPanelShift(0.3, 1000, 40)).toBe(0.3);
    expect(snapPanelShift(0.45, 1000, 40)).toBe(0.45);
    // The distance is in pixels: in a narrow window the same share is closer.
    expect(snapPanelShift(0.45, 400, 40)).toBe(0.5);
  });

  test("the arrow keys: to the next tenth on that side, within the edges", () => {
    expect(stepPanelShift(0, 1)).toBe(0.1);
    expect(stepPanelShift(0.5, 1)).toBe(0.6);
    expect(stepPanelShift(0.5, -1)).toBe(0.4);
    // Let go anywhere: the next even place, so the middle and the edges are reached again.
    expect(stepPanelShift(0.43, 1)).toBe(0.5);
    expect(stepPanelShift(0.43, -1)).toBe(0.4);
    // A share counted in floating point (0.1 * 3) is still three steps.
    expect(stepPanelShift(0.1 * 3, 1)).toBe(0.4);
    expect(stepPanelShift(0.1 * 3, -1)).toBe(0.2);
    expect(stepPanelShift(1, 1)).toBe(1);
    expect(stepPanelShift(0, -1)).toBe(0);
    expect(stepPanelShift(0.5, 1, 4)).toBe(0.75);
  });

  test("its place kept in the browser: a share from 0 to 1, its edge for anything else", () => {
    expect(parsePanelShift("0.5000")).toBe(0.5);
    expect(parsePanelShift("1")).toBe(1);
    expect(parsePanelShift("7")).toBe(1);
    expect(parsePanelShift("-0.2")).toBe(0);
    for (const value of [null, undefined, "", "left", "NaN", "Infinity"]) expect(parsePanelShift(value)).toBe(0);
  });
});

describe("v3.19.1 suggestion boxes", () => {
  test("a box's link: dismiss or add by its address, nothing for any other link", () => {
    expect(suggestionAction("https://factory.mytko.dev/konto?dismiss=team#projekty")).toBe("dismiss");
    expect(suggestionAction("https://factory.mytko.dev/konto?section=team#projekty")).toBe("add");
    expect(suggestionAction("https://factory.mytko.dev/o/abc?section=faq")).toBe("add");
    for (const href of ["https://factory.mytko.dev/konto#projekty", "tel:+48123", "not a url", ""]) expect(suggestionAction(href)).toBeUndefined();
  });

  test("v3.28.2: a link to another page of the site opens in the editor's frame; others do not", () => {
    const here = "https://kawa-1001-a.preview.factory.mytko.dev/";
    expect(sitePageLink({ href: "https://kawa-1001-a.preview.factory.mytko.dev/blog" }, here)).toBe(true);
    expect(sitePageLink({ href: "https://kawa-1001-a.preview.factory.mytko.dev/blog/pierwszy-wpis" }, `${here}blog`)).toBe(true);
    expect(sitePageLink({ href: "https://kawa-1001-a.preview.factory.mytko.dev/#oferta" }, here)).toBe(false);
    expect(sitePageLink({ href: "https://kawa-1001-a.preview.factory.mytko.dev/blog/" }, `${here}blog`)).toBe(false);
    expect(sitePageLink({ href: "https://example.com/blog" }, here)).toBe(false);
    expect(sitePageLink({ href: "tel:+48600100200" }, here)).toBe(false);
    expect(sitePageLink({ href: "mailto:a@example.com" }, here)).toBe(false);
    expect(sitePageLink({ href: "https://kawa-1001-a.preview.factory.mytko.dev/blog", target: "_blank" }, here)).toBe(false);
    expect(sitePageLink({ href: "https://kawa-1001-a.preview.factory.mytko.dev/cennik.pdf", download: "1" }, here)).toBe(false);
  });
});

describe("v3.21 texts in place", () => {
  test("the words as shown: rich marks and links dropped, white space as one space", () => {
    expect(shownText("  Matematyka\n bez   stresu ")).toBe("Matematyka bez stresu");
    expect(shownText("Lekcje **online** i *w domu*, [zapisz się](https://x.pl)", "rich")).toBe("Lekcje online i w domu, zapisz się");
    expect(shownText("**not rich**", "text")).toBe("not rich");
  });

  test("the field an element shows, nothing for other words", () => {
    const fields = [{ path: "title", kind: "text" as const, value: "Matematyka bez stresu" }, { path: "items[1].text", kind: "rich" as const, value: "Krok **po** kroku" }];
    expect(textFieldOf("Matematyka  bez stresu", fields)?.path).toBe("title");
    expect(textFieldOf("Krok po kroku", fields)?.path).toBe("items[1].text");
    expect(textFieldOf("Matematyka", fields)).toBeUndefined();
    expect(textFieldOf("   ", fields)).toBeUndefined();
  });

  test("the editor's texts are checked field by field; the dialog may open at a field", () => {
    const parsed = parseEditorMessage({ type: "factory:texts", sections: {
      hero: [{ path: "title", kind: "text", value: "Hi", max: 80 }, { path: "x", kind: "html", value: "<b>" }, { path: "", kind: "text", value: "a" }, { path: "lead", kind: "textarea", value: "Long", max: -3 }],
      faq: "nope",
    } });
    expect(parsed).toEqual({ type: "factory:texts", sections: { hero: [{ path: "title", kind: "text", value: "Hi", max: 80 }, { path: "lead", kind: "textarea", value: "Long" }] } });
    expect(parseEditorMessage({ type: "factory:texts", sections: [] })).toBeUndefined();
    expect(textMessage("hero", "title")).toEqual({ type: "factory:text", section: "hero", field: "title" });
    expect(textMessage("hero")).toEqual({ type: "factory:text", section: "hero" });
  });
});

describe("v3.22 rich texts in place", () => {
  type Node = { nodeType: number; nodeName: string; nodeValue: string | null; childNodes: Node[]; getAttribute?: (name: string) => string | null };
  const text = (value: string): Node => ({ nodeType: 3, nodeName: "#text", nodeValue: value, childNodes: [] });
  const el = (name: string, children: Node[], attributes: Record<string, string> = {}): Node =>
    ({ nodeType: 1, nodeName: name.toUpperCase(), nodeValue: null, childNodes: children, getAttribute: (key) => attributes[key] ?? null });

  test("the markup back to richtext-lite: marks, links with their address, paragraphs, line breaks", () => {
    const shown = el("div", [
      el("p", [text("Lekcje "), el("strong", [text("online ")]), text("i "), el("em", [text("w domu")]), text(".")]),
      el("p", [el("a", [text("Zapisz się"), el("span", [text(" (otwiera się w nowej karcie)")], { class: "visually-hidden-inline" })], { href: "https://x.pl/zapisy", class: "link" }), el("br", []), text("Od   poniedziałku\n do piątku")]),
    ]);
    expect(richTextOf(shown)).toBe("Lekcje **online** i *w domu*.\n\n[Zapisz się](https://x.pl/zapisy)\nOd poniedziałku do piątku");
  });

  test("italic inside bold stays plain, bold inside italic keeps both; the browser's own tags too", () => {
    expect(richTextOf(el("p", [el("b", [text("a "), el("i", [text("b")])])]))).toBe("**a b**");
    expect(richTextOf(el("p", [el("i", [text("a "), el("b", [text("b")]), text(" c")])]))).toBe("*a **b** c*");
    expect(richTextOf(el("div", [text("one"), el("div", [text("two")])]))).toBe("one\n\ntwo");
    expect(richTextOf(el("p", [el("strong", [text("  ")])]))).toBe("");
  });

  test("the visible words: links' notes left out, blocks and <br> as lines", () => {
    const shown = el("p", [text("Krok "), el("a", [text("po kroku"), el("span", [text(" (nowa karta)")], { class: "visually-hidden-inline" })], { href: "https://x.pl" }), el("br", []), text("dalej")]);
    expect(shownText(visibleText(shown))).toBe("Krok po kroku dalej");
    expect(textFieldOf(visibleText(shown), [{ path: "lead", kind: "rich", value: "Krok [po kroku](https://x.pl)\ndalej" }])?.path).toBe("lead");
  });
});

describe("v3.24 descriptions with marks, the popup beside the panel", () => {
  type Node = { nodeType: number; nodeName: string; nodeValue: string | null; childNodes: Node[]; getAttribute?: (name: string) => string | null };
  const text = (value: string): Node => ({ nodeType: 3, nodeName: "#text", nodeValue: value, childNodes: [] });
  const el = (name: string, children: Node[], attributes: Record<string, string> = {}): Node =>
    ({ nodeType: 1, nodeName: name.toUpperCase(), nodeValue: null, childNodes: children, getAttribute: (key) => attributes[key] ?? null });

  test("a description's words as shown: marks dropped, links kept as written (a description has none)", () => {
    expect(shownText("Uczę **spokojnie** i *krok po kroku*", "textarea")).toBe("Uczę spokojnie i krok po kroku");
    expect(shownText("**tytuł**", "text")).toBe("tytuł");
    expect(textFieldOf("Uczę spokojnie", [{ path: "items[0].description", kind: "textarea", value: "Uczę **spokojnie**" }])?.path).toBe("items[0].description");
  });

  test("a description back to its marks, a link's words only", () => {
    expect(richTextOf(el("p", [text("Uczę "), el("b", [text("spokojnie")]), text(" i "), el("a", [text("krok")], { href: "https://x.pl" })]), { links: false })).toBe("Uczę **spokojnie** i krok");
  });

  test("the popup: under the text, above it without room, beside the panel, inside the window", () => {
    const view = { width: 1280, height: 800 };
    const pop = { width: 480, height: 220 };
    expect(popupPlace({ left: 100, top: 300, right: 500, bottom: 340 }, pop, view)).toEqual({ top: 350, left: 100 });
    expect(popupPlace({ left: 100, top: 700, right: 500, bottom: 740 }, pop, view)).toEqual({ top: 470, left: 100 });
    // The panel on the right: the popup keeps left of it.
    const right = { left: 860, top: 0, right: 1280, bottom: 800 };
    expect(popupPlace({ left: 700, top: 300, right: 900, bottom: 340 }, pop, view, right)).toEqual({ top: 350, left: 370 });
    // The panel dragged to the left: the popup keeps right of it.
    const left = { left: 0, top: 0, right: 420, bottom: 800 };
    expect(popupPlace({ left: 100, top: 300, right: 400, bottom: 340 }, pop, view, left)).toEqual({ top: 350, left: 430 });
    // Little room beside the panel: narrower, never over it.
    const wide = { left: 300, top: 0, right: 1280, bottom: 800 };
    expect(popupPlace({ left: 50, top: 300, right: 250, bottom: 340 }, pop, view, wide)).toEqual({ top: 350, left: 8, maxWidth: 282 });
    // A panel over most of the window (a phone): the popup over the page as usual.
    expect(popupPlace({ left: 20, top: 300, right: 300, bottom: 340 }, { width: 360, height: 200 }, { width: 390, height: 800 }, { left: 0, top: 0, right: 390, bottom: 800 })).toEqual({ top: 350, left: 20 });
  });
});

describe("v3.26 every text with marks: the popup's look back to the marks", () => {
  const run = (text: string, bold = false, italic = false) => ({ text, bold, italic });

  test("a text shown regular: bold and italic words marked, the marks hugging the words", () => {
    expect(runsToMarks([run("Uczę "), run("spokojnie ", true), run("i "), run("krok", false, true)], { bold: false, italic: false })).toBe("Uczę **spokojnie** i *krok*");
    expect(runsToMarks([run("raz", true, true), run(" dwa")], { bold: false, italic: false })).toBe("***raz*** dwa");
    expect(runsToMarks([run("  Bez   znaczników  ")], { bold: false, italic: false })).toBe("Bez znaczników");
  });

  test("a heading shown bold: no marks while every word is bold, the bold ones marked once some are not", () => {
    expect(runsToMarks([run("Buduj ", true), run("szybciej", true)], { bold: true, italic: false })).toBe("Buduj szybciej");
    expect(runsToMarks([run("Buduj ", true), run("szybciej"), run(" strony", true)], { bold: true, italic: false })).toBe("**Buduj** szybciej **strony**");
    // Spaces between bold words keep one bold stretch.
    expect(runsToMarks([run("Buduj", true), run(" "), run("strony", true), run(" teraz")], { bold: true, italic: false })).toBe("**Buduj strony** teraz");
  });

  test("an italic text keeps no italic marks; a description keeps its line breaks", () => {
    expect(runsToMarks([run("cała ", false, true), run("kursywa", true, true)], { bold: false, italic: true })).toBe("cała **kursywa**");
    expect(runsToMarks([run("Pierwsza "), run("\n"), run("druga", true)], { bold: false, italic: false }, { multiline: true })).toBe("Pierwsza\n**druga**");
  });

  test("the words as the page shows them: marks dropped for matching, every kind", () => {
    expect(shownText("**Buduj** szybciej", "text")).toBe("Buduj szybciej");
    expect(textFieldOf("Buduj szybciej", [{ path: "title", kind: "text", value: "**Buduj** szybciej" }])?.path).toBe("title");
  });
});

describe("v3.27.1 the site's own button CSS live, a kind's button scrolled to", () => {
  test("focus-buttons: scroll passes through only as true", () => {
    expect(parseEditorMessage({ type: "factory:focus-buttons", kind: "primary", scroll: true })).toEqual({ type: "factory:focus-buttons", kind: "primary", scroll: true });
    expect(parseEditorMessage({ type: "factory:focus-buttons", kind: "ghost", scroll: "yes" })).toEqual({ type: "factory:focus-buttons", kind: "ghost" });
    expect(parseEditorMessage({ type: "factory:focus-buttons", kind: "secondary", scroll: false })).toEqual({ type: "factory:focus-buttons", kind: "secondary" });
    expect(parseEditorMessage({ type: "factory:focus-buttons", kind: null, scroll: true })).toEqual({ type: "factory:focus-buttons", kind: null, scroll: true });
    expect(parseEditorMessage({ type: "factory:focus-buttons", kind: "danger", scroll: true })).toBeUndefined();
  });

  test("custom-css: the scope buttons and a string (null: none); anything else is ignored", () => {
    expect(parseEditorMessage({ type: "factory:custom-css", scope: "buttons", css: ".button { color: red }" })).toEqual({ type: "factory:custom-css", scope: "buttons", css: ".button { color: red }" });
    expect(parseEditorMessage({ type: "factory:custom-css", scope: "buttons", css: "" })).toEqual({ type: "factory:custom-css", scope: "buttons", css: "" });
    expect(parseEditorMessage({ type: "factory:custom-css", scope: "buttons", css: null })).toEqual({ type: "factory:custom-css", scope: "buttons", css: "" });
    for (const data of [
      { type: "factory:custom-css", scope: "page", css: "body { color: red }" },
      { type: "factory:custom-css", css: ".button { color: red }" },
      { type: "factory:custom-css", scope: "buttons", css: 3 },
      { type: "factory:custom-css", scope: "buttons" },
      { type: "factory:custom-css-applied", scope: "buttons", ok: true, problems: [] },
    ]) {
      expect(parseEditorMessage(data), JSON.stringify(data)).toBeUndefined();
    }
  });

  test("custom-css: checked like the build checks it; valid CSS in its layer, \"\" removes it, invalid keeps what the page shows", () => {
    expect(customCssUpdate("buttons", ".button { color: red }")).toEqual({
      sheet: "@layer custom.buttons {\n.button:not(.site-header *) { color: red }\n}\n",
      reply: { type: "factory:custom-css-applied", scope: "buttons", ok: true, problems: [] },
    });
    expect(customCssUpdate("buttons", "")).toEqual({ sheet: "", reply: { type: "factory:custom-css-applied", scope: "buttons", ok: true, problems: [] } });
    expect(customCssUpdate("buttons", ".button { color: red }\nbody { display: none }")).toEqual({
      sheet: null,
      reply: { type: "factory:custom-css-applied", scope: "buttons", ok: false, problems: [{ line: 2, column: 1, code: "not-buttons", detail: "body" }] },
    });
  });

  test("the frame's own window: a section's top under the sticky header, a button in the middle, never above the page", () => {
    const view = { scrollY: 300, height: 800, paddingTop: 80 };
    expect(scrollTarget({ top: 1000, height: 400 }, view, "start")).toBe(1220);
    expect(scrollTarget({ top: 1000, height: 44 }, view, "center")).toBe(922);
    expect(scrollTarget({ top: -250, height: 44 }, view, "center")).toBe(0);
    expect(scrollTarget({ top: 10, height: 100 }, { scrollY: 0, height: 800 }, "start")).toBe(10);
  });
});

describe("v3.27.2 the contact form shown live", () => {
  const email = { id: "email", type: "email", label: "E-mail", required: true, width: "half", icon: "mail" };
  const service = { id: "service", type: "select", label: "Usługa", options: ["Bukiet", "Wesele"], placeholder: "Wybierz…" };

  test("a form as the schema takes it: values trimmed, the schema's defaults, keys it does not know left out", () => {
    expect(parseContactForm({
      enabled: true,
      fields: [{ ...email, label: "  E-mail  ", extra: "x" }, service, { id: "callback", type: "checkbox", label: "Proszę o telefon", required: false }],
      submitLabel: " Wyślij zapytanie ",
      successMessage: "Dziękujemy! Odezwiemy się jutro.",
      theme: "dark",
    })).toEqual({
      enabled: true,
      fields: [
        { ...email },
        { ...service, required: false, width: "full" },
        { id: "callback", type: "checkbox", label: "Proszę o telefon", required: false, width: "full" },
      ],
      submitLabel: "Wyślij zapytanie",
      successMessage: "Dziękujemy! Odezwiemy się jutro.",
    });
    // Without fields: the default form; enabled is on unless it says otherwise.
    expect(parseContactForm({})).toEqual({ enabled: true });
    expect(parseContactForm({ enabled: false, fields: [{ id: "note", type: "text", label: "Uwagi" }] })).toEqual({
      enabled: false, fields: [{ id: "note", type: "text", label: "Uwagi", required: false, width: "full" }],
    });
  });

  test("anything the schema would refuse drops the whole form: the preview never shows what cannot be saved", () => {
    const refused: unknown[] = [
      null, "form", [], { enabled: "yes" }, { fields: [] }, { fields: email },
      { fields: Array.from({ length: 13 }, (_, index) => ({ ...email, id: `e${index}` })) },
      { fields: [{ ...email, id: "Bad Id" }] },
      { fields: [{ ...email, type: "url" }] },
      { fields: [{ ...email, label: "" }] },
      { fields: [{ ...email, label: "x".repeat(81) }] },
      { fields: [{ ...email, label: "E-\nmail" }] },
      { fields: [{ ...email, label: "E-mail\u202e" }] },
      { fields: [{ ...email, icon: "rocket-ship" }] },
      { fields: [{ ...email, placeholder: null }] },
      { fields: [{ ...email, width: "third" }] },
      { fields: [{ ...email, required: "true" }] },
      { fields: [{ ...email, maxLength: 1.5 }] },
      { fields: [{ ...email, autocomplete: "password" }] },
      { fields: [email, { ...service, options: ["Bukiet"] }] },
      { fields: [email, { ...service, options: ["Bukiet", "x".repeat(81)] }] },
      // The fields together (formProblems): reserved ids, ids twice, options and icons where they do not fit, a reply field.
      { fields: [email, { id: "challenge", type: "text", label: "Wyzwanie" }] },
      { fields: [email, { id: "action", type: "text", label: "Akcja" }] },
      { fields: [email, { ...email, label: "Drugi" }] },
      { fields: [email, { id: "hp", type: "text", label: "Moc" }] },
      { fields: [email, { ...service, options: undefined }] },
      { fields: [email, { id: "note", type: "textarea", label: "Uwagi", icon: "user" }] },
      { fields: [{ ...email, required: false }] },
      { submitLabel: "x".repeat(41) },
      { successMessage: "x".repeat(201) },
      { successMessage: "Dziękujemy!\nDo jutra." },
      { successMessage: 3 },
    ];
    for (const form of refused) expect(parseContactForm(form), JSON.stringify(form)).toBeUndefined();
  });

  test("messages: the form (refused: no message at all) and the scroll to it", () => {
    expect(parseEditorMessage({ type: "factory:contact-form", form: { fields: [email], successMessage: "Dzięki!" } })).toEqual({
      type: "factory:contact-form", form: { enabled: true, fields: [email], successMessage: "Dzięki!" },
    });
    expect(parseEditorMessage({ type: "factory:contact-form", form: { fields: [{ ...email, id: "nonce" }] } })).toBeUndefined();
    expect(parseEditorMessage({ type: "factory:contact-form" })).toBeUndefined();
    expect(parseEditorMessage({ type: "factory:focus-form" })).toEqual({ type: "factory:focus-form" });
    expect(parseEditorMessage({ type: "factory:contact-form-applied", forms: 1 })).toBeUndefined();
  });
});

describe("v3.27.3 placing a new section", () => {
  const place = { title: "Godziny otwarcia", hint: "Przeciągnij kartę na miejsce albo wybierz je.", slot: "Wstaw tutaj", cancel: "Anuluj" };

  test("factory:place: the four texts trimmed, null ends placing, keys it does not know left out", () => {
    expect(parseEditorMessage({ type: "factory:place", place })).toEqual({ type: "factory:place", place });
    expect(parseEditorMessage({ type: "factory:place", place: { ...place, title: "  Godziny otwarcia ", extra: "x" } })).toEqual({ type: "factory:place", place });
    expect(parseEditorMessage({ type: "factory:place", place: null })).toEqual({ type: "factory:place", place: null });
    // At their limits.
    const longest = { title: "t".repeat(PLACE_TEXT_MAX.title), hint: "h".repeat(PLACE_TEXT_MAX.hint), slot: "s".repeat(PLACE_TEXT_MAX.slot), cancel: "c".repeat(PLACE_TEXT_MAX.cancel) };
    expect(parsePlaceTexts(longest)).toEqual(longest);
    expect(PLACE_TEXT_MAX).toEqual({ title: 80, hint: 160, slot: 40, cancel: 40 });
  });

  test("a bad text drops the whole message: missing, empty, too long, more than one line, invisible characters", () => {
    const refused: unknown[] = [
      undefined, "place", [], {}, 3,
      { ...place, title: undefined },
      { ...place, hint: 7 },
      { ...place, slot: "" },
      { ...place, cancel: "   " },
      { ...place, title: "t".repeat(81) },
      { ...place, hint: "h".repeat(161) },
      { ...place, slot: "s".repeat(41) },
      { ...place, cancel: "c".repeat(41) },
      { ...place, hint: "Przeciągnij\nkartę" },
      { ...place, title: "Godziny\r" + "otwarcia" },
      { ...place, slot: "Wstaw\u202etutaj" },
      { ...place, cancel: "Anuluj\u200b" },
      { ...place, title: "Godziny\u0000" },
    ];
    for (const value of refused) {
      expect(parsePlaceTexts(value), JSON.stringify(value)).toBeUndefined();
      expect(parseEditorMessage({ type: "factory:place", place: value }), JSON.stringify(value)).toBeUndefined();
    }
    // The page's answers are not the editor's messages.
    expect(parseEditorMessage({ type: "factory:place-at", after: "hero", page: "/" })).toBeUndefined();
    expect(parseEditorMessage({ type: "factory:place-cancel" })).toBeUndefined();
  });

  test("slots: one after every visible section, none before the first, on the boundary, after the last just below it", () => {
    const boxes = [
      { id: "hero", top: 0, bottom: 600, left: 0, width: 1200 },
      { id: "about", top: 600, bottom: 1100, left: 0, width: 1200 },
      // A gap (a hidden section's margin, a divider): the middle of it.
      { id: "faq", top: 1140, bottom: 1500.4, left: 0, width: 1200 },
    ];
    expect(placeSlots(boxes)).toEqual([
      { after: "hero", y: 600, left: 12, width: 1176 },
      { after: "about", y: 1120, left: 12, width: 1176 },
      { after: "faq", y: 1524, left: 12, width: 1176 },
    ]);
    expect(placeSlots(boxes, { inset: 20, below: 30 })[2]).toEqual({ after: "faq", y: 1530, left: 20, width: 1160 });
    expect(placeSlots([{ id: "narrow", top: 10, bottom: 20, left: 100, width: 16 }])).toEqual([{ after: "narrow", y: 44, left: 108, width: 0 }]);
    expect(placeSlots([])).toEqual([]);
  });

  test("the slot nearest to the pointer, the page scrolled near the window's edges", () => {
    const slots = [{ y: 600 }, { y: 1120 }, { y: 1524 }];
    expect(nearestSlot(slots, 0)).toBe(0);
    expect(nearestSlot(slots, 859)).toBe(0);
    expect(nearestSlot(slots, 861)).toBe(1);
    expect(nearestSlot(slots, 5000)).toBe(2);
    expect(nearestSlot([], 100)).toBe(-1);

    expect(autoScrollStep(400, 800)).toBe(0);
    expect(autoScrollStep(64, 800)).toBe(0);
    expect(autoScrollStep(736, 800)).toBe(0);
    expect(autoScrollStep(32, 800)).toBe(-9);
    expect(autoScrollStep(0, 800)).toBe(-18);
    expect(autoScrollStep(-50, 800)).toBe(-18);
    expect(autoScrollStep(768, 800)).toBe(9);
    expect(autoScrollStep(900, 800)).toBe(18);
    expect(autoScrollStep(740, 800, { edge: 120, max: 10 })).toBe(5);
  });

  test("a slot's name: its words and the section it follows", () => {
    expect(slotLabel("Wstaw tutaj", "po sekcji {section}", "O nas")).toBe("Wstaw tutaj: po sekcji O nas");
    expect(slotLabel("Put it here", "after {section}", "hero")).toBe("Put it here: after hero");
  });
});

describe("v3.29 the client's icons", () => {
  const mark = (iconField?: string, icon?: string) => ({ dataset: { ...(iconField ? { iconField } : {}), ...(icon ? { icon } : {}) } as DOMStringMap });

  test("a click on an icon: its part, where the content holds it, its name", () => {
    expect(iconMessage("features", mark("items.2.icon", "scissors"))).toEqual({ type: "factory:icon", section: "features", path: "items.2.icon", name: "scissors" });
    expect(iconMessage("team", mark("members.0.socials.1.icon", "mail"))).toEqual({ type: "factory:icon", section: "team", path: "members.0.socials.1.icon", name: "mail" });
    expect(iconMessage("footer", mark("footer.socialLinks.0.icon", "globe"))).toEqual({ type: "factory:icon", section: "footer", path: "footer.socialLinks.0.icon", name: "globe" });
    // A button's icon (a call to action's knob, the blog's "all posts").
    expect(iconMessage("rezerwacja", mark("primaryAction.icon", "phone"))).toEqual({ type: "factory:icon", section: "rezerwacja", path: "primaryAction.icon", name: "phone" });
    expect(iconMessage("blog", mark("link.icon", "arrow-right"))).toMatchObject({ path: "link.icon" });
  });

  test("anything else is not an icon's click", () => {
    const wrong: [string | undefined, string | undefined][] = [
      ["items.2.title", "star"], ["items.x.icon", "star"], ["__proto__.0.icon", "star"], ["icon", "star"], ["primaryAction.href", "star"], ["items.2.icon", "no-such-icon"], ["items.2.icon", undefined], [undefined, "star"],
    ];
    for (const [path, name] of wrong) expect(iconMessage("features", mark(path, name)), `${path} ${name}`).toBeUndefined();
    expect(iconMessage("", mark("items.0.icon", "star"))).toBeUndefined();
  });

  test("factory:preloader (v3.36): the Factory's or the own welcome screen, its figure only with what it needs", () => {
    expect(parseEditorMessage({ type: "factory:preloader", preloader: { mode: "factory" } })).toEqual({ type: "factory:preloader", preloader: { mode: "factory", text: "", figure: "logo", icon: null } });
    expect(parseEditorMessage({ type: "factory:preloader", preloader: { mode: "own", text: "  Witamy w Bułce  ", figure: "icon", icon: "coffee" }, replay: true })).toEqual({
      type: "factory:preloader", preloader: { mode: "own", text: "Witamy w Bułce", figure: "icon", icon: "coffee" }, replay: true,
    });
    // An icon figure without a known icon is the logo; the line at most 80 characters; null takes it away.
    expect(parseEditorMessage({ type: "factory:preloader", preloader: { mode: "own", figure: "icon", icon: "no-such-icon" } })).toEqual({ type: "factory:preloader", preloader: { mode: "own", text: "", figure: "logo", icon: null } });
    expect((parseEditorMessage({ type: "factory:preloader", preloader: { mode: "own", text: "x".repeat(200), figure: "name" } }) as { preloader: { text: string; figure: string } }).preloader).toMatchObject({ text: "x".repeat(80), figure: "name" });
    expect(parseEditorMessage({ type: "factory:preloader", preloader: null })).toEqual({ type: "factory:preloader", preloader: null });
    expect(parseEditorMessage({ type: "factory:preloader", preloader: { mode: "splash" } })).toBeUndefined();
  });

  test("factory:icon-set: a known icon at an icon's path, else dropped", () => {
    expect(parseEditorMessage({ type: "factory:icon-set", section: "features", path: "items.0.icon", name: "coffee" })).toEqual({ type: "factory:icon-set", section: "features", path: "items.0.icon", name: "coffee" });
    expect(parseEditorMessage({ type: "factory:icon-set", section: "footer", path: "footer.socialLinks.1.icon", name: "phone" })).toEqual({ type: "factory:icon-set", section: "footer", path: "footer.socialLinks.1.icon", name: "phone" });
    for (const wrong of [
      { section: "", path: "items.0.icon", name: "coffee" },
      { section: "features", path: "items.0.title", name: "coffee" },
      { section: "features", path: "items.0.icon", name: "<svg onload=x>" },
      { section: "features", path: "items.0.icon" },
      { section: 7, path: "items.0.icon", name: "coffee" },
    ]) expect(parseEditorMessage({ type: "factory:icon-set", ...wrong }), JSON.stringify(wrong)).toBeUndefined();
  });

  test("a button without an icon: its plus asks for one at its action's path; a button's own action in its click", () => {
    expect(iconAddMessage("start", "primaryAction")).toEqual({ type: "factory:icon", section: "start", path: "primaryAction.icon", name: null });
    expect(iconAddMessage("cennik", "plans.1.action")).toMatchObject({ path: "plans.1.action.icon" });
    expect(iconAddMessage("navbar", "navbar.cta")).toMatchObject({ section: "navbar", path: "navbar.cta.icon" });
    for (const field of [undefined, "", "plans.x.action", "primaryAction.icon.x", "a.b.c.d"]) expect(iconAddMessage("start", field), String(field)).toBeUndefined();
    const button = (actionField?: string) => ({ dataset: (actionField ? { actionField } : {}) as DOMStringMap });
    expect(buttonAction("start", button("primaryAction"), undefined)).toEqual({ part: "start", path: "primaryAction", icon: null });
    expect(buttonAction("start", button("primaryAction"), "phone")).toEqual({ part: "start", path: "primaryAction", icon: "phone" });
    expect(buttonAction("start", button("primaryAction"), "no-such")).toMatchObject({ icon: null });
    expect(buttonAction("start", button(), "phone")).toEqual({});
    expect(buttonAction(undefined, button("primaryAction"), "phone")).toEqual({});
    // An icon taken away (null) is a message too.
    expect(parseEditorMessage({ type: "factory:icon-set", section: "start", path: "primaryAction.icon", name: null })).toEqual({ type: "factory:icon-set", section: "start", path: "primaryAction.icon", name: null });
  });

  test("the icon under the pointer: also under a card's link, never under anything else", () => {
    const icon = { closest: () => icon, matches: () => false } as unknown as Element;
    const link = { closest: () => null, matches: (selector: string) => selector === "a[href]" } as unknown as Element;
    const card = { closest: () => null, matches: () => false } as unknown as Element;
    expect(iconIn([icon])).toBe(icon);
    expect(iconIn([link, icon])).toBe(icon);
    expect(iconIn([card, icon])).toBeUndefined();
    expect(iconIn([link, card])).toBeUndefined();
    expect(iconIn([])).toBeUndefined();
  });
});
