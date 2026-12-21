import { describe, expect, it } from "vitest";
import { availableLanguages, getDictionary } from "../../src/i18n/dictionaries";
import { CONSOLE_STYLES, FACTORY_URL, GENERATOR, REPORT_URL, WORDMARK, commentSafe, consoleSignature, humansTxt, reportUrl, sourceComment } from "../../src/site/signature";

const site = { name: "Studio Ania", url: "https://studio-ania.pl/", lang: "pl", updated: "2026-11-18" };

describe("factory signature", () => {
  it("has the easter egg texts in every language, with their placeholders", () => {
    for (const lang of availableLanguages) {
      const s = getDictionary(lang).signature;
      expect(s.comment, lang).toContain("{siteName}");
      expect(s.comment, lang).toContain("{url}");
      expect(s.console, lang).toContain("{url}");
      expect(s.consoleHint, lang).toContain("{url}");
      for (const line of [s.made, s.loading]) expect(line, lang).toContain("{heart}");
      expect(s.sentence, lang).toContain("Mytko Factory");
      expect(s.sentence, lang).not.toContain("{");
      expect(s.cta.trim().length, lang).toBeGreaterThan(0);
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
    // v3.34: no hint to the footer mark (gone with "Powered by"): the technology line is the last.
    expect(text.trimEnd().split("\n").at(-1)).toContain("Astro, TypeScript, Sass");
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

  it("v3.34: says the strip's, the tab's and the welcome screen's words in the site's language", () => {
    const pl = getDictionary("pl").signature;
    expect([pl.made, pl.sentence, pl.cta, pl.loading]).toEqual([
      "Stworzone z {heart}",
      "Stworzone z sercem w Mytko Factory.",
      "Chcesz taką stronę?",
      "Tworzymy strony z {heart}",
    ]);
    expect(getDictionary("en").signature.cta).toBe("Want a website like this?");
    expect(new Set(availableLanguages.map((lang) => getDictionary(lang).signature.cta)).size).toBe(availableLanguages.length);
  });
});

describe("report content link (v3.18, EU DSA notice and action)", () => {
  it("goes to the Factory's report form", () => {
    expect(REPORT_URL).toBe("https://factory.mytko.dev/zglos-tresc");
  });

  it("names the site by the host of the URL the build is given", () => {
    expect(reportUrl("https://studio-ania.pl")).toBe("https://factory.mytko.dev/zglos-tresc?site=studio-ania.pl");
    expect(reportUrl("https://www.Studio-Ania.pl/")).toBe("https://factory.mytko.dev/zglos-tresc?site=www.studio-ania.pl");
    expect(reportUrl("https://anna.live.factory.mytko.dev")).toBe("https://factory.mytko.dev/zglos-tresc?site=anna.live.factory.mytko.dev");
    // A port stays (a local build), escaped; an internationalized name as the browser sends it (punycode).
    expect(reportUrl("http://localhost:4330")).toBe("https://factory.mytko.dev/zglos-tresc?site=localhost%3A4330");
    expect(reportUrl("https://żabka.pl")).toBe("https://factory.mytko.dev/zglos-tresc?site=xn--abka-99a.pl");
  });

  it("has no query when the build knows no URL", () => {
    expect(reportUrl("")).toBe(REPORT_URL);
    expect(reportUrl(undefined)).toBe(REPORT_URL);
    expect(reportUrl("not a url")).toBe(REPORT_URL);
    expect(reportUrl("mailto:jan@example.com")).toBe(REPORT_URL);
  });

  it('says "Report content" in every language, as short as the signature\'s own words', () => {
    expect(getDictionary("pl").signature.report).toBe("Zgłoś treść");
    expect(getDictionary("en").signature.report).toBe("Report content");
    expect(getDictionary("de").signature.report).toBe("Inhalt melden");
    expect(getDictionary("uk").signature.report).toBe("Повідомити про вміст");

    for (const lang of availableLanguages) {
      const text = getDictionary(lang).signature.report;
      expect(text.trim().length, lang).toBeGreaterThan(0);
      expect(text.length, lang).toBeLessThanOrEqual(24);
    }

    expect(new Set(availableLanguages.map((lang) => getDictionary(lang).signature.report)).size).toBe(availableLanguages.length);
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
