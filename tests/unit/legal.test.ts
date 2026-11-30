import { describe, expect, test } from "vitest";
import { hasImpressum, legalLine, legalName } from "../../src/site/legal";
import { BusinessSchema } from "../../src/site/schema/site";
import { ownerNodes } from "../../src/site/structured-data";

describe("v3.15 legal data", () => {
  const legal = { name: "Brzytwa Jan Kowalski", taxId: "1234567890", regon: "123456789", krs: "0000123456" };

  test("the footer's line names the business as the law knows it, with its Polish register numbers", () => {
    expect(legalLine({ legal })).toBe("Brzytwa Jan Kowalski · NIP 1234567890 · REGON 123456789 · KRS 0000123456");
    expect(legalLine({ legal: { taxId: "PL1234567890" } })).toBe("NIP PL1234567890");
    expect(legalLine({})).toBeUndefined();
    expect(legalLine({ legal: {} })).toBeUndefined();
    expect(legalName({ name: "Brzytwa" }, "Meta")).toBe("Brzytwa");
    expect(legalName({ legal, name: "Brzytwa" }, "Meta")).toBe("Brzytwa Jan Kowalski");
  });

  test("the schema checks the numbers", () => {
    const base = { type: "HairSalon" };
    expect(BusinessSchema.safeParse({ ...base, legal }).success).toBe(true);
    expect(BusinessSchema.safeParse({ ...base, legal: { regon: "12345" } }).success).toBe(false);
    expect(BusinessSchema.safeParse({ ...base, legal: { krs: "123" } }).success).toBe(false);
    expect(BusinessSchema.safeParse({ ...base, legal: { taxId: "<script>" } }).success).toBe(false);
    expect(BusinessSchema.safeParse({ ...base, legal: { other: "x" } }).success).toBe(false);
  });

  test("only a German site with legal data has an Impressum", () => {
    expect(hasImpressum({ lang: "de", business: { type: "HairSalon", hours: [], sameAs: [], legal } } as never)).toBe(true);
    expect(hasImpressum({ lang: "pl", business: { type: "HairSalon", hours: [], sameAs: [], legal } } as never)).toBe(false);
    expect(hasImpressum({ lang: "de", business: { type: "HairSalon", hours: [], sameAs: [] } } as never)).toBe(false);
  });

  test("the structured data carry the legal name, the tax number and a VAT ID (with its country code)", () => {
    const site = (business: Record<string, unknown>) =>
      ({ lang: "pl", meta: { name: "Brzytwa", description: "Barber" }, business: { type: "HairSalon", hours: [], sameAs: [], ...business } }) as never;
    const [node] = ownerNodes({ site: site({ legal: { ...legal, taxId: "PL1234567890" } }), siteUrl: "https://brzytwa.pl" });
    expect(node).toMatchObject({ legalName: "Brzytwa Jan Kowalski", taxID: "PL1234567890", vatID: "PL1234567890" });
    const [plain] = ownerNodes({ site: site({ legal }), siteUrl: "https://brzytwa.pl" });
    expect(plain).toMatchObject({ taxID: "1234567890" });
    expect(plain).not.toHaveProperty("vatID");
  });
});
