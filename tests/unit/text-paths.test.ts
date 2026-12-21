import { expect, test } from "vitest";
import { fontRuns, loadFont, monogramLetter, preloadFonts, textPath, wrap } from "../../scripts/text-paths.js";

// v3.35.1: the generated monogram and Open Graph card draw every letter of the 12 languages (scripts/text-paths.js);
// before, Inter's latin subset only drew "Łódź", "Żabka" or "Олена" with the font's empty box (glyph 0).

type SvgPath = { scale: (x: number, y: number) => SvgPath; translate: (x: number, y: number) => SvgPath; toSVG: () => string };
type Font = {
  unitsPerEm: number;
  layout: (text: string) => { glyphs: { id: number; path: SvgPath }[]; positions: { xAdvance: number; xOffset: number; yOffset: number }[] };
};
const POLISH = "Żółta Łódka: strzyżenie, broda i golenie brzytwą na Śródmieściu, kawa w cenie";
const UKRAINIAN = "Перукарня Олени: стрижка і гоління у Львові";
const TURKISH = "Kuaför Şişli: saç ve sakal, İstanbul";

/** The glyph ids a text is drawn with (0: the font's empty box). */
const glyphIds = (fonts: Font[], text: string) =>
  (fontRuns(fonts, text) as { font: Font; text: string }[]).flatMap(({ font, text: part }) => font.layout(part).glyphs.map((glyph) => glyph.id));

test("only the subsets a text needs are converted (latin for a Latin name)", async () => {
  await preloadFonts(["Brzytwa Barber", "Strzyzenie meskie od 2018 roku."]);
  expect(loadFont(700)).toHaveLength(1);
  await preloadFonts([POLISH, UKRAINIAN]);
  expect(loadFont(700)).toHaveLength(3);
});

/** Every subset the other tests use (the first test checks that only what a text needs is converted). */
const preloadAll = () => preloadFonts([POLISH, UKRAINIAN, TURKISH, "Ελληνικά", "Phở Việt", "☕"]);

test("Polish, Ukrainian and Turkish letters are drawn, never the empty box", async () => {
  await preloadAll();
  for (const weight of [400, 700]) {
    for (const text of [POLISH, UKRAINIAN, TURKISH, "Phở Việt"]) expect(glyphIds(loadFont(weight), text)).not.toContain(0);
  }
  // The old latin-only font had no "Ł" (the bug).
  const latinOnly = loadFont(700)[0] as Font;
  expect(latinOnly.layout("Ł").glyphs[0].id).toBe(0);
});

test("a Latin text is drawn exactly as before (the latin subset, the old font, one run)", async () => {
  await preloadAll();
  const latin = loadFont(700)[0] as Font;
  const text = "Brzytwa Barber";
  const run = latin.layout(text);
  const scale = 84 / latin.unitsPerEm;
  let cursor = 96;
  let d = "";
  run.glyphs.forEach((glyph, index) => {
    const position = run.positions[index];
    d += glyph.path.scale(scale, -scale).translate(cursor + position.xOffset * scale, 200 - position.yOffset * scale).toSVG();
    cursor += position.xAdvance * scale;
  });
  expect(textPath(loadFont(700), text, 96, 200, 84)).toEqual({ d, width: cursor - 96 });
});

test("a character no subset has (an emoji) is left out, the rest keeps its width", async () => {
  await preloadAll();
  const fonts = loadFont(400);
  expect(glyphIds(fonts, "Kawa ☕ i ciasto")).not.toContain(0);
  expect(textPath(fonts, "Kawa ☕", 0, 0, 36).width).toBeCloseTo(textPath(fonts, "Kawa ", 0, 0, 36).width, 5);
});

test("the card's lines wrap by the drawn width, Polish and Cyrillic too", async () => {
  await preloadAll();
  const lines = wrap(loadFont(400), POLISH, 36, 1008, 3);
  expect(lines.length).toBeGreaterThan(1);
  expect(lines.join(" ")).toBe(POLISH);
  expect(wrap(loadFont(700), UKRAINIAN, 84, 1008, 2).join(" ").replace(/…$/, "")).toMatch(/^Перукарня Олени/);
});

test("the monogram's letter: the first letter or digit, a capital of the site's language", async () => {
  await preloadAll();
  const fonts = loadFont(700);
  expect(monogramLetter(fonts, "łódź barber", "pl")).toBe("Ł");
  expect(monogramLetter(fonts, "Олена Коваль", "uk")).toBe("О");
  expect(monogramLetter(fonts, "„Pod Lipą”", "pl")).toBe("P");
  expect(monogramLetter(fonts, "izmir kuaför", "tr")).toBe("İ");
  expect(monogramLetter(fonts, "izmir kuaför", "en")).toBe("I");
  expect(monogramLetter(fonts, "24h Serwis", "pl")).toBe("2");
  expect(monogramLetter(fonts, "ßtudio", "de")).toBe("ß");
  expect(monogramLetter(fonts, "☕☕", "pl")).toBeNull();
  expect(monogramLetter(fonts, "Kawiarnia", "xx-invalid-tag-!")).toBe("K");
});
