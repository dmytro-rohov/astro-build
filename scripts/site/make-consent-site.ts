/**
 * v3.27: the site of the consent network test (tests/e2e/consent-network.spec.ts, npm run test:consent): the demo site
 * with a YouTube embed and an OpenStreetMap map on its home page, written to .generated/consent-site.
 */
import fs from "node:fs";
import path from "node:path";

const out = path.resolve(".generated/consent-site");
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.resolve("sites/_demo"), out, { recursive: true });
const file = path.join(out, "site.json");
const site = JSON.parse(fs.readFileSync(file, "utf8"));
site.pages[0].sections.push(
  { id: "film", type: "embed", variant: "full", content: { title: "Film", frameTitle: "Film", url: "https://www.youtube.com/embed/dQw4w9WgXcQ" } },
  { id: "mapa", type: "embed", variant: "full", content: { title: "Mapa", frameTitle: "Mapa", url: "https://www.openstreetmap.org/export/embed.html?bbox=19.9,50.0,20.0,50.1" } },
);
fs.writeFileSync(file, `${JSON.stringify(site, null, 2)}\n`);
console.log(`consent site: ${out}`);
