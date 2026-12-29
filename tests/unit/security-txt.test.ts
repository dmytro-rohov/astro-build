/** v3.37: /.well-known/security.txt (src/site/security-txt.ts): whose address it names, its dates and when there is none. */
import { describe, expect, test } from "vitest";
import { SiteSchema } from "../../src/site/schema/site";
import { securityContact, securityTxt } from "../../src/site/security-txt";
import { demoSite } from "./helpers";

const site = (securityContact?: string, email?: string) => ({ lang: "pl" as const, meta: { securityContact }, business: { email } });
const now = new Date("2026-12-29T15:30:00Z");
const origin = new URL("https://zaklad.example");

describe("who takes the report", () => {
  test("whoever runs the site, else the business's public e-mail, else nobody", () => {
    expect(securityContact(site("security@agency.example", "salon@example.com"))).toBe("mailto:security@agency.example");
    expect(securityContact(site("https://agency.example/security", "salon@example.com"))).toBe("https://agency.example/security");
    expect(securityContact(site(undefined, "salon@example.com"))).toBe("mailto:salon@example.com");
    expect(securityContact(site())).toBeUndefined();
  });

  test("site.json takes an e-mail address or an https page, nothing else", () => {
    const issues = (value: unknown) => {
      const json = demoSite();
      json.meta.securityContact = value;
      return SiteSchema.safeParse(json).error?.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`) ?? [];
    };
    for (const value of [undefined, "security@agency.example", "https://agency.example/security"]) expect(issues(value), String(value)).toEqual([]);
    for (const value of ["agency", "http://agency.example", "mailto:a@agency.example", "a@agency.example\nContact: x", ""]) {
      expect(issues(value), value).toEqual(["meta.securityContact: An e-mail address or an https:// URL."]);
    }
  });
});

describe("the file", () => {
  test("the owner's: the address, less than a year of validity, the site's language and its own https address", () => {
    expect(securityTxt(site(undefined, "salon@example.com"), origin, now)).toBe(
      "Contact: mailto:salon@example.com\nExpires: 2027-12-24T00:00:00Z\nPreferred-Languages: pl\nCanonical: https://zaklad.example/.well-known/security.txt\n",
    );
  });

  test("whoever runs the site reads more than the site's language; no Canonical without https", () => {
    expect(securityTxt(site("security@agency.example", "salon@example.com"), new URL("http://localhost:4321"), now)).toBe(
      "Contact: mailto:security@agency.example\nExpires: 2027-12-24T00:00:00Z\n",
    );
  });

  test("every build renews the date", () => {
    const expires = Date.parse(/^Expires: (.+)$/m.exec(securityTxt(site(undefined, "salon@example.com"), origin))![1]);
    const days = (expires - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(350);
    expect(days).toBeLessThan(365);
  });
});
