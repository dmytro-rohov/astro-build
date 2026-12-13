// v3.28 Mytko Factory Analytics, checked on the network (npm run test:consent, the factory analytics site): nothing is
// sent and nothing is kept before the visitor allows analytics; after "accept" a page view starts the session and clicks
// follow (coarse: never a number or an address); after "reject" nothing more is sent and the tab's session id is gone.
import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";

test.skip(!process.env.FACTORY_SITE, "runs with npm run test:consent");

const COLLECT = /collect\.example\.test\/api\/collect/;
const EMBEDS = /youtube-nocookie\.com|youtube\.com|openstreetmap\.org/;

/**
 * The collector's requests (their bodies); the collector's host and the embeds answer here. The collector skips
 * automated browsers (navigator.webdriver), so the page is told it is not one.
 */
async function watch(page: Page) {
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
  const bodies: { v: number; s: string; sid: string; e: { t: string; p: string; n?: number; x?: string }[] }[] = [];
  page.on("request", (request) => { if (COLLECT.test(request.url())) bodies.push(JSON.parse(request.postData() ?? "{}")); });
  await page.route(COLLECT, (route) => route.fulfill({ status: 204 }));
  await page.route(EMBEDS, (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>embed</title>" }));
  return { bodies, events: () => bodies.flatMap((body) => body.e) };
}
const session = (page: Page) => page.evaluate(() => sessionStorage.getItem("mf-session"));

test("before a decision: the banner asks about Mytko Factory, nothing is sent, nothing is kept", async ({ page }) => {
  const net = await watch(page);
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await expect(page.locator("[data-cookie-consent]")).toBeVisible();
  await expect(page.locator("[data-cookie-consent]")).toHaveAttribute("data-consent-scope", /analytics:Mytko Factory/);
  await page.locator("[data-embed-load]").first().click();
  await page.waitForTimeout(2500);
  expect(net.bodies).toEqual([]);
  expect(await session(page)).toBeNull();
});

test("after accepting: a page view that starts the session, a started video; after rejecting: nothing more", async ({ page }) => {
  const net = await watch(page);
  await page.goto("/");
  await page.locator("[data-consent-accept]").click();
  await expect.poll(() => net.events().filter((event) => event.t === "page_view").length, { timeout: 5000 }).toBe(1);
  const [first] = net.events();
  expect(first).toMatchObject({ t: "page_view", p: "/", n: 1 });
  expect(net.bodies[0].s).toBe("consentTestSite0001");
  expect(await session(page)).not.toBeNull();

  // "Accept all" allowed the embeds too: they load by themselves, which is no video started by the visitor.
  await expect(page.locator("[data-embed] iframe").first()).toBeAttached();
  await page.waitForTimeout(2000);
  expect(net.events().some((event) => event.t === "video_play")).toBe(false);
  // A video the visitor starts with its click (EmbedFrame's event) and a phone link are counted, coarse.
  await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent("site:embed-load", { detail: { kind: "video", provider: "YouTube", byClick: true } }));
    const phone = Object.assign(document.createElement("a"), { href: "tel:+48123456789", textContent: "Zadzwoń" });
    phone.addEventListener("click", (event) => event.preventDefault());
    document.body.append(phone);
    phone.click();
  });
  await expect.poll(() => net.events().filter((event) => ["video_play", "click_phone"].includes(event.t)).map((event) => `${event.t}:${event.x ?? ""}`).sort(), { timeout: 5000 }).toEqual(["click_phone:", "video_play:youtube"]);
  expect(JSON.stringify(net.bodies)).not.toContain("123456789");

  // The next page of the same tab: the same session, no new start.
  await page.goto("/");
  await expect.poll(() => net.events().filter((event) => event.t === "page_view").length, { timeout: 5000 }).toBe(2);
  expect(net.events().filter((event) => event.t === "page_view")[1].n).toBeUndefined();
  expect(new Set(net.bodies.map((body) => body.sid)).size).toBe(1);

  // Withdrawn in the settings: nothing more, the session id forgotten.
  await page.locator("footer [data-cookie-settings]").click();
  await Promise.all([page.waitForEvent("load"), page.locator("[data-consent-reject]").click()]);
  const sent = net.bodies.length;
  await page.goto("/");
  await page.waitForTimeout(2500);
  expect(net.bodies.length).toBe(sent);
  expect(await session(page)).toBeNull();
});
