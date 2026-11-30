/**
 * v3.15: who stands behind a site (site.business.legal): the footer's line, the privacy page's controller, the
 * structured data and, for a German site, the Impressum (§ 5 DDG). The Polish registers keep their names in every
 * language (NIP, REGON, KRS): they are the names of the numbers.
 */
import type { Site } from "./schema/site";

type Business = Pick<Site["business"], "legal" | "name">;

/** "Brzytwa Jan Kowalski · NIP 1234567890 · REGON 123456789", or undefined without legal data. */
export function legalLine(business: Business): string | undefined {
  const legal = business.legal;
  if (!legal) return undefined;
  const parts = [legal.name, legal.taxId && `NIP ${legal.taxId}`, legal.regon && `REGON ${legal.regon}`, legal.krs && `KRS ${legal.krs}`].filter(Boolean);
  return parts.length ? parts.join(" · ") : undefined;
}

/** The name the law knows: the legal name, else the business's. */
export const legalName = (business: Business, fallback: string) => business.legal?.name ?? business.name ?? fallback;

/** A German site with its legal data has an Impressum page (/impressum), linked from the footer. */
export const hasImpressum = (site: Pick<Site, "lang" | "business">) => site.lang === "de" && Boolean(site.business.legal?.name || site.business.legal?.taxId);

export const IMPRESSUM_PATH = "/impressum";
