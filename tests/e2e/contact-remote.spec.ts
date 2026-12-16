// v3.27.2: the form of a remote-mode site and the form service's challenge (npm run test:contact-remote: the demo in
// contact.mode "remote", scripts/site/make-remote-site.ts). The service is played by the test: it hands out a challenge
// and answers the message. Asked for at the visitor's first touch, not on load; solved (the smallest nonce whose
// SHA-256 of "<token>:<nonce>" has the difficulty's zero bits) and sent with the message; a new one after a refusal;
// none from an older service: the form goes without.
import { createHash } from "node:crypto";
import type { Page, Request } from "@playwright/test";
import { test, expect } from "./fixtures";

test.skip(!process.env.REMOTE_SITE, "runs with npm run test:contact-remote");
test.skip(({ isMobile }) => isMobile, "desktop only");

const SERVICE = "https://forms.example.com";
const DIFFICULTY = 12;
/** The demo's own text once sent (contact.form.successMessage): it wins over the service's message. */
const OWN_SUCCESS = "Thank you! We will reply within one working day.";

function zeroBits(text: string) {
  let bits = 0;
  for (const byte of createHash("sha256").update(text, "utf8").digest()) {
    if (byte !== 0) return bits + Math.clz32(byte) - 24;
    bits += 8;
  }
  return bits;
}

/** A field's value in a multipart body, undefined when it was not sent. */
const sent = (request: Request, name: string) => new RegExp(`name="${name}"\\r\\n\\r\\n([^\\r]*)\\r\\n`).exec(request.postData() ?? "")?.[1];

type Answer = { status: number; body: { success: boolean; message?: string } };

/** The form service: challenges token-1, token-2… (or an error status), and the answers to the messages in turn. */
async function formService(page: Page, { challenge = 200, answers = [] }: { challenge?: number; answers?: Answer[] } = {}) {
  const challenges: string[] = [];
  const messages: Request[] = [];
  const cors = { "Access-Control-Allow-Origin": "*" };
  await page.route(/^https:\/\/forms\.example\.com\/v1\/challenge\?/, (route) => {
    challenges.push(route.request().url());
    return challenge === 200
      ? route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ token: `token-${challenges.length}`, difficulty: DIFFICULTY }) })
      : route.fulfill({ status: challenge, headers: cors, contentType: "text/plain", body: "Not found" });
  });
  await page.route(`${SERVICE}/v1/submit`, (route) => {
    messages.push(route.request());
    const answer = answers.shift() ?? { status: 200, body: { success: true, message: "Sent by the service." } };
    return route.fulfill({ status: answer.status, headers: cors, contentType: "application/json", body: JSON.stringify(answer.body) });
  });
  return { challenges, messages };
}

async function fillIn(page: Page) {
  await page.locator("#contact-name").fill("Jan Kowalski");
  await page.locator("#contact-email").fill("jan@example.com");
  await page.locator("#contact-message").fill("Hello, this is a test message.");
  const consent = page.locator("#contact-privacy + .checkbox__control");
  await consent.evaluate((element) => element.scrollIntoView({ block: "center" }));
  await consent.click();
}

/** The proof of a message: its token, and that its nonce is the smallest one with the difficulty's zero bits. */
function expectProof(message: Request, token: string) {
  expect(sent(message, "challenge")).toBe(token);
  const nonce = Number(sent(message, "nonce"));
  expect(Number.isInteger(nonce)).toBe(true);
  expect(zeroBits(`${token}:${nonce}`)).toBeGreaterThanOrEqual(DIFFICULTY);
  for (let smaller = 0; smaller < nonce; smaller++) expect(zeroBits(`${token}:${smaller}`), `nonce ${smaller}`).toBeLessThan(DIFFICULTY);
}

test("the challenge: asked for at the first touch, solved, sent with the message; the site's own text shown", async ({ page }) => {
  const service = await formService(page);
  await page.goto("/contact");
  await page.locator("[data-consent-reject]").click();
  await expect(page.locator("form[data-contact-form]")).toHaveAttribute("data-challenge", `${SERVICE}/v1/challenge?site=remote-demo`);
  await page.waitForLoadState("networkidle");
  expect(service.challenges, "nothing on load").toEqual([]);

  await page.locator("#contact-name").focus();
  await expect.poll(() => service.challenges).toEqual([`${SERVICE}/v1/challenge?site=remote-demo`]);
  await fillIn(page);
  await page.locator('button[type="submit"]').click();

  await expect(page.locator("[data-contact-status]")).toHaveAttribute("data-state", "success");
  await expect(page.locator("[data-contact-status]")).toHaveText(OWN_SUCCESS);
  expect(service.messages).toHaveLength(1);
  expectProof(service.messages[0], "token-1");
  expect(sent(service.messages[0], "siteId")).toBe("remote-demo");
  // Used up: the next message gets its own token at the next touch, not at once (the status line has the focus now).
  await page.waitForTimeout(500);
  expect(service.challenges).toHaveLength(1);
  await page.locator("#contact-name").focus();
  await expect.poll(() => service.challenges).toHaveLength(2);
});

test.describe("refusals", () => {
  // The service answers 400 (the refusal) and 404 (no challenge) on purpose. One pattern: a list of two would be read
  // as a fixture's value and its options.
  test.use({ allowedErrors: [/status of (400|404)/] });

  test("refused (the check, too early): a new token is fetched and solved at once, the next send takes it", async ({ page }) => {
    const refusal = "Nie udało się sprawdzić formularza. Spróbuj wysłać jeszcze raz za chwilę.";
    const service = await formService(page, { answers: [{ status: 400, body: { success: false, message: refusal } }] });
    await page.goto("/contact");
    await page.locator("[data-consent-reject]").click();
    await fillIn(page);
    // Sent at once: the send waits for the challenge.
    await page.locator('button[type="submit"]').click();

    await expect(page.locator("[data-contact-status]")).toHaveText(refusal);
    await expect(page.locator("[data-contact-status]")).toHaveAttribute("data-state", "error");
    expectProof(service.messages[0], "token-1");
    // Without another touch.
    await expect.poll(() => service.challenges).toHaveLength(2);

    await page.locator('button[type="submit"]').click();
    await expect(page.locator("[data-contact-status]")).toHaveText(OWN_SUCCESS);
    expect(service.messages).toHaveLength(2);
    expectProof(service.messages[1], "token-2");
  });

  test("no challenge (an older service): the form is sent without one", async ({ page }) => {
    const service = await formService(page, { challenge: 404 });
    await page.goto("/contact");
    await page.locator("[data-consent-reject]").click();
    await fillIn(page);
    await page.locator('button[type="submit"]').click();

    await expect(page.locator("[data-contact-status]")).toHaveText(OWN_SUCCESS);
    expect(service.challenges).toHaveLength(1);
    expect(sent(service.messages[0], "challenge")).toBeUndefined();
    expect(sent(service.messages[0], "nonce")).toBeUndefined();
    expect(sent(service.messages[0], "email")).toBe("jan@example.com");
  });
});
