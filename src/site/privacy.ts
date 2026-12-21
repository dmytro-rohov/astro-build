/**
 * v3.16: what the privacy page says about the site's own processing (site.privacy and the contact form), and the
 * machine-readable marking of AI-assisted content (EU AI Act art. 50(2)) in every page's head and structured data.
 * Pure TS (tests): no Astro, no site config.
 */
import { labelOf, type FormMessages } from "../lib/contact/checkSubmission";
import { fieldsOf } from "../lib/contact/fields";
import type { Site } from "./schema/site";

type Processor = NonNullable<NonNullable<Site["privacy"]>["processors"]>[number];

/** Whether visitors can send the form: it is on and a page has a contact section (every contact variant shows it). */
export const hasContactForm = (site: Pick<Site, "contact" | "pages">) =>
  site.contact.form?.enabled !== false && site.pages.some((page) => page.sections.some((section) => section.type === "contact"));

/**
 * What the form asks, as the visitor reads it: the labels of the site's own fields (contact.form.fields), else of the
 * default form (name, e-mail, subject, message, from the dictionary), in order and each once. None without a form.
 */
export function formDataLabels(site: Pick<Site, "contact" | "pages">, messages: FormMessages): string[] {
  if (!hasContactForm(site)) return [];
  return [...new Set(fieldsOf(site.contact.form).map((field) => labelOf(field, messages).trim()))];
}

/** A processor's line after its name: "serwery, UE", "hosting i obsługa formularza". */
export const processorDetails = (processor: Processor) => [processor.purpose, processor.location].filter(Boolean).join(", ");

/**
 * v3.28.1: what the data section says about the server's own use of visitors' IP addresses: the hosting's logs
 * (site.privacy.serverLogDays, their days under retention), the address only on the fly with no visit logs
 * (site.privacy.ipOnTheFly, the Factory's hosting), or nothing. v3.30: page views counted on the server, without
 * cookies or the address (site.privacy.basicStats, the Factory's basic statistics), after them.
 */
export const serverDataTexts = (site: Pick<Site, "privacy">, texts: { serverLogsText: string; ipText: string; basicStatsText: string }) =>
  [
    site.privacy?.serverLogDays ? texts.serverLogsText : "",
    site.privacy?.ipOnTheFly === true ? texts.ipText : "",
    site.privacy?.basicStats === true ? texts.basicStatsText : "",
  ].filter(Boolean);

/** A number of days in the site's language with its own plural forms: "30 dni", "1 dzień", "30 days". */
export const daysIn = (lang: string, days: number) => new Intl.NumberFormat(lang, { style: "unit", unit: "day", unitDisplay: "long" }).format(days);

/** Who made the content with AI: the Factory's name, never translated. */
export const AI_SYSTEM = "Mytko Factory";

/**
 * The head's marking of an AI-assisted site: `<meta name="ai-generated" content="text; Mytko Factory">`, what was made
 * with AI ("text": the texts and their layout), then the system, separated by "; ".
 */
export const AI_META = { name: "ai-generated", content: `text; ${AI_SYSTEM}` } as const;

/**
 * The structured data's marking (schema.org digitalSourceType on CreativeWork, IPTC digital source type): a composite
 * of AI-generated content (the texts and layout) with the owner's own (business data, photos, edits).
 */
export const AI_DIGITAL_SOURCE_TYPE = "https://schema.org/CompositeWithTrainedAlgorithmicMediaDigitalSource";

const aiAssisted = (site: Pick<Site, "privacy">) => site.privacy?.aiAssisted === true;

/** The meta tag of an AI-assisted site, else none. */
export const aiMetaOf = (site: Pick<Site, "privacy">) => (aiAssisted(site) ? AI_META : undefined);

/** The WebSite node's AI marking (every page has the node, also a noindex one), else nothing to add. */
export const aiStructuredDataOf = (site: Pick<Site, "privacy">): { digitalSourceType?: string } =>
  aiAssisted(site) ? { digitalSourceType: AI_DIGITAL_SOURCE_TYPE } : {};
