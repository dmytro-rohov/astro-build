// v3.16: the privacy page's own facts (site.privacy, the contact form's fields) and the AI marking of the head and the
// structured data (src/site/privacy.ts).
import { describe, expect, test } from "vitest";
import { availableLanguages, getDictionary } from "../../src/i18n/dictionaries";
import pl from "../../src/i18n/dictionaries/pl";
import en from "../../src/i18n/dictionaries/en";
import { loadSite, SiteValidationError } from "../../src/site/loader";
import { PrivacySchema, type Site } from "../../src/site/schema/site";
import {
  AI_DIGITAL_SOURCE_TYPE,
  AI_META,
  aiMetaOf,
  aiStructuredDataOf,
  daysIn,
  formDataLabels,
  hasContactForm,
  processorDetails,
  serverDataTexts,
} from "../../src/site/privacy";
import { demoSite, writeSite } from "./helpers";

const FACTORY_PROCESSORS = [
  { name: "Mytko Factory (Dmytro Rohov)", purpose: "hosting i obsługa formularza" },
  { name: "OVHcloud", purpose: "serwery", location: "UE" },
  { name: "Resend", purpose: "wysyłka wiadomości", location: "USA, DPF/SCC" },
];

function issuesFor(change: (site: Record<string, any>) => void) {
  const site = demoSite();
  change(site);
  try {
    loadSite(writeSite(site, { hero: { file: "hero.jpg", alt: "Hero" }, icon: { file: "icon.png", alt: "" } }, ["hero.jpg", "icon.png"]));
  } catch (error) {
    if (error instanceof SiteValidationError) return error.issues;
    throw error;
  }
  return [];
}

type FormSite = Pick<Site, "contact" | "pages">;
const contactPage = { sections: [{ type: "contact" }] };
const formSite = (form?: Record<string, unknown>, pages: unknown[] = [contactPage]) => ({ contact: { mode: "local", form }, pages }) as unknown as FormSite;

describe("the privacy block", () => {
  test("is optional and takes the Factory's processors, server logs and the AI flag", () => {
    expect(issuesFor(() => {})).toEqual([]);
    expect(issuesFor((site) => (site.privacy = { processors: FACTORY_PROCESSORS, serverLogDays: 14, aiAssisted: true }))).toEqual([]);
    expect(issuesFor((site) => (site.privacy = { processors: FACTORY_PROCESSORS, ipOnTheFly: true, aiAssisted: true }))).toEqual([]);
    expect(issuesFor((site) => (site.privacy = {}))).toEqual([]);
  });

  test("checks its fields", () => {
    expect(PrivacySchema.safeParse({ processors: [{ name: "OVHcloud" }] }).success).toBe(false);
    expect(PrivacySchema.safeParse({ processors: [{ name: "", purpose: "serwery" }] }).success).toBe(false);
    expect(PrivacySchema.safeParse({ processors: [{ name: "OVHcloud", purpose: "serwery", country: "FR" }] }).success).toBe(false);
    expect(PrivacySchema.safeParse({ serverLogDays: 0 }).success).toBe(false);
    expect(PrivacySchema.safeParse({ serverLogDays: 7.5 }).success).toBe(false);
    expect(PrivacySchema.safeParse({ aiAssisted: "yes" }).success).toBe(false);
    expect(PrivacySchema.safeParse({ ipOnTheFly: "yes" }).success).toBe(false);
    expect(PrivacySchema.safeParse({ ipOnTheFly: false }).success).toBe(true);
    expect(PrivacySchema.safeParse({ cookies: true }).success).toBe(false);
  });
});

describe("what the contact form collects", () => {
  test("the default form: its labels from the dictionary", () => {
    expect(formDataLabels(formSite(), pl.contactForm)).toEqual(["Imię i nazwisko", "E-mail", "Temat", "Wiadomość"]);
    expect(formDataLabels(formSite({ enabled: true }), en.contactForm)).toEqual(["Name", "Email", "Subject", "Message"]);
  });

  test("the site's own fields, in order and each once", () => {
    const fields = [
      { id: "name", type: "text", label: "Imię", required: true, width: "half" },
      { id: "phone", type: "tel", label: "Telefon", required: true, width: "half" },
      { id: "phone2", type: "tel", label: "Telefon", required: false, width: "half" },
      { id: "callback", type: "checkbox", label: "Proszę o telefon", required: false, width: "full" },
    ];
    expect(formDataLabels(formSite({ fields }), pl.contactForm)).toEqual(["Imię", "Telefon", "Proszę o telefon"]);
  });

  test("no form: the form is off or no page has a contact section", () => {
    expect(hasContactForm(formSite({ enabled: false }))).toBe(false);
    expect(formDataLabels(formSite({ enabled: false }), pl.contactForm)).toEqual([]);
    expect(hasContactForm(formSite(undefined, [{ sections: [{ type: "hero" }] }]))).toBe(false);
    expect(hasContactForm(formSite(undefined, [{ sections: [{ type: "hero" }] }, contactPage]))).toBe(true);
  });
});

test("a processor's line and the days of the server logs in the site's language", () => {
  expect(FACTORY_PROCESSORS.map((processor) => `${processor.name}: ${processorDetails(processor)}`)).toEqual([
    "Mytko Factory (Dmytro Rohov): hosting i obsługa formularza",
    "OVHcloud: serwery, UE",
    "Resend: wysyłka wiadomości, USA, DPF/SCC",
  ]);
  expect(daysIn("pl", 30)).toBe("30 dni");
  expect(daysIn("pl", 1)).toBe("1 dzień");
  expect(daysIn("en", 14)).toBe("14 days");
  expect(daysIn("ru", 2)).toBe("2 дня");
});

// v3.28.1: the server's use of IP addresses in the data section.
describe("what the page says about IP addresses", () => {
  const texts = pl.pages.privacy;
  test("the hosting's logs with serverLogDays, as before", () => {
    expect(serverDataTexts({ privacy: { serverLogDays: 14 } }, texts)).toEqual([texts.serverLogsText]);
  });

  test("the IP address only on the fly only with ipOnTheFly", () => {
    expect(serverDataTexts({ privacy: { ipOnTheFly: true } }, texts)).toEqual([texts.ipText]);
    expect(texts.ipText).toContain("tylko na bieżąco");
    for (const site of [{}, { privacy: {} }, { privacy: { ipOnTheFly: false } }]) expect(serverDataTexts(site, texts)).toEqual([]);
  });

  test("v3.30: page views counted on the server only with basicStats, after the IP sentence", () => {
    expect(serverDataTexts({ privacy: { ipOnTheFly: true, basicStats: true } }, texts)).toEqual([texts.ipText, texts.basicStatsText]);
    expect(serverDataTexts({ privacy: { basicStats: true } }, texts)).toEqual([texts.basicStatsText]);
    for (const site of [{ privacy: { ipOnTheFly: true } }, { privacy: { ipOnTheFly: true, basicStats: false } }]) expect(serverDataTexts(site, texts)).toEqual([texts.ipText]);
    expect(PrivacySchema.safeParse({ basicStats: true }).success).toBe(true);
    expect(PrivacySchema.safeParse({ basicStats: "yes" }).success).toBe(false);
  });
});

describe("the AI marking", () => {
  test("only an AI-assisted site gets the meta tag and the structured data's digitalSourceType", () => {
    expect(aiMetaOf({ privacy: { aiAssisted: true } })).toEqual({ name: "ai-generated", content: "text; Mytko Factory" });
    expect(aiStructuredDataOf({ privacy: { aiAssisted: true } })).toEqual({ digitalSourceType: "https://schema.org/CompositeWithTrainedAlgorithmicMediaDigitalSource" });
    for (const site of [{}, { privacy: {} }, { privacy: { aiAssisted: false } }]) {
      expect(aiMetaOf(site)).toBeUndefined();
      expect(aiStructuredDataOf(site)).toEqual({});
    }
    expect(AI_META.content.endsWith("Mytko Factory")).toBe(true);
    expect(AI_DIGITAL_SOURCE_TYPE.startsWith("https://schema.org/")).toBe(true);
  });

  test("every language has the page's new texts: the AI note names Mytko Factory, the log retention its days", () => {
    expect(availableLanguages).toHaveLength(12);
    for (const lang of availableLanguages) {
      const texts = getDictionary(lang).pages.privacy;
      expect(texts.aiText, lang).toContain("Mytko Factory");
      expect(texts.serverLogsRetentionText, lang).toContain("{days}");
      expect(Object.values(texts).join(" "), lang).not.toMatch(/\u2014|\b30\b/);
    }
  });

  test("v3.28.1: every language has the reviewed analytics paragraph and the IP text, with the same facts", () => {
    for (const lang of availableLanguages) {
      const texts = getDictionary(lang).pages.privacy;
      // Who processes, where the legal basis comes from, how long (180 days, 25 months, backups 6 months longer).
      for (const fact of ["Mytko Factory Analytics", "Dmytro Rohov", "399", "180", "25", "6"]) {
        expect(texts.factoryAnalyticsText, `${lang}: ${fact}`).toMatch(new RegExp(`(^|\\D)${fact}(\\D|$)`));
      }
      expect(texts.factoryAnalyticsText, lang).not.toMatch(/13/);
      expect(texts.ipText, lang).toContain("IP");
      expect(texts.ipText, lang).toMatch(/6/);
    }
  });

  test("v3.30: every language has the basic statistics' sentence, with the same facts", () => {
    for (const lang of availableLanguages) {
      const text = getDictionary(lang).pages.privacy.basicStatsText;
      // Who, what is not used (cookies, the IP address), where the referrer comes in, how long, the legal basis.
      for (const fact of ["Mytko Factory", "Dmytro Rohov", "IP", "google.com", "25", "6"]) expect(text, `${lang}: ${fact}`).toMatch(new RegExp(`(^|\\D)${fact.replace(".", "\\.")}(\\D|$)`));
      expect(text, lang).toMatch(/cookie|çerez/i);
      expect(text, lang).toMatch(/\bf\b|\(f\)/);
      expect(text, lang).not.toMatch(/\u2014|\b30\b|180/);
    }
  });
});
