import { expect, test } from "vitest";
import { BusinessSchema } from "../../src/site/schema/site";

// v3.33: the site's map, one embed link of a map provider (the Factory sets it).
test("business.mapEmbed takes a map provider's embed link only", () => {
  const field = BusinessSchema.shape.mapEmbed;
  expect(field.safeParse("https://www.openstreetmap.org/export/embed.html?bbox=21%2C52%2C21.1%2C52.1&marker=52.05%2C21.05").success).toBe(true);
  expect(field.safeParse("https://www.google.com/maps/embed?pb=!1m18").success).toBe(true);
  expect(field.safeParse(undefined).success).toBe(true);
  for (const wrong of ["https://www.google.com/maps/place/Ho%C5%BCa", "https://maps.app.goo.gl/abc", "https://www.youtube.com/embed/abc", "http://www.openstreetmap.org/export/embed.html", "javascript:alert(1)"]) {
    expect(field.safeParse(wrong).success, wrong).toBe(false);
  }
});
