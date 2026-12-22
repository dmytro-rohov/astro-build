/**
 * Text as SVG paths for the generated brand files (build-app-icons.js: the monogram, the Open Graph card), so they do
 * not depend on fonts installed on the machine.
 *
 * v3.35.1: every letter of the engine's 12 languages is drawn. Inter comes in one file per subset; a character is
 * drawn from the first subset that has it (latin, then latin-ext for Polish, Czech and Turkish letters, cyrillic for
 * Ukrainian and Russian, and the rest Inter has). A character none of them has (an emoji) is left out, never drawn
 * as the font's empty box. Before: the latin subset only, so "Łódź", "Żabka" or "Олена" got an empty box.
 */
import fs from "fs";
import * as fontkit from "fontkit";
import fontverter from "fontverter";

/** Inter's subsets in the font library, in the order a character is looked up. */
export const FONT_SUBSETS = ["latin", "latin-ext", "cyrillic", "cyrillic-ext", "greek", "greek-ext", "vietnamese"];
const fontFile = (subset) => new URL(`../node_modules/@fontsource-variable/inter/files/inter-${subset}-wght-normal.woff2`, import.meta.url);
// fontkit cannot apply variations to WOFF2, so a subset is converted to TrueType once, when a text needs it.
const fontData = new Map();
const isSpace = (char) => /\s/u.test(char);

/** Loads the subsets the given texts need (latin always), in lookup order; call it before loadFont. */
export async function preloadFonts(texts) {
  const missing = new Set([..."A", ...texts.join("").normalize("NFC")].filter((char) => !isSpace(char)));
  for (const subset of FONT_SUBSETS) {
    if (!missing.size) break;
    if (!fontData.has(subset)) fontData.set(subset, await fontverter.convert(fs.readFileSync(fontFile(subset)), "truetype"));
    const font = fontkit.create(fontData.get(subset));
    for (const char of [...missing]) if (font.hasGlyphForCodePoint(char.codePointAt(0))) missing.delete(char);
  }
}

/** The loaded subsets at one weight (Inter is variable: bold is a variation), in lookup order. */
export const loadFont = (weight) =>
  FONT_SUBSETS.filter((subset) => fontData.has(subset)).map((subset) => fontkit.create(fontData.get(subset)).getVariation({ wght: weight }));

/** The subset that draws a character; none: the character is left out. */
export const fontFor = (fonts, char) => fonts.find((font) => font.hasGlyphForCodePoint(char.codePointAt(0)));

/** A text cut into runs of one subset each (kerning holds inside a run); a space stays with the run before it. */
export function fontRuns(fonts, text) {
  const runs = [];
  for (const char of text.normalize("NFC")) {
    const font = isSpace(char) ? (runs.at(-1)?.font ?? fonts[0]) : fontFor(fonts, char);
    if (!font) continue;
    const last = runs.at(-1);
    if (last?.font === font) last.text += char;
    else runs.push({ font, text: char });
  }
  return runs;
}

/** SVG path data for a line of text, starting at the (x, y) baseline, `size` px. */
export function textPath(fonts, text, x, y, size) {
  let cursor = x;
  let d = "";

  for (const { font, text: part } of fontRuns(fonts, text)) {
    const scale = size / font.unitsPerEm;
    const run = font.layout(part);

    run.glyphs.forEach((glyph, index) => {
      const position = run.positions[index];
      const glyphPath = glyph.path
        .scale(scale, -scale)
        .translate(cursor + position.xOffset * scale, y - position.yOffset * scale);
      d += glyphPath.toSVG();
      cursor += position.xAdvance * scale;
    });
  }

  return { d, width: cursor - x };
}

/** Greedy word wrap by measured width; at most `maxLines` lines (the last one ends with …). */
export function wrap(fonts, text, size, maxWidth, maxLines) {
  const width = (value) => textPath(fonts, value, 0, 0, size).width;
  const words = text.split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";

  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;

    if (width(candidate) <= maxWidth) {
      line = candidate;
      continue;
    }

    if (line) lines.push(line);
    line = word;
    if (lines.length === maxLines) break;
  }

  if (line && lines.length < maxLines) lines.push(line);

  if (lines.length === maxLines && lines.join(" ").length < words.join(" ").length) {
    let last = lines[maxLines - 1];
    while (last && width(`${last}…`) > maxWidth) last = last.split(" ").slice(0, -1).join(" ");
    lines[maxLines - 1] = `${last}…`;
  }

  return lines;
}

/**
 * The monogram's letter: the name's first letter or digit the fonts draw ("„Pod Lipą”" → P), as a capital of the
 * site's language ("izmir" → İ in Turkish); null when none can be drawn (the monogram is then the accent square).
 */
export function monogramLetter(fonts, name, lang) {
  for (const char of name.normalize("NFC")) {
    if (!/[\p{L}\p{N}]/u.test(char)) continue;
    let upper;
    try {
      upper = char.toLocaleUpperCase(lang || undefined);
    } catch {
      upper = char.toUpperCase();
    }
    // "ß" has a two-letter capital ("SS"): the letter itself then.
    const letter = [...upper].length === 1 ? upper : char;
    if (fontFor(fonts, letter)) return letter;
  }
  return null;
}
