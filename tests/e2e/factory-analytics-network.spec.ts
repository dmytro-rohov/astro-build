// v3.28 Mytko Factory Analytics, checked on the network (npm run test:consent, the factory analytics site): nothing is
// sent and nothing is kept before the visitor allows analytics; after "accept" a page view starts the session and clicks
// follow (coarse: never a number or an address); after "reject" nothing more is sent and the tab's session id is gone.
// v3.28.1: the reviewed texts in the banner and on the privacy page.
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
  // v3.28.1: the analytics category's text names the collector plainly (the sentence says what it is), like the scope.
  await expect(page.locator("[data-consent-choices]")).toContainText("Visit statistics (Mytko Factory) help us understand how the website is used.");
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

test("one visit: home, contact, blog, back, reload are five page views of one session, one start", async ({ page }) => {
  const net = await watch(page);
  await page.goto("/");
  await page.locator("[data-consent-accept]").click();
  await expect.poll(() => net.events().filter((event) => event.t === "page_view").length, { timeout: 5000 }).toBe(1);
  for (const path of ["/contact", "/blog"]) await page.goto(path);
  await page.goBack();
  await page.reload();
  await expect.poll(() => net.events().filter((event) => event.t === "page_view").length, { timeout: 8000 }).toBe(5);
  const views = net.events().filter((event) => event.t === "page_view");
  expect(views.map((event) => event.p)).toEqual(["/", "/contact", "/blog", "/contact", "/contact"]);
  expect(views.filter((event) => event.n === 1)).toHaveLength(1);
  expect(new Set(net.bodies.map((body) => body.sid)).size).toBe(1);
});

test("the privacy page (v3.28.1): the reviewed paragraph and the IP address only on the fly, no server logs", async ({ page }) => {
  await page.goto("/privacy");
  const main = page.locator("main");
  await expect(main).toContainText("Art. 399 of the Polish Electronic Communications Law");
  await expect(main).toContainText("We keep detailed records for 180 days");
  await expect(main).toContainText("processes your IP address only on the fly");
  await expect(main).not.toContainText("Our hosting provider also records technical data");
});

test.describe("the collector's endpoint down", () => {
  // The browser logs the refused connection itself; that line is the only one allowed (no script error, no CSP report).
  test.use({ allowedErrors: [/Failed to load resource: net::ERR_CONNECTION_REFUSED/] });
  test("the site works as before, nothing breaks on the page", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
  await page.route(COLLECT, (route) => route.abort("connectionrefused"));
  await page.route(EMBEDS, (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>embed</title>" }));
  await page.goto("/");
  await page.locator("[data-consent-accept]").click();
  await page.goto("/contact");
  await expect(page.locator("main")).toBeVisible();
  await expect(page.locator("form").first()).toBeVisible();
  await page.waitForTimeout(2500);
  expect(errors).toEqual([]);
});
});
