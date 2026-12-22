/**
 * v3.27: the site of the consent network test (tests/e2e/consent-network.spec.ts, npm run test:consent): the demo site
 * with a YouTube embed and an OpenStreetMap map on its home page, written to .generated/consent-site; v3.28: and with
 * Mytko Factory Analytics, .generated/factory-analytics-site; v3.35: and with the owner's own tools (an analytics tool
 * by its source and inline code, a marketing pixel), .generated/own-tools-site.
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

// v3.28: the same site with Mytko Factory Analytics (tests/e2e/factory-analytics-network.spec.ts), its endpoint a host
// the test answers itself; v3.28.1: like a Factory site, its host uses IP addresses only on the fly.
const factoryOut = path.resolve(".generated/factory-analytics-site");
fs.rmSync(factoryOut, { recursive: true, force: true });
fs.cpSync(out, factoryOut, { recursive: true });
const factorySite = {
  ...site,
  analytics: { ...(site.analytics ?? {}), factory: { endpoint: "https://collect.example.test/api/collect", site: "consentTestSite0001", mode: "consent" } },
  privacy: { ...(site.privacy ?? {}), ipOnTheFly: true },
};
fs.writeFileSync(path.join(factoryOut, "site.json"), `${JSON.stringify(factorySite, null, 2)}\n`);
console.log(`factory analytics site: ${factoryOut}`);

// v3.35: the owner's own tools (tests/e2e/own-tools-network.spec.ts): "Plausible" by its source (a host the test answers
// itself) with its own data attribute, and inline code; "Meta Pixel" in the marketing category, inline code only.
const ownOut = path.resolve(".generated/own-tools-site");
fs.rmSync(ownOut, { recursive: true, force: true });
fs.cpSync(out, ownOut, { recursive: true });
const ownSite = {
  ...site,
  analytics: {
    ...(site.analytics ?? {}),
    own: [
      { provider: "Plausible", category: "analytics", scripts: [
        { src: "https://stats.example.test/js/script.js", attributes: { defer: "", "data-domain": "own-tools.example" } },
        { code: "window.__ownInline = (window.__ownInline || 0) + 1;" },
      ] },
      { provider: "Meta Pixel", category: "marketing", scripts: [{ code: "window.__ownPixel = true;" }] },
    ],
  },
};
fs.writeFileSync(path.join(ownOut, "site.json"), `${JSON.stringify(ownSite, null, 2)}\n`);
console.log(`own tools site: ${ownOut}`);

