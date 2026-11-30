import { describe, expect, it } from "vitest";
import { availableLanguages, getDictionary } from "../../src/i18n/dictionaries";
import { CONSOLE_STYLES, FACTORY_URL, GENERATOR, WORDMARK, commentSafe, consoleSignature, humansTxt, sourceComment } from "../../src/site/signature";

const site = { name: "Studio Ania", url: "https://studio-ania.pl/", lang: "pl", updated: "2026-11-18" };

describe("factory signature", () => {
  it("has the easter egg texts in every language, with their placeholders", () => {
    for (const lang of availableLanguages) {
      const s = getDictionary(lang).signature;
      expect(s.comment, lang).toContain("{siteName}");
      expect(s.comment, lang).toContain("{url}");
      expect(s.console, lang).toContain("{url}");
      expect(s.consoleHint, lang).toContain("{url}");
      expect(s.text, lang).toContain("{siteName}");
      expect(s.poweredBy.trim().length, lang).toBeGreaterThan(0);
      expect(Object.values(s.humans).every((value) => value.trim().length > 0), lang).toBe(true);
    }
  });

  it("writes a comment that nothing can close early", () => {
    for (const lang of availableLanguages) {
      const comment = sourceComment(getDictionary(lang).signature, "A--B --> <!-- C");
      const body = comment.slice("<!--".length, -"-->".length);
      expect(comment.startsWith("<!--\n")).toBe(true);
      expect(body).not.toContain("--");
      expect(body).toContain(FACTORY_URL);
    }

    expect(commentSafe("a---b")).toBe("a- - -b");
  });

  it("builds humans.txt in the site's language", () => {
    const text = humansTxt(getDictionary("pl").signature, site);
    expect(text).toContain("/* ZESPÓŁ */");
    expect(text).toContain("Właściciel strony: Studio Ania");
    expect(text).toContain(`Mytko Website Factory, ${FACTORY_URL}`);
    expect(text).toContain("Ostatnia aktualizacja: 2026-11-18");
    expect(text.trimEnd().split("\n").at(-1)).toContain("Kliknij");
    // v3.12: no engine version anywhere.
    expect(text).not.toMatch(/\d+\.\d+\.\d+/);
  });

  it("says hello in the console with two small badges on one line, never the box-drawing art (v3.14.2)", () => {
    const t = getDictionary("pl").signature;
    const [format, ...styles] = consoleSignature(t.console.replace("{url}", FACTORY_URL), t.consoleHint.replace("{url}", "https://studio-ania.pl/humans.txt"));
    expect(format.split("\n")[0]).toBe("%cMytko Factory%c❤️ with love%c");
    expect(format).toContain(FACTORY_URL);
    expect(format).toContain("https://studio-ania.pl/humans.txt");
    expect((format.match(/%c/g) ?? []).length).toBe(styles.length);
    expect(styles).toEqual([CONSOLE_STYLES.brand, CONSOLE_STYLES.love, CONSOLE_STYLES.text, CONSOLE_STYLES.hint]);
    // Small and on one line: no block the console would split per line, no wordmark letters.
    expect(styles.join(";")).not.toContain("inline-block");
    expect(CONSOLE_STYLES.brand).toContain("12px");
    for (const char of new Set(WORDMARK.replace(/\s/g, ""))) expect(format).not.toContain(char);
  });

  it("names the factory as the generator, without a version", () => {
    expect(GENERATOR).toBe("Mytko Website Factory");
  });

  it('says "Powered by" in the site\'s language (v3.12)', () => {
    expect(getDictionary("en").signature.poweredBy).toBe("Powered by");
    expect(getDictionary("pl").signature.poweredBy).toBe("Stworzone w");
    expect(new Set(availableLanguages.map((lang) => getDictionary(lang).signature.poweredBy)).size).toBeGreaterThan(8);
  });
});

describe("dictionary texts", () => {
  it("never use an em dash (house style: comma, colon or a new sentence instead)", () => {
    const texts = (value: unknown): string[] =>
      typeof value === "string" ? [value] : Object.values(value as Record<string, unknown>).flatMap(texts);

    for (const lang of availableLanguages) {
      expect(texts(getDictionary(lang)).filter((text) => text.includes("—")), lang).toEqual([]);
    }
  });
});
