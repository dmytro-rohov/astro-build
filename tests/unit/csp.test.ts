import { expect, test } from "vitest";
import { cspForSite, embedOrigins } from "../../src/site/csp";
import { siteEmbedUrls } from "../../src/site/embeds";

const local = { contact: { mode: "local" as const }, pages: [] };

test("no Google hosts without analytics", () => {
  const csp = cspForSite(local, "");
  expect(csp.directives.join(";")).not.toContain("google");
  expect(csp.scriptResources).toEqual(["'self'"]);
  expect(csp.directives).toContain("frame-src 'none'");
});

test("Google Analytics hosts when analytics is configured", () => {
  const csp = cspForSite(local, "G-ABC123");
  expect(csp.scriptResources).toContain("https://www.googletagmanager.com");
  expect(csp.directives.find((directive) => directive.startsWith("connect-src"))).toContain("https://*.google-analytics.com");
});

test("remote contact mode allows the form service origin only", () => {
  const csp = cspForSite({ contact: { mode: "remote", endpoint: "https://forms.mytko.dev/api/v1/submit" }, pages: [] }, "");
  expect(csp.directives).toContain("form-action 'self' https://forms.mytko.dev");
  expect(csp.directives.find((directive) => directive.startsWith("connect-src"))).toBe("connect-src 'self' https://forms.mytko.dev");
});

test("frames are allowed only for the providers of the site's embeds", () => {
  const embed = (url: string) => ({ type: "embed", content: { url } });
  const site = { ...local, pages: [{ sections: [embed("https://www.youtube.com/embed/abc123"), embed("https://calendly.com/studio/30min")] }] } as never;

  expect(embedOrigins(site)).toEqual(["https://calendly.com", "https://www.youtube-nocookie.com"]);
  expect(cspForSite(site, "").directives).toContain("frame-src https://calendly.com https://www.youtube-nocookie.com");
});

test("the hours-location map variant allows its map provider; other variants keep the link unloaded", () => {
  const osm = "https://www.openstreetmap.org/export/embed.html?bbox=19.93%2C50.06%2C19.94%2C50.07&layer=mapnik";
  const hours = (variant: string) => ({ type: "hours-location", variant, content: { mapEmbed: osm } });
  const site = (variant: string) => ({ ...local, pages: [{ sections: [hours(variant)] }] }) as never;

  expect(siteEmbedUrls(site("map"))).toEqual([osm]);
  expect(cspForSite(site("map"), "").directives).toContain("frame-src https://www.openstreetmap.org");
  expect(cspForSite(site("card"), "").directives).toContain("frame-src 'none'");
});

test("the contact map is framed only in the map variant", () => {
  const mapUrl = "https://www.openstreetmap.org/export/embed.html?bbox=19.93%2C50.05%2C19.95%2C50.07";
  const contact = (variant: string) => ({ type: "contact", variant, content: { mapUrl } });
  const site = (variant: string) => ({ ...local, pages: [{ sections: [contact(variant)] }] }) as never;

  expect(embedOrigins(site("map"))).toEqual(["https://www.openstreetmap.org"]);
  expect(cspForSite(site("form-split"), "").directives).toContain("frame-src 'none'");
});

test("v3.19: a preview build for the editor may frame the editor (its panel beside the preview in a tab)", () => {
  expect(cspForSite(local, "", "https://factory.mytko.dev").directives).toContain("frame-src https://factory.mytko.dev");
  const video = { ...local, pages: [{ sections: [{ type: "embed", content: { url: "https://www.youtube.com/embed/abc123" } }] }] } as never;
  expect(cspForSite(video, "", "https://factory.mytko.dev").directives).toContain("frame-src https://www.youtube-nocookie.com https://factory.mytko.dev");
  expect(cspForSite(local, "").directives).toContain("frame-src 'none'");
});

test("v3.33: the site's map (business.mapEmbed) is framed where a location section shows it", () => {
  const osm = "https://www.openstreetmap.org/export/embed.html?bbox=21.0%2C52.22%2C21.02%2C52.23&layer=mapnik&marker=52.225%2C21.01";
  const own = "https://www.google.com/maps/embed?pb=!1m18!1m12";
  const address = { street: "Hoża 51", postalCode: "00-681", city: "Warszawa" };
  const site = (section: object, business: object = { mapEmbed: osm, address }) => ({ ...local, business, pages: [{ sections: [section] }] }) as never;
  const hours = (variant: string, content: object = {}) => ({ type: "hours-location", variant, content });
  for (const variant of ["card", "today", "week-strip", "map"]) expect(siteEmbedUrls(site(hours(variant))), variant).toEqual([osm]);
  for (const variant of ["compact", "image-side"]) expect(siteEmbedUrls(site(hours(variant))), variant).toEqual([]);
  expect(siteEmbedUrls(site({ type: "contact", variant: "map", content: {} }))).toEqual([osm]);
  expect(siteEmbedUrls(site({ type: "contact", variant: "form-split", content: {} }))).toEqual([]);
  // A section's own map first; without an address nothing is shown under the other variants.
  expect(siteEmbedUrls(site(hours("map", { mapEmbed: own })))).toEqual([own]);
  expect(siteEmbedUrls(site(hours("card"), { mapEmbed: osm }))).toEqual([]);
  expect(cspForSite(site(hours("week-strip")), "").directives).toContain("frame-src https://www.openstreetmap.org");
});

