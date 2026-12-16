/**
 * v3.27.2: the site of the remote form test (tests/e2e/contact-remote.spec.ts, npm run test:contact-remote): the demo
 * site in contact.mode "remote" with the challenge asked for (contact.challenge; its form kept), posting to a form
 * service the test plays, written to
 * .generated/remote-site.
 */
import fs from "node:fs";
import path from "node:path";

const out = path.resolve(".generated/remote-site");
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.resolve("sites/_demo"), out, { recursive: true });
const file = path.join(out, "site.json");
const site = JSON.parse(fs.readFileSync(file, "utf8"));
site.siteId = "remote-demo";
site.contact = { mode: "remote", endpoint: "https://forms.example.com/v1/submit", challenge: true, ...(site.contact?.form ? { form: site.contact.form } : {}) };
fs.writeFileSync(file, `${JSON.stringify(site, null, 2)}\n`);
console.log(`remote site: ${out}`);
