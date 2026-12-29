/**
 * v3.6: the editor preview bridge (src/components/EditorBridge.astro).
 * With PREVIEW_EDITOR_ORIGIN (npm run test:bridge, http://localhost:<port>) the demo site is loaded
 * in an iframe of a tiny editor page served on that origin, next to a frame of another origin whose
 * messages must be ignored. Without it (the normal e2e run) the build must have no bridge at all, and v3.28.4 no
 * comment but the Factory signature (tests/e2e/shipped.ts).
 */
import http from "node:http";
import type { Frame, Page } from "@playwright/test";
import { test, expect, PAGES } from "./fixtures";
import { shippedComments, shippedFiles, htmlComments, isSignature } from "./shipped";
import { buttonsCssSheet } from "../../src/design-system/theme/buttons-css";

const editorOrigin = process.env.PREVIEW_EDITOR_ORIGIN ?? "";
// The editor page server under another host name: another origin.
const intruderUrl = editorOrigin ? Object.assign(new URL("/intruder", editorOrigin), { hostname: "127.0.0.1" }).href : "";

type Received = { origin: string; data: { type?: string; [key: string]: unknown } };
type Section = { id: string; type: string; variant: string; title: string | null };

declare global {
  interface Window {
    received: Received[];
  }
}

// v3.27.1 `tall`: room above and below the frame, so the editor's page itself can scroll (it must not, when the preview does).
const editorPage = (siteUrl: string, tall = false) => `<!doctype html>
<html lang="en">
<title>Editor</title>
<link rel="icon" href="data:,">
<script>
  window.received = [];
  addEventListener("message", (event) => received.push({ origin: event.origin, data: event.data }));
</script>
${tall ? '<div style="height: 400px"></div>' : ""}
<iframe id="preview" title="Preview" src="${siteUrl}" width="1200" height="600"></iframe>
<iframe id="intruder" title="Intruder" src="${intruderUrl}" width="100" height="100"></iframe>
${tall ? '<div style="height: 3000px"></div>' : ""}
</html>`;

const intruderPage = `<!doctype html><html lang="en"><title>Intruder</title><link rel="icon" href="data:,"></html>`;

/**
 * The preview in its own tab (v3.19): the editor's pages its bridge frames under a preview host, the check that lets
 * the visitor edit and a panel page that does nothing.
 */
const tabLabel = "demo-a";
const tabPage = (url: string) => url.endsWith("/dostep")
  ? `<!doctype html><html lang="en"><title>Access</title><link rel="icon" href="data:,"><script>parent.postMessage({ type: "factory:access", edit: true }, "*");</script></html>`
  : `<!doctype html><html lang="en"><title>Panel</title><link rel="icon" href="data:,"><p>Panel</p></html>`;

/** Messages of one type the editor page has received. */
const received = (page: Page, type: string) => page.evaluate((type) => window.received.filter((message) => message.data?.type === type), type);

/** Posts a message from the editor page to the preview. */
const send = (page: Page, message: object, siteOrigin: string) =>
  page.evaluate(([message, siteOrigin]) => document.querySelector<HTMLIFrameElement>("#preview")?.contentWindow?.postMessage(message, siteOrigin), [message, siteOrigin] as const);

const sectionIds = (frame: Frame) => frame.locator("main > [data-section-type]").evaluateAll((sections) => sections.map((section) => section.id));

test.describe("editor bridge", () => {
  test.skip(!editorOrigin, "set PREVIEW_EDITOR_ORIGIN (npm run test:bridge)");
  // One editor page server on the editor's port: the tests run one after another, on desktop.
  test.skip(({ isMobile }) => isMobile, "desktop only");
  test.describe.configure({ mode: "default" });

  let editor: http.Server;
  let siteOrigin = "";
  let preview: Frame;
  let sections: Section[] = [];

  // A real local server: Chrome does not let a page Playwright fulfils frame a localhost site.
  test.beforeAll(async ({ baseURL }) => {
    siteOrigin = new URL(baseURL!).origin;
    editor = http.createServer((request, response) => {
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      const url = request.url ?? "/";
      // v3.27.2 /form: the editor with the site's contact page in its frame.
      response.end(url === "/intruder" ? intruderPage : url.startsWith(`/edycja/${tabLabel}`) ? tabPage(url) : editorPage(`${siteOrigin}${url === "/form" ? "/contact" : "/"}`, url === "/tall"));
    });
    await new Promise<void>((resolve) => editor.listen(Number(new URL(editorOrigin).port), "127.0.0.1", resolve));
  });

  test.afterAll(() => {
    editor.closeAllConnections();
    editor.close();
  });

  test.beforeEach(async ({ page }) => {
    await page.goto(`${editorOrigin}/`);

    await expect.poll(() => received(page, "factory:ready")).toHaveLength(1);
    const [ready] = await received(page, "factory:ready");
    expect(ready.origin).toBe(siteOrigin);
    sections = ready.data.sections as Section[];
    preview = page.frame({ url: `${siteOrigin}/` })!;
  });

  test("ready: the page and its sections in DOM order", async () => {
    const expected = await preview.locator("main > [data-section-type]").evaluateAll((elements) =>
      elements.map((element) => ({ id: element.id, type: element.dataset.sectionType, variant: element.dataset.sectionVariant })),
    );

    expect(expected.length).toBeGreaterThan(2);
    expect(sections.map(({ id, type, variant }) => ({ id, type, variant }))).toEqual(expected);
    expect(sections[0].title).toBe((await preview.locator("h1").textContent())?.replace(/\s+/g, " ").trim());
  });

  test("layout: reorders and hides sections without a reload, the first one stays first", async ({ page }) => {
    const [first, second, third, ...others] = sections.map((section) => section.id);
    const last = others.at(-1)!;

    await send(page, { type: "factory:layout", order: [last, first, second], hidden: [second] }, siteOrigin);
    await expect.poll(() => received(page, "factory:layout-applied")).toHaveLength(1);

    expect(await sectionIds(preview)).toEqual([first, last, second, third, ...others.slice(0, -1)]);
    await expect(preview.locator(`#${second}`)).toBeHidden();
    await expect(preview.locator(`#${third}`)).toBeVisible();

    await send(page, { type: "factory:layout", order: [], hidden: [] }, siteOrigin);
    await expect.poll(() => received(page, "factory:layout-applied")).toHaveLength(2);
    await expect(preview.locator(`#${second}`)).toBeVisible();
    expect(await received(page, "factory:ready"), "no reload").toHaveLength(1);
  });

  test("focus: scrolls to the section and outlines it until cleared", async ({ page }) => {
    const target = preview.locator(`#${sections.at(-1)!.id}`);

    await send(page, { type: "factory:focus", id: sections.at(-1)!.id }, siteOrigin);
    await expect(target).toHaveClass(/\bis-editor-focus\b/);
    await expect(target).toBeInViewport();
    expect(await preview.evaluate(() => window.scrollY)).toBeGreaterThan(0);

    await send(page, { type: "factory:focus", id: sections[1].id }, siteOrigin);
    await expect(preview.locator(`#${sections[1].id}`)).toHaveClass(/\bis-editor-focus\b/);
    await expect(target).not.toHaveClass(/\bis-editor-focus\b/);

    await send(page, { type: "factory:focus", id: null }, siteOrigin);
    await expect(preview.locator(".is-editor-focus")).toHaveCount(0);
  });

  test("select: a click selects its section; v3.28.2: a link to another page of the site opens it, a double click does not", async ({ page, baseURL }) => {
    // The cookie banner (a button outside the sections) works as usual and selects nothing.
    await preview.locator("[data-consent-reject]").click();
    await expect(preview.locator("[data-cookie-consent]")).toBeHidden();
    // Plain text inside a section.
    await preview.locator(`#${sections[1].id} h2`).first().click();
    await expect.poll(async () => (await received(page, "factory:select")).map((message) => message.data)).toEqual([
      { type: "factory:select", id: sections[1].id },
    ]);

    // A link within the page works as usual (the header's: it scrolls, selects nothing).
    await preview.locator('header a[href^="/#"]:visible').first().click();
    await expect.poll(() => preview.url()).toMatch(/\/#.+$/);
    expect(await received(page, "factory:select")).toHaveLength(1);

    // A double click on a link to another page (its words, when the editor sent them): no page change.
    await preview.locator('header a[href="/contact"]:visible').first().dblclick();
    await page.waitForTimeout(600);
    expect(new URL(preview.url()).pathname).toBe("/");
    expect(await received(page, "factory:ready"), "no navigation").toHaveLength(1);

    // One click on a post's link inside a section: that page opens in the frame and says ready from there.
    const link = preview.locator('main > [data-section-type] a[href^="/blog/"]:not(.button)').first();
    const target = await link.getAttribute("href");
    await link.click();
    await expect.poll(() => new URL(preview.url()).pathname).toBe(target);
    await expect.poll(async () => (await received(page, "factory:ready")).map((message) => message.data.page)).toEqual(["/", target]);
    expect(baseURL).toBeTruthy();
  });

  test("buttons (v3.11): a click reports the kind and does nothing else, a kind is highlighted, a style shows live", async ({ page, baseURL }) => {
    await preview.locator("[data-consent-reject]").click();
    expect(await received(page, "factory:ready").then(([ready]) => ready.data.features)).toEqual([
      "buttons", "images", "text", "inline-text", "inline-rich", "inline-marks", "inline-layout", "marks-all", "inline-live", "custom-css", "buttons-scroll", "contact-form",
      "section-place", "icons", "map", "preloader",
    ]);
    const cta = preview.locator('main > [data-section-type] a.button--primary[href="/contact"]').first();
    const ctaSection = await cta.evaluate((element) => element.closest("[data-section-type]")!.id);
    await cta.click();
    await preview.locator("main a.button--ghost").first().click();

    // v3.29: a button of the content says its own action too (the editor's settings of that button: its icon).
    await expect.poll(async () => (await received(page, "factory:button")).map((message) => message.data)).toEqual([
      { type: "factory:button", kind: "primary", section: ctaSection, part: ctaSection, path: "primaryAction", icon: null },
      expect.objectContaining({ type: "factory:button", kind: "ghost", section: expect.any(String) }),
    ]);
    expect(await received(page, "factory:select"), "a button selects no section").toHaveLength(0);
    expect(preview.url(), "a button does not navigate").toBe(`${baseURL}/`);
    await expect(preview.locator("html")).toHaveAttribute("data-editor-buttons", "ghost");

    await send(page, { type: "factory:focus-buttons", kind: "secondary" }, siteOrigin);
    await expect(preview.locator("html")).toHaveAttribute("data-editor-buttons", "secondary");
    await send(page, { type: "factory:focus-buttons", kind: null }, siteOrigin);
    await expect(preview.locator("html")).not.toHaveAttribute("data-editor-buttons");

    // The colors a button shows (custom properties, not the transition of its background).
    const shown = () => cta.evaluate((element) => getComputedStyle(element).getPropertyValue("--button-current-bg").trim());
    await send(page, { type: "factory:button-style", styles: { primary: { background: "#123456", radius: "pill" } } }, siteOrigin);
    await expect.poll(async () => (await received(page, "factory:button-style-applied")).length).toBe(1);
    await expect.poll(shown).toBe("#123456");
    // Text that would be CSS never reaches the page.
    await send(page, { type: "factory:button-style", styles: { primary: { background: "red;} body { display: none" } } }, siteOrigin);
    await expect.poll(async () => (await received(page, "factory:button-style-applied")).length).toBe(2);
    expect(await preview.locator("body").evaluate((body) => getComputedStyle(body).display)).not.toBe("none");
    // null: back to the built style.
    await send(page, { type: "factory:button-style", styles: null }, siteOrigin);
    await expect.poll(async () => (await received(page, "factory:button-style-applied")).length).toBe(3);
    await expect.poll(shown).not.toBe("#123456");
  });

  test("scrolling (v3.27.1): a kind's first button in the middle of the frame, pulsing for a moment; the editor's page never moves", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`${editorOrigin}/tall`);
    await expect.poll(() => received(page, "factory:ready")).toHaveLength(1);
    const frame = page.frame({ url: `${siteOrigin}/` })!;
    const editorScroll = () => page.evaluate(() => window.scrollY);

    // A kind whose first button that shows is below the frame's first screen (not in the sticky header).
    const kind = await frame.evaluate(() =>
      ["ghost", "secondary", "primary"].find((name) => {
        const first = [...document.querySelectorAll(`.button--${name}`)].find((element) => element.getClientRects().length > 0 && getComputedStyle(element).visibility === "visible");
        return first && first.getBoundingClientRect().top > document.documentElement.clientHeight;
      }),
    );
    expect(kind, "a kind with its first button below the first screen").toBeTruthy();

    await send(page, { type: "factory:focus-buttons", kind, scroll: true }, siteOrigin);
    const pulsing = frame.locator(".is-editor-button-pulse");
    await expect(pulsing).toHaveCount(1);
    await expect(frame.locator("html")).toHaveAttribute("data-editor-buttons", kind!);
    // The first button of the kind the page shows, in the middle of the frame's window.
    expect(await pulsing.evaluate((element, name) => {
      const shown = [...document.querySelectorAll(`.button--${name}`)].filter((button) => button.getClientRects().length > 0 && getComputedStyle(button).visibility === "visible");
      return shown[0] === element;
    }, kind)).toBe(true);
    const placed = await pulsing.evaluate((element) => {
      const box = element.getBoundingClientRect();
      const root = document.documentElement;
      return { middle: box.top + box.height / 2, height: root.clientHeight, scrolled: window.scrollY, end: root.scrollHeight - root.clientHeight };
    });
    expect(placed.scrolled).toBeGreaterThan(0);
    // In the middle, unless the page ends first.
    expect(Math.abs(placed.middle - placed.height / 2) < 2 || Math.abs(placed.scrolled - placed.end) < 2, JSON.stringify(placed)).toBe(true);
    expect(await editorScroll(), "the editor's page stays").toBe(0);
    // For a moment only.
    await expect(pulsing).toHaveCount(0, { timeout: 4000 });

    // A section in focus: the frame scrolls, under the sticky header, the editor's page does not (scrollIntoView moved it).
    const last = sections.at(-1)!.id;
    await send(page, { type: "factory:focus", id: last }, siteOrigin);
    await expect(frame.locator(`#${last}`)).toHaveClass(/\bis-editor-focus\b/);
    await expect(frame.locator(`#${last}`)).toBeInViewport();
    expect(await editorScroll(), "the editor's page stays").toBe(0);

    // With motion too (a smooth scroll): the editor's page stays where it is.
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await send(page, { type: "factory:focus", id: sections[1].id }, siteOrigin);
    await send(page, { type: "factory:focus-buttons", kind, scroll: true }, siteOrigin);
    await expect(frame.locator(".is-editor-button-pulse")).toHaveCount(1);
    await page.waitForTimeout(1200);
    expect(await editorScroll(), "the editor's page stays").toBe(0);
    // Without scroll: only the highlight, the frame stays where it is.
    const at = await frame.evaluate(() => window.scrollY);
    await send(page, { type: "factory:focus-buttons", kind: "primary" }, siteOrigin);
    await expect(frame.locator("html")).toHaveAttribute("data-editor-buttons", "primary");
    expect(await frame.evaluate(() => window.scrollY)).toBe(at);
  });

  test("contact form (v3.27.2): the editor's form shown live, the form's own check follows it, off hides it, the preview scrolls to it", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`${editorOrigin}/form`);
    await expect.poll(() => received(page, "factory:ready")).toHaveLength(1);
    const [ready] = await received(page, "factory:ready");
    expect(ready.data.page).toBe("/contact");
    expect(ready.data.features).toContain("contact-form");
    const frame = page.frame({ url: `${siteOrigin}/contact` })!;
    await frame.locator("[data-consent-reject]").click();
    const form = frame.locator("form[data-contact-form]");
    const applied = () => received(page, "factory:contact-form-applied");
    const posts: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST") posts.push(request.url());
    });

    // The fields in order: the control's id, the label's words (its mark apart), the box's width.
    const shown = () => form.locator(".contact-form__fields > .form-field:has(input, select, textarea)").evaluateAll((boxes) => boxes.flatMap((box) => {
      const control = box.querySelector("input, select, textarea");
      if (!control || control.id === "contact-privacy") return [];
      const words = box.querySelector(".checkbox__label, label.label");
      return [{ id: control.id, label: words?.firstChild?.textContent ?? "", half: box.classList.contains("contact-form__field--half") }];
    }));
    // A preview build holds the templates: one field of each type, every icon.
    await expect(form.locator("template[data-field-prototype]")).toHaveCount(8);
    expect(await form.locator("template[data-icon-prototype]").count()).toBeGreaterThan(100);
    expect((await shown()).map((field) => field.id)).toEqual(["contact-name", "contact-email", "contact-subject", "contact-message"]);

    const name = { id: "name", type: "text", label: "Your name", required: true, width: "half" };
    const phone = { id: "phone", type: "tel", label: "Phone number", required: true, width: "half", icon: "phone", placeholder: "600 100 200", hint: "We call back within a day." };
    const service = { id: "service", type: "select", label: "Service", required: true, options: ["Bouquet", "Wedding"] };
    const callback = { id: "callback", type: "checkbox", label: "Please call me back" };
    await send(page, { type: "factory:contact-form", form: { fields: [name, phone, service, callback], submitLabel: "Ask for a quote", successMessage: "Thanks, talk soon." } }, siteOrigin);
    await expect.poll(applied).toHaveLength(1);
    expect((await applied())[0].data).toEqual({ type: "factory:contact-form-applied", forms: 1 });

    // Fields added and removed, each with its label, mark, width, placeholder, hint, icon, options, as the build draws them.
    expect(await shown()).toEqual([
      { id: "contact-name", label: "Your name", half: true },
      { id: "contact-phone", label: "Phone number", half: true },
      { id: "contact-service", label: "Service", half: false },
      { id: "contact-callback", label: "Please call me back", half: false },
    ]);
    const tel = form.locator("#contact-phone");
    await expect(tel).toHaveAttribute("type", "tel");
    await expect(tel).toHaveAttribute("placeholder", "600 100 200");
    await expect(tel).toHaveAttribute("autocomplete", "tel");
    await expect(tel).toHaveAttribute("maxlength", "30");
    await expect(tel).toHaveAttribute("aria-describedby", "contact-phone-hint contact-phone-error");
    await expect(tel).toHaveAccessibleName("Phone number");
    await expect(tel).toHaveAccessibleDescription("We call back within a day.");
    await expect(form.locator("#contact-phone-hint")).toHaveText("We call back within a day.");
    await expect(form.locator('#contact-phone-error[data-error-for="phone"]')).toHaveCount(1);
    await expect(form.locator('label[for="contact-phone"] .label__required[aria-hidden="true"]')).toHaveText("*");
    await expect(form.locator(".contact-form__control--icon:has(#contact-phone) > svg.contact-form__icon path").first()).toBeAttached();
    await expect(form.locator("#contact-name")).toHaveAttribute("autocomplete", "name");
    await expect(form.locator("#contact-name")).toHaveAttribute("aria-describedby", "contact-name-error");
    await expect(form.locator("#contact-name-hint")).toHaveCount(0);
    expect(await form.locator("#contact-service option").allTextContents()).toEqual(["Choose…", "Bouquet", "Wedding"]);
    await expect(form.locator("#contact-callback")).not.toHaveAttribute("required");
    await expect(form.locator(".form-field:has(#contact-callback) .contact-form__required")).toHaveCount(0);
    await expect(form.locator("#contact-email, #contact-message")).toHaveCount(0);
    await expect(form.locator(".contact-form__submit")).toHaveText("Ask for a quote");
    await expect(form).toHaveAttribute("data-msg-success", "Thanks, talk soon.");
    await expect(form).toHaveAttribute("data-own-success", "");

    // The form's own check reads the new fields (and their messages) when it is sent; nothing is posted.
    await form.evaluate((element: HTMLFormElement) => element.requestSubmit());
    await expect(form.locator('[data-error-for="phone"]')).toHaveText("Phone number: this field is required.");
    await expect(form.locator('[data-error-for="service"]')).toHaveText("Service: this field is required.");
    await expect(form.locator("#contact-name")).toBeFocused();
    await form.locator("#contact-phone").fill("abc");
    await form.evaluate((element: HTMLFormElement) => element.requestSubmit());
    await expect(form.locator('[data-error-for="phone"]')).toHaveText("Enter a valid phone number.");
    expect(posts).toEqual([]);

    // Reordered: the phone first, what the visitor typed kept; the button and the text once sent back to the dictionary's.
    await send(page, { type: "factory:contact-form", form: { fields: [phone, name, service, callback] } }, siteOrigin);
    await expect.poll(applied).toHaveLength(2);
    expect((await shown()).map((field) => field.id)).toEqual(["contact-phone", "contact-name", "contact-service", "contact-callback"]);
    await expect(form.locator("#contact-phone")).toHaveValue("abc");
    await expect(form.locator(".contact-form__submit")).toHaveText("Send message");
    await expect(form).toHaveAttribute("data-msg-success", "Your message has been sent successfully.");
    await expect(form).not.toHaveAttribute("data-own-success");

    // A form the schema would refuse is not shown and not answered.
    await send(page, { type: "factory:contact-form", form: { fields: [phone, { ...name, id: "action" }] } }, siteOrigin);
    await send(page, { type: "factory:contact-form", form: { fields: [{ ...phone, label: "Phone\nnumber" }] } }, siteOrigin);
    await send(page, { type: "factory:contact-form", form: { fields: [phone] } }, siteOrigin);
    await expect.poll(applied).toHaveLength(3);
    expect((await shown()).map((field) => field.id)).toEqual(["contact-phone"]);

    // Off: the form leaves the preview; on: it is back.
    await send(page, { type: "factory:contact-form", form: { enabled: false, fields: [phone] } }, siteOrigin);
    await expect.poll(applied).toHaveLength(4);
    await expect(form).toBeHidden();
    await send(page, { type: "factory:contact-form", form: { enabled: true, fields: [phone] } }, siteOrigin);
    await expect.poll(applied).toHaveLength(5);
    await expect(form).toBeVisible();

    // focus-form: the frame's own window scrolls the form to its top (under the sticky header, unless the page ends first).
    await frame.evaluate(() => window.scrollTo(0, 0));
    await send(page, { type: "factory:focus-form" }, siteOrigin);
    await expect.poll(() => frame.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    const placed = await form.evaluate((element) => {
      const root = document.documentElement;
      return { top: element.getBoundingClientRect().top, padding: Number.parseFloat(getComputedStyle(root).scrollPaddingTop) || 0, scrolled: window.scrollY, end: root.scrollHeight - root.clientHeight };
    });
    expect(Math.abs(placed.top - placed.padding) < 2 || Math.abs(placed.scrolled - placed.end) < 2, JSON.stringify(placed)).toBe(true);
    expect(await page.evaluate(() => window.scrollY), "the editor's page stays").toBe(0);
  });

  test("custom CSS (v3.27.1): checked, shown live in a constructed style sheet, refused CSS answered with its problems, removed", async ({ page }) => {
    await preview.locator("[data-consent-reject]").click();
    const primary = preview.locator("main a.button--primary").first();
    const ghost = preview.locator("main a.button--ghost").first();
    const spacing = (button: typeof primary) => button.evaluate((element) => getComputedStyle(element).letterSpacing);
    const sheets = () => preview.evaluate(() => ({ adopted: document.adoptedStyleSheets.length, inline: document.querySelectorAll("style").length }));
    const answers = async () => (await received(page, "factory:custom-css-applied")).map((message) => message.data);
    const [own, start] = [await spacing(primary), await sheets()];

    // The site's built CSS (theme.customCss in its cascade layer) stands in: a rule in that layer of the page's style sheet.
    await preview.evaluate(() => {
      const sheet = [...document.styleSheets].find((item) => item.href)!;
      sheet.insertRule("@layer custom.buttons { .button--ghost { letter-spacing: 3px } }", sheet.cssRules.length);
    });
    expect(await spacing(ghost)).toBe("3px");

    await send(page, { type: "factory:custom-css", scope: "buttons", css: ".button--primary { letter-spacing: 7px }" }, siteOrigin);
    await expect.poll(answers).toEqual([{ type: "factory:custom-css-applied", scope: "buttons", ok: true, problems: [] }]);
    await expect.poll(() => spacing(primary)).toBe("7px");
    // It replaces the built CSS whole (what the developer deleted is gone too); a constructed sheet, never a <style>.
    expect(await spacing(ghost)).not.toBe("3px");
    expect(await sheets()).toEqual({ adopted: start.adopted + 1, inline: start.inline });

    // Refused: the problems in the answer, the page keeps what it shows.
    await send(page, { type: "factory:custom-css", scope: "buttons", css: ".button--primary { letter-spacing: 1px }\nbody { display: none }" }, siteOrigin);
    await expect.poll(async () => (await answers()).length).toBe(2);
    expect((await answers())[1]).toEqual({ type: "factory:custom-css-applied", scope: "buttons", ok: false, problems: [{ line: 2, column: 1, code: "not-buttons", detail: "body" }] });
    expect(await spacing(primary)).toBe("7px");
    expect(await preview.locator("body").evaluate((body) => getComputedStyle(body).display)).not.toBe("none");

    // Another one: the same sheet, replaced.
    await send(page, { type: "factory:custom-css", scope: "buttons", css: ".button--primary { letter-spacing: 5px }" }, siteOrigin);
    await expect.poll(() => spacing(primary)).toBe("5px");
    expect(await sheets()).toEqual({ adopted: start.adopted + 1, inline: start.inline });

    // None: the sheet goes, the engine's own look is back.
    await send(page, { type: "factory:custom-css", scope: "buttons", css: "" }, siteOrigin);
    await expect.poll(() => spacing(primary)).toBe(own);
    expect(await sheets()).toEqual(start);
    expect((await answers()).at(-1)).toEqual({ type: "factory:custom-css-applied", scope: "buttons", ok: true, problems: [] });
  });

  test("consent (v3.27.1): the most the site's button CSS may do never covers the banner or Cookie settings; the header keeps the theme's buttons", async ({ page }) => {
    // What the check lets through at its limits: buttons and their ::after taken out of the flow, z-index 10, huge.
    const cover = `.button { position: absolute; z-index: 10; inset: 0; width: 1000vw; height: 2000vh; padding: 50vh; }
.button::after { content: ""; position: absolute; z-index: 10; inset: -300vh -300vw; }`;
    const answers = async () => (await received(page, "factory:custom-css-applied")).map((message) => message.data);
    /** What a click at the middle of the element reaches (elementFromPoint): "self", "button" (a site button) or "other". */
    const hitAt = (frame: Frame, selector: string) =>
      frame.locator(selector).first().evaluate((element) => {
        const box = element.getBoundingClientRect();
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        return hit && (hit === element || element.contains(hit)) ? "self" : hit?.closest(".button") ? "button" : "other";
      });
    const centre = (frame: Frame, selector: string) =>
      frame.locator(selector).first().evaluate((element) => window.scrollTo({ top: window.scrollY + element.getBoundingClientRect().top - window.innerHeight / 2, behavior: "instant" }));
    // The demo's header has no button: one like the navbar's (cta), and a button next to "Cookie settings" (a footer
    // with a button, like cta-band's).
    const addButtons = () => {
      const make = (className: string) => Object.assign(document.createElement("a"), { href: "#", className, textContent: "Button" });
      document.querySelector(".site-header .navbar")!.append(make("button button--primary button--sm navbar__cta"));
      const settings = document.querySelector("main [data-cookie-settings], .site-footer [data-cookie-settings]")!;
      settings.parentElement!.append(make("button button--primary"));
    };
    /** The header's button as it shows: the theme's look. */
    const headerLook = (frame: Frame) =>
      frame.locator(".site-header .navbar__cta").evaluate((element) => {
        const style = getComputedStyle(element);
        const box = element.getBoundingClientRect();
        return { position: style.position, zIndex: style.zIndex, width: box.width, height: box.height, after: getComputedStyle(element, "::after").content };
      });

    await preview.evaluate(addButtons);
    const theme = await headerLook(preview);

    // Every button: they cover the page (its heading), the banner (fixed, z-index 500) stays over them.
    await expect(preview.locator("[data-consent-accept]")).toBeVisible();
    await send(page, { type: "factory:custom-css", scope: "buttons", css: cover }, siteOrigin);
    await expect.poll(answers).toEqual([{ type: "factory:custom-css-applied", scope: "buttons", ok: true, problems: [] }]);
    await expect.poll(() => hitAt(preview, "h1")).toBe("button");
    expect(await hitAt(preview, "[data-consent-accept]")).toBe("self");
    expect(await hitAt(preview, "[data-consent-reject]")).toBe("self");
    // The header's button keeps the theme's look (the CSS never reaches the header).
    expect(await headerLook(preview)).toEqual(theme);

    // The footer: the button next to "Cookie settings" (the page's own layer, z-index at most 10) covers the footer's
    // other links, "Cookie settings" (z-index 20) stays over it, the header's button covers nothing. The banner out of
    // the way first, by its own button.
    await preview.locator("[data-consent-reject]").click();
    await expect(preview.locator("[data-cookie-consent]")).toBeHidden();
    await centre(preview, ".site-footer [data-cookie-settings]");
    await expect(preview.locator(".site-footer [data-cookie-settings]").first()).toBeInViewport();
    expect(await hitAt(preview, ".site-footer a[href]")).toBe("button");
    expect(await hitAt(preview, ".site-footer [data-cookie-settings]")).toBe("self");
    expect(await headerLook(preview)).toEqual(theme);

    // The privacy page's "Cookie settings", the same CSS as the build puts it (its layer, scoped out of the header).
    // The choice made in the frame holds here (the same site): no banner.
    await page.goto(`${siteOrigin}/privacy`);
    await expect(page.locator("[data-cookie-consent]")).toBeHidden();
    const own = page.mainFrame();
    await page.evaluate(addButtons);
    const privacyTheme = await headerLook(own);
    await page.evaluate((css) => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    }, buttonsCssSheet(cover));
    await centre(own, "main [data-cookie-settings]");
    // The paragraph before it is covered.
    expect(await hitAt(own, "main p:has(+ p > [data-cookie-settings])")).toBe("button");
    expect(await hitAt(own, "main [data-cookie-settings]")).toBe("self");
    expect(await headerLook(own)).toEqual(privacyTheme);
  });

  test("photos (v3.17): a click selects the section and reports the photo's asset id, nothing else happens", async ({ page, baseURL }) => {
    await preview.locator("[data-consent-reject]").click();
    const photo = preview.locator("main > [data-section-type] img[data-asset]:not([alt=''])").first();
    const photoSection = await photo.evaluate((element) => element.closest("[data-section-type]")!.id);
    await photo.click();
    // A post's cover: under its card's link (stretched over the card), decorative.
    const cover = preview.locator("main > [data-section-type] .post-card img[data-asset]").first();
    const coverSection = await cover.evaluate((element) => element.closest("[data-section-type]")!.id);
    await cover.click({ force: true });

    const builtPhoto = expect.stringMatching(/^\/_astro\/hero\.[\w-]+\.webp$/);
    await expect.poll(async () => (await received(page, "factory:image")).map((message) => message.data)).toEqual([
      { type: "factory:image", section: photoSection, asset: "hero", src: builtPhoto, alt: await photo.getAttribute("alt") },
      { type: "factory:image", section: coverSection, asset: "hero", src: builtPhoto, alt: "" },
    ]);
    // The section is selected too, and the card's link is not followed.
    expect((await received(page, "factory:select")).map((message) => message.data.id)).toEqual([photoSection, coverSection]);
    expect(preview.url()).toBe(`${baseURL}/`);
    expect(await received(page, "factory:ready"), "no navigation").toHaveLength(1);

    // An outline over the photo under the pointer (also the one under the card's link), none elsewhere.
    const outline = preview.locator(".editor-photo-outline");
    await photo.hover();
    await expect(outline).toBeVisible();
    await expect(preview.locator("html")).toHaveAttribute("data-editor-photo");
    await preview.locator("h1").hover();
    await expect(outline).toBeHidden();
    await cover.hover({ force: true });
    await expect(outline).toBeVisible();
    // Over the part of the photo that shows: the card's frame clips it (and its zoom on hover).
    const [frame, shown] = await Promise.all([preview.locator(".post-card__media").first().boundingBox(), outline.boundingBox()]);
    for (const side of ["x", "y", "width", "height"] as const) expect(Math.abs(frame![side] - shown![side]), side).toBeLessThan(1);
  });

  test("icons (v3.29): a click on a feature's icon reports where the content holds it, the editor's pick shows at once", async ({ page }) => {
    await preview.locator("[data-consent-reject]").click();
    const icon = preview.locator("main > [data-section-type] [data-icon-field]").first();
    await expect(icon).toHaveAttribute("data-icon-field", "items.0.icon");
    await expect(icon).toHaveAttribute("data-icon", "palette");
    const section = await icon.evaluate((element) => element.closest("[data-section-type]")!.id);

    // A box around the icon under the pointer.
    const outline = preview.locator(".editor-photo-outline");
    await icon.hover();
    await expect(outline).toBeVisible();
    await expect(outline).toHaveClass(/editor-photo-outline--icon/);

    await icon.click();
    await expect.poll(async () => (await received(page, "factory:icon")).map((message) => message.data)).toEqual([
      { type: "factory:icon", section, path: "items.0.icon", name: "palette" },
    ]);
    expect((await received(page, "factory:select")).map((message) => message.data.id)).toEqual([section]);

    // The pick drawn at once (the sprite has no scissors): the drawing in place of the sprite's <use>.
    await send(page, { type: "factory:icon-set", section, path: "items.0.icon", name: "scissors" }, siteOrigin);
    await expect(icon).toHaveAttribute("data-icon", "scissors");
    await expect(icon.locator("use")).toHaveCount(0);
    await expect(icon.locator("circle")).toHaveCount(2);
    await expect(icon).toHaveAttribute("viewBox", "0 0 24 24");
    // Another item's icon stays; an unknown name or a text's path changes nothing.
    await expect(preview.locator(`#${section} [data-icon-field="items.1.icon"]`)).toHaveAttribute("data-icon", "blocks");
    await send(page, { type: "factory:icon-set", section, path: "items.0.icon", name: "no-such-icon" }, siteOrigin);
    await send(page, { type: "factory:icon-set", section, path: "items.0.title", name: "star" }, siteOrigin);
    await page.waitForTimeout(200);
    await expect(icon).toHaveAttribute("data-icon", "scissors");
    expect(await received(page, "factory:ready"), "no navigation").toHaveLength(1);
  });

  test("welcome screen (v3.36): the panel's settings shown in the preview and held, the own one with its line and figure", async ({ page }) => {
    await preview.locator("[data-consent-reject]").click();
    const root = preview.locator("html");
    const factory = preview.locator(".factory-preloader--factory[data-preview]");
    const own = preview.locator(".factory-preloader--own[data-preview]");
    // Never by itself in the editor's frame.
    await expect(root).not.toHaveClass(/factory-preloading/);
    await expect(factory).toBeHidden();

    await send(page, { type: "factory:preloader", preloader: { mode: "factory" } }, siteOrigin);
    await expect(factory).toBeVisible();
    await expect(own).toBeHidden();
    await expect(root).toHaveClass(/factory-preloader-hold/);
    // Held: still there after the visitor's 2.3 s.
    await page.waitForTimeout(2600);
    await expect(factory).toBeVisible();

    // The site's own: its line and an icon in place of the logo, at once.
    await send(page, { type: "factory:preloader", preloader: { mode: "own", text: "Witamy w Bułce", figure: "icon", icon: "coffee" } }, siteOrigin);
    await expect(own).toBeVisible();
    await expect(factory).toBeHidden();
    await expect(own.locator(".factory-preloader__line")).toHaveText("Witamy w Bułce");
    await expect(own).toHaveAttribute("data-figure", "icon");
    await expect(own.locator(".factory-preloader__icon")).toBeVisible();
    await expect(own.locator(".factory-preloader__icon")).toHaveAttribute("data-icon", "coffee");
    await expect(own.locator(".factory-preloader__figure--logo")).toBeHidden();
    // The name instead, no line: the line goes, the name shows.
    await send(page, { type: "factory:preloader", preloader: { mode: "own", text: "", figure: "name" } }, siteOrigin);
    await expect(own.locator(".factory-preloader__figure--name")).toBeVisible();
    await expect(own.locator(".factory-preloader__icon")).toBeHidden();
    await expect(own.locator(".factory-preloader__line")).toBeHidden();

    // null takes it away.
    await send(page, { type: "factory:preloader", preloader: null }, siteOrigin);
    await expect(own).toBeHidden();
    await expect(root).not.toHaveClass(/factory-preloading/);
    expect(await received(page, "factory:ready"), "no navigation").toHaveLength(1);
  });

  test("button icons (v3.29): a button without one shows a plus on hover, which asks for one; the pick drawn into it, null takes it away", async ({ page }) => {
    await preview.locator("[data-consent-reject]").click();
    const button = preview.locator('main > [data-section-type] a.button--primary[data-action-field="primaryAction"]').first();
    const section = await button.evaluate((element) => element.closest("[data-section-type]")!.id);
    await expect(button.locator("[data-icon-field]")).toHaveCount(0);
    await button.hover();
    const plus = preview.locator(".editor-icon-add");
    await expect(plus).toBeVisible();
    await plus.click();
    await expect.poll(async () => (await received(page, "factory:icon")).map((message) => message.data)).toEqual([
      { type: "factory:icon", section, path: "primaryAction.icon", name: null },
    ]);
    expect(preview.url(), "the plus does not follow the button's link").toMatch(/\/$/);

    await send(page, { type: "factory:icon-set", section, path: "primaryAction.icon", name: "phone" }, siteOrigin);
    const added = button.locator('[data-icon-field="primaryAction.icon"]');
    await expect(added).toHaveAttribute("data-icon", "phone");
    await expect(added).toHaveClass(/button__icon/);
    // With an icon the plus is not offered any more.
    await preview.locator("h1").hover();
    await button.hover();
    await expect(plus).toBeHidden();
    await send(page, { type: "factory:icon-set", section, path: "primaryAction.icon", name: null }, siteOrigin);
    await expect(button.locator("[data-icon-field]")).toHaveCount(0);
  });

  test("texts (v3.17): a double click on a section's text asks for its texts, not on a photo or a button", async ({ page }) => {
    await preview.locator("[data-consent-reject]").click();
    await preview.locator("main img[data-asset]").first().dblclick();
    await preview.locator("main a.button--primary").first().dblclick();
    const heading = preview.locator(`#${sections[1].id} h2`).first();
    await heading.dblclick();
    // A card's text under its stretched link.
    const excerpt = preview.locator("main .post-card__excerpt").first();
    const excerptSection = await excerpt.evaluate((element) => element.closest("[data-section-type]")!.id);
    await excerpt.dblclick({ force: true });

    await expect.poll(async () => (await received(page, "factory:text")).map((message) => message.data)).toEqual([
      { type: "factory:text", section: sections[1].id },
      { type: "factory:text", section: excerptSection },
    ]);
    expect(await preview.evaluate(() => getSelection()?.toString()), "no word selected").toBe("");
  });

  test("texts (v3.23): a click on a text opens a popup next to it, Zapisz sends the new words, Escape closes it", async ({ page }) => {
    const first = sections[0];
    const heading = preview.locator("h1");
    const title = (await heading.textContent())!.replace(/\s+/g, " ").trim();
    await send(page, { type: "factory:texts", sections: { [first.id]: [{ path: "title", kind: "text", value: title, max: 120 }] } }, siteOrigin);

    await heading.click();
    const pop = preview.locator(".editor-text-pop");
    const area = pop.locator(".editor-text-pop__area");
    await expect(pop).toBeVisible();
    await expect(area).toHaveText(title);
    // The page itself is not made editable: the text keeps an outline while its popup is open, the popup is under it.
    await expect(heading).toHaveClass(/is-editor-editing/);
    expect(await heading.getAttribute("contenteditable")).toBeNull();
    const [headingBox, popBox] = [await heading.boundingBox(), await pop.boundingBox()];
    expect(popBox!.y).toBeGreaterThanOrEqual(headingBox!.y + headingBox!.height);
    await expect(pop.locator(".editor-text-bar__count")).toHaveText(`${title.length} / 120`);

    await area.fill("Nowy tytuł strony");
    await pop.locator("[data-save]").click();
    await expect.poll(() => received(page, "factory:text-edit")).toHaveLength(1);
    const [edit] = await received(page, "factory:text-edit");
    expect(edit.data).toEqual({ type: "factory:text-edit", section: first.id, path: "title", value: "Nowy tytuł strony" });
    await expect(pop).toHaveCount(0);
    await expect(heading).toHaveText("Nowy tytuł strony");
    await expect(heading).not.toHaveClass(/is-editor-editing/);

    // Escape closes it without a message.
    await heading.click();
    await expect(pop).toBeVisible();
    await area.press("Escape");
    await expect(pop).toHaveCount(0);
    expect(await received(page, "factory:text-edit")).toHaveLength(1);
  });

  test("texts (v3.24): a description takes bold, a data field cannot; the footer's texts and a button's words in the popup too", async ({ page }) => {
    const hero = sections[0];
    const description = preview.locator(".hero__description");
    const heading = preview.locator("h1");
    const words = async (locator: typeof heading) => (await locator.textContent())!.replace(/\s+/g, " ").trim();
    const [lead, title, footerLead] = [await words(description), await words(heading), await words(preview.locator(".site-footer__description"))];
    const button = preview.locator("main .button").first();
    const label = await words(button);
    await send(page, {
      type: "factory:texts",
      sections: {
        [hero.id]: [
          // v3.26: a data field (its name in PLAIN_FIELDS) keeps its words plain (the heading's words stand in for one).
          { path: "items.0.price", kind: "text", value: title, max: 120 },
          { path: "description", kind: "textarea", value: lead, max: 400 },
          { path: "actions[0].label", kind: "text", value: label, max: 40 },
        ],
        footer: [{ path: "description", kind: "textarea", value: footerLead, max: 300 }],
      },
    }, siteOrigin);
    const pop = preview.locator(".editor-text-pop");
    const area = pop.locator(".editor-text-pop__area");
    const tool = (name: string) => pop.locator(`[data-tool="${name}"]`);

    // A description: the first word bolded with the toolbar, saved with its marks, shown bold on the page.
    await description.click();
    await expect(pop).toBeVisible();
    await expect(tool("bold")).toBeEnabled();
    await expect(tool("clear")).toBeEnabled();
    const first = lead.split(" ")[0];
    await area.evaluate((node, length) => {
      const range = document.createRange();
      range.setStart(node.firstChild!, 0);
      range.setEnd(node.firstChild!, length);
      getSelection()!.removeAllRanges();
      getSelection()!.addRange(range);
    }, first.length);
    await tool("bold").click();
    await expect(tool("bold")).toHaveAttribute("aria-pressed", "true");
    await pop.locator("[data-save]").click();
    await expect.poll(() => received(page, "factory:text-edit")).toHaveLength(1);
    expect((await received(page, "factory:text-edit"))[0].data).toEqual({
      type: "factory:text-edit", section: hero.id, path: "description", value: `**${first}**${lead.slice(first.length)}`,
    });
    await expect(description.locator("b, strong")).toHaveText(first);

    // A data field: the marks unavailable, saying why; undo and redo still there.
    await heading.click();
    await expect(tool("bold")).toBeDisabled();
    await expect(tool("italic")).toBeDisabled();
    expect(await tool("bold").getAttribute("title")).toMatch(/: ./);
    await expect(tool("undo")).toBeEnabled();
    await area.press("Escape");

    // The footer's description: the edit comes back as the footer's.
    await preview.locator(".site-footer__description").click();
    await expect(area).toHaveText(footerLead);
    await area.fill("Nowy opis w stopce");
    await pop.locator("[data-save]").click();
    await expect.poll(() => received(page, "factory:text-edit")).toHaveLength(2);
    expect((await received(page, "factory:text-edit"))[1].data).toEqual({ type: "factory:text-edit", section: "footer", path: "description", value: "Nowy opis w stopce" });

    // A button's words: a double click (one click still reports its kind).
    await button.dblclick();
    await expect(area).toHaveText(label);
    await area.fill("Zacznij teraz");
    await pop.locator("[data-save]").click();
    await expect.poll(() => received(page, "factory:text-edit")).toHaveLength(3);
    expect((await received(page, "factory:text-edit"))[2].data).toEqual({ type: "factory:text-edit", section: hero.id, path: "actions[0].label", value: "Zacznij teraz" });
  });

  test("texts (v3.26): a bold heading opens with bold pressed, a word un-bolded shows on the page at once, Anuluj puts it back, Gotowe keeps it", async ({ page }) => {
    const hero = sections[0];
    const heading = preview.locator("h1");
    const title = (await heading.textContent())!.replace(/\s+/g, " ").trim();
    const first = title.split(" ")[0];
    await send(page, { type: "factory:texts", sections: { [hero.id]: [{ path: "title", kind: "text", value: title, max: 120 }] } }, siteOrigin);
    const pop = preview.locator(".editor-text-pop");
    const area = pop.locator(".editor-text-pop__area");
    const tool = (name: string) => pop.locator(`[data-tool="${name}"]`);
    const selectFirst = () => area.evaluate((node, length) => {
      const range = document.createRange();
      range.setStart(node.firstChild!, 0);
      range.setEnd(node.firstChild!, length);
      getSelection()!.removeAllRanges();
      getSelection()!.addRange(range);
    }, first.length);

    await heading.click();
    await expect(pop.locator("[data-save]")).toHaveText("Done");
    await expect(tool("bold")).toBeEnabled();
    await expect(tool("bold")).toHaveAttribute("aria-pressed", "true");
    // The first word un-bolded: the page shows it regular at once, the rest bold, before anything is kept.
    await selectFirst();
    await tool("bold").click();
    await expect(heading.locator(".marks strong")).toHaveCount(1);
    expect(await heading.evaluate((node) => getComputedStyle(node.querySelector(".marks")!).fontWeight)).toBe("400");
    expect(await received(page, "factory:text-edit")).toHaveLength(0);
    // Anuluj: the heading as it was.
    await pop.getByRole("button", { name: "Cancel" }).click();
    await expect(pop).toHaveCount(0);
    await expect(heading.locator(".marks")).toHaveCount(0);
    await expect(heading).toHaveText(title);

    // Again, and Gotowe: the words with their marks go to the editor, the page keeps them.
    await heading.click();
    await selectFirst();
    await tool("bold").click();
    await pop.locator("[data-save]").click();
    await expect.poll(() => received(page, "factory:text-edit")).toHaveLength(1);
    expect((await received(page, "factory:text-edit"))[0].data).toEqual({
      type: "factory:text-edit", section: hero.id, path: "title", value: `${first} **${title.slice(first.length + 1)}**`,
    });
    await expect(heading.locator(".marks strong")).toHaveText(title.slice(first.length + 1));
  });

  // v3.27.3: placing a new section.
  const place = { title: "Opening hours", hint: "Drag the card onto a place, or choose one.", slot: "Put it here", cancel: "Cancel" };
  const answers = async (page: Page, type: string) => (await received(page, type)).map((message) => message.data);
  const slotIds = (frame: Frame) => frame.locator(".editor-place__slot").evaluateAll((buttons) => buttons.map((button) => (button as HTMLElement).dataset.after));
  /** Scrolls the frame so the element's middle is in the middle of its window. */
  const toMiddle = (frame: Frame, selector: string) => frame.locator(selector).evaluate((element) => {
    const box = element.getBoundingClientRect();
    window.scrollTo({ top: window.scrollY + box.top + box.height / 2 - window.innerHeight / 2, behavior: "instant" });
  });

  test("placing a new section (v3.27.3): an outline in each visible section, a slot after each one, chosen by a click or a key; Escape, cancel and null end it; nothing else reacts", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await preview.locator("[data-consent-reject]").click();
    expect((await received(page, "factory:ready"))[0].data.features).toContain("section-place");
    const layer = preview.locator(".editor-place");
    const slots = preview.locator(".editor-place__slot");
    const card = preview.locator(".editor-place-card");
    const cancel = card.getByRole("button", { name: "Cancel" });
    const main = preview.locator("main");

    // A section the editor hid gets nothing.
    const hidden = sections[2].id;
    await send(page, { type: "factory:layout", order: [], hidden: [hidden] }, siteOrigin);
    await expect.poll(() => received(page, "factory:layout-applied")).toHaveLength(1);
    const shown = sections.map((section) => section.id).filter((id) => id !== hidden);
    const built = await main.evaluate((element) => element.innerHTML);

    await send(page, { type: "factory:place", place }, siteOrigin);
    await expect(slots).toHaveCount(shown.length);
    await expect(preview.locator(".editor-place__outline")).toHaveCount(shown.length);
    // One slot after every visible section, in the page's order: never before the first, on the boundary between two
    // sections, after the last just below it.
    expect(await slotIds(preview)).toEqual(shown);
    const placed = await preview.evaluate((ids) => {
      const box = (element: Element) => {
        const rect = element.getBoundingClientRect();
        return { top: rect.top + window.scrollY, bottom: rect.bottom + window.scrollY, left: rect.left, right: rect.right };
      };
      return {
        sections: ids.map((id) => box(document.getElementById(id)!)),
        slots: [...document.querySelectorAll(".editor-place__slot")].map(box),
        outlines: [...document.querySelectorAll(".editor-place__outline")].map(box),
      };
    }, shown);
    placed.slots.forEach((slot, index) => {
      const [section, next] = [placed.sections[index], placed.sections[index + 1]];
      const middle = (slot.top + slot.bottom) / 2;
      if (next) expect(Math.abs(middle - (section.bottom + next.top) / 2), `slot ${index}`).toBeLessThan(2);
      else expect(slot.top, "after the last section: just below it").toBeGreaterThanOrEqual(section.bottom);
      expect(middle, "none before the first section").toBeGreaterThan(placed.sections[0].bottom - 2);
    });
    // An outline inside each visible section.
    for (const section of placed.sections) {
      expect(placed.outlines.some((outline) => outline.top > section.top && outline.bottom < section.bottom && outline.left > section.left && outline.right < section.right)).toBe(true);
    }
    // Nothing went into the page: its sections, their order and classes as built.
    expect(await main.evaluate((element) => element.innerHTML)).toBe(built);
    await expect(main).toHaveAttribute("inert", "");
    await expect(preview.locator("html")).toHaveAttribute("data-editor-place", "");

    // The card: focused without scrolling the page, named by the new section, its hint read out; every slot named.
    await expect(card).toBeFocused();
    expect(await preview.evaluate(() => window.scrollY)).toBe(0);
    await expect(card).toHaveAccessibleName(place.title);
    await expect(card).toHaveAccessibleDescription(place.hint);
    await expect(cancel).toBeVisible();
    await expect(slots.first()).toHaveText(place.slot);
    await expect(slots.first()).toHaveAccessibleName(`${place.slot}: after ${sections[0].title}`);

    // Clicks on the page do nothing (no section selected, no photo reported, nothing outlined); the slots follow a new
    // order of the sections (the first stays first).
    await preview.locator(`#${shown[1]} h2`).first().click({ force: true });
    const photo = preview.locator("main img[data-asset]").first();
    await photo.click({ force: true });
    await photo.hover({ force: true });
    const reordered = [shown[0], shown.at(-1)!, ...shown.slice(1, -1)];
    await send(page, { type: "factory:layout", order: reordered, hidden: [hidden] }, siteOrigin);
    await expect.poll(() => received(page, "factory:layout-applied")).toHaveLength(2);
    await expect.poll(() => slotIds(preview)).toEqual(reordered);
    expect(await received(page, "factory:select")).toEqual([]);
    expect(await received(page, "factory:image")).toEqual([]);
    await expect(preview.locator(".editor-photo-outline")).toBeHidden();

    // New words while placing: they replace the card's and the slots'.
    await send(page, { type: "factory:place", place: { ...place, title: "Price list", slot: "Here" } }, siteOrigin);
    await expect(card).toHaveAccessibleName("Price list");
    await expect(slots.first()).toHaveText("Here");
    await expect(slots).toHaveCount(shown.length);

    // A slot clicked: the section it follows and the page; the layer and the card go, the page is the page again.
    const after = await slots.nth(1).getAttribute("data-after");
    await slots.nth(1).click();
    await expect.poll(() => answers(page, "factory:place-at")).toEqual([{ type: "factory:place-at", after, page: "/" }]);
    await expect(layer).toHaveCount(0);
    await expect(card).toHaveCount(0);
    await expect(main).not.toHaveAttribute("inert");
    await expect(preview.locator("html")).not.toHaveAttribute("data-editor-place");
    await preview.locator(`#${shown[1]} h2`).first().click();
    await expect.poll(() => answers(page, "factory:select")).toEqual([{ type: "factory:select", id: shown[1] }]);

    // Keys: Tab from the card to its cancel button, then to the first slot; Enter chooses it.
    await send(page, { type: "factory:place", place }, siteOrigin);
    await expect(card).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(cancel).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(slots.first()).toBeFocused();
    await expect(slots.first()).toHaveClass(/\bis-lit\b/);
    await page.keyboard.press("Enter");
    await expect.poll(() => answers(page, "factory:place-at")).toHaveLength(2);
    expect((await answers(page, "factory:place-at"))[1]).toEqual({ type: "factory:place-at", after: reordered[0], page: "/" });

    // Escape, then the cancel button: factory:place-cancel, the layer away.
    await send(page, { type: "factory:place", place }, siteOrigin);
    await expect(card).toBeFocused();
    await page.keyboard.press("Escape");
    await expect.poll(() => answers(page, "factory:place-cancel")).toEqual([{ type: "factory:place-cancel" }]);
    await expect(layer).toHaveCount(0);
    await send(page, { type: "factory:place", place }, siteOrigin);
    await cancel.click();
    await expect.poll(() => answers(page, "factory:place-cancel")).toHaveLength(2);
    await expect(card).toHaveCount(0);

    // null: the layer away, no answer.
    await send(page, { type: "factory:place", place }, siteOrigin);
    await expect(slots).toHaveCount(shown.length);
    await send(page, { type: "factory:place", place: null }, siteOrigin);
    await expect(layer).toHaveCount(0);
    await expect(card).toHaveCount(0);
    await send(page, { type: "factory:layout", order: [], hidden: [] }, siteOrigin);
    await expect.poll(() => received(page, "factory:layout-applied")).toHaveLength(3);
    expect(await received(page, "factory:place-cancel")).toHaveLength(2);
    expect(await received(page, "factory:place-at")).toHaveLength(2);
  });

  test("placing a new section (v3.27.3): the card dragged onto a slot, the page scrolled near the edge, a press or a drop on the card chooses nothing; a phone's width", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await preview.locator("[data-consent-reject]").click();
    const slots = preview.locator(".editor-place__slot");
    const card = preview.locator(".editor-place-card");
    const grip = preview.locator(".editor-place-card__drag");
    const ghost = preview.locator(".editor-place-ghost");
    const frame = (await page.locator("#preview").boundingBox())!;
    const placeAt = () => answers(page, "factory:place-at");

    await send(page, { type: "factory:place", place }, siteOrigin);
    await expect(slots).toHaveCount(sections.length);

    // A press that hardly moves: no drag, nothing chosen.
    let box = (await grip.boundingBox())!;
    const start = { x: box.x + 24, y: box.y + box.height / 2 };
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x + 2, start.y - 2);
    await page.mouse.up();
    await expect(ghost).toBeHidden();

    // The slot after the second section in the middle of the frame: dragged over it, it lights and the ghost follows;
    // back onto the card and let go there: nothing.
    await toMiddle(preview, `.editor-place__slot[data-after="${sections[1].id}"]`);
    const target = preview.locator(`.editor-place__slot[data-after="${sections[1].id}"]`);
    let spot = (await target.boundingBox())!;
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x + 40, spot.y + spot.height / 2 + 6, { steps: 8 });
    await expect(ghost).toBeVisible();
    await expect(target).toHaveClass(/\bis-lit\b/);
    await expect(card).toHaveClass(/\bis-dragging\b/);
    await expect(preview.locator("html")).toHaveAttribute("data-editor-drag", "");
    await page.mouse.move(start.x, start.y);
    await expect(target).not.toHaveClass(/\bis-lit\b/);
    await page.mouse.up();
    await expect(ghost).toBeHidden();
    await expect(preview.locator("html")).not.toHaveAttribute("data-editor-drag");
    expect(await placeAt()).toEqual([]);

    // Dragged onto it and let go: chosen.
    await toMiddle(preview, `.editor-place__slot[data-after="${sections[1].id}"]`);
    spot = (await target.boundingBox())!;
    box = (await grip.boundingBox())!;
    await page.mouse.move(box.x + 24, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 60, spot.y + spot.height / 2 + 6, { steps: 8 });
    await expect(target).toHaveClass(/\bis-lit\b/);
    await page.mouse.up();
    await expect.poll(placeAt).toEqual([{ type: "factory:place-at", after: sections[1].id, page: "/" }]);
    await expect(card).toHaveCount(0);

    // Near the frame's bottom edge (beside the card) the page scrolls; let go in the middle: the slot nearest the pointer.
    await preview.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await send(page, { type: "factory:place", place }, siteOrigin);
    box = (await grip.boundingBox())!;
    await page.mouse.move(box.x + 24, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(frame.x + 100, frame.y + 300, { steps: 6 });
    await page.mouse.move(frame.x + 100, frame.y + 590, { steps: 4 });
    await expect.poll(() => preview.evaluate(() => window.scrollY)).toBeGreaterThan(300);
    await page.mouse.move(frame.x + 100, frame.y + 300, { steps: 2 });
    const nearest = await preview.evaluate((y) => {
      const middles = [...document.querySelectorAll<HTMLElement>(".editor-place__slot")].map((slot) => {
        const rect = slot.getBoundingClientRect();
        return { id: slot.dataset.after, away: Math.abs(rect.top + rect.height / 2 - y) };
      });
      return middles.sort((a, b) => a.away - b.away)[0].id;
    }, 300 - 2);
    await expect(preview.locator(".editor-place__slot.is-lit")).toHaveAttribute("data-after", nearest!);
    await page.mouse.up();
    await expect.poll(placeAt).toHaveLength(2);
    expect((await placeAt())[1]).toEqual({ type: "factory:place-at", after: nearest, page: "/" });
    expect(await page.evaluate(() => window.scrollY), "the editor's page stays").toBe(0);

    // A phone's width (the editor shows the preview at 390 px): the card across the window less its gutters, the slots
    // across their sections, one tapped.
    await page.locator("#preview").evaluate((element: HTMLIFrameElement) => { element.width = "390"; });
    await send(page, { type: "factory:place", place }, siteOrigin);
    await expect(slots).toHaveCount(sections.length);
    const width = await preview.evaluate(() => document.documentElement.clientWidth);
    await expect.poll(async () => Math.round((await card.boundingBox())!.width)).toBe(width - 32);
    await expect.poll(async () => Math.round((await slots.first().boundingBox())!.width)).toBe(width - 24);
    await slots.first().click();
    await expect.poll(placeAt).toHaveLength(3);
    expect((await placeAt())[2]).toEqual({ type: "factory:place-at", after: sections[0].id, page: "/" });
  });

  test("messages from another origin are ignored", async ({ page }) => {
    const ids = sections.map((section) => section.id);
    const intruder = page.frame({ url: intruderUrl })!;

    // A sibling frame of another origin talks to the preview; "*" so the browser delivers it.
    await intruder.evaluate((ids) => {
      parent.frames[0].postMessage({ type: "factory:layout", order: [...ids].reverse(), hidden: ids }, "*");
      parent.frames[0].postMessage({ type: "factory:focus", id: ids[1] }, "*");
    }, ids);
    // Then the editor: its message is handled after the intruder's.
    await send(page, { type: "factory:layout", order: ids, hidden: [] }, siteOrigin);

    await expect.poll(() => received(page, "factory:layout-applied")).toHaveLength(1);
    expect(await sectionIds(preview)).toEqual(ids);
    await expect(preview.locator("main > [data-section-type][hidden]")).toHaveCount(0);
    await expect(preview.locator(".is-editor-focus")).toHaveCount(0);
  });

  test("only the editor may frame the preview", async ({ request }) => {
    // v3.37: a production build sends each page's whole policy here; a preview still only says who may frame it.
    for (const address of ["/", "/contact", "/this-page-does-not-exist"]) {
      const headers = (await request.get(address)).headers();
      expect(headers["content-security-policy"], address).toBe(`frame-ancestors ${editorOrigin}`);
      expect(headers["x-frame-options"], address).toBeUndefined();
    }
  });

  test("the panel in a tab (v3.26): its side edge makes it wider or narrower, keys too, a double click gives its width back, kept", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(Object.assign(new URL(siteOrigin), { hostname: `${tabLabel}.preview.localhost` }).href);
    const panel = page.locator("#factory-edit-panel");
    await page.locator(".factory-edit-launcher").click();
    await expect(panel).toHaveClass(/is-open/);
    const grip = panel.locator(".factory-edit-panel__resize--start");
    await expect(grip).toHaveAccessibleName("Drag to change the panel's width");
    const width = async () => (await panel.boundingBox())!.width;
    const own = await width();

    // The start edge (the left one, the panel at the right edge) dragged 120 px to the left: 120 px wider, the right
    // edge where it was.
    const box = (await grip.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + 200);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 - 120, box.y + 200, { steps: 6 });
    await expect(page.locator("html")).toHaveAttribute("data-editor-drag", "");
    await page.mouse.up();
    await expect.poll(width).toBeGreaterThan(own + 115);
    const right = (await panel.boundingBox())!.x + (await width());
    expect(Math.abs(right - await page.evaluate(() => document.documentElement.clientWidth))).toBeLessThan(1.5);
    expect(Number(await page.evaluate(() => localStorage.getItem("factory-editor:panel-width")))).toBeGreaterThan(own + 115);

    // The arrow keys: narrower toward the panel, kept after a reload.
    const wide = await width();
    await grip.focus();
    await page.keyboard.press("ArrowRight");
    await expect.poll(width).toBeLessThan(wide - 30);
    const kept = await width();
    await page.reload();
    await page.locator(".factory-edit-launcher").click();
    await expect.poll(width).toBe(kept);

    // A double click: its own width again.
    await panel.locator(".factory-edit-panel__resize--start").dblclick();
    await expect.poll(width).toBe(own);
    expect(await page.evaluate(() => localStorage.getItem("factory-editor:panel-width"))).toBeNull();
  });

  test("the panel in a tab: its handle drags it across the window and docks it, keys move it, its place is kept", async ({ page }) => {
    // The preview on its own under a preview host (Chrome sends *.localhost to this machine); no sliding, so every
    // place is final at once.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(Object.assign(new URL(siteOrigin), { hostname: `${tabLabel}.preview.localhost` }).href);
    const launcher = page.locator(".factory-edit-launcher");
    const panel = page.locator("#factory-edit-panel");
    const handle = panel.locator(".factory-edit-panel__handle");
    await launcher.click();
    await expect(panel).toHaveClass(/is-open/);
    await expect(handle).toHaveAccessibleName("Drag the panel");

    const room = await panel.evaluate((element: HTMLElement) => document.documentElement.clientWidth - element.offsetWidth);
    const at = (left: number) => expect.poll(async () => Math.abs((await panel.boundingBox())!.x - left)).toBeLessThan(1);
    const drag = async (dx: number, via?: { dx: number; dy: number }) => {
      const grip = (await handle.boundingBox())!;
      const [x, y] = [grip.x + grip.width / 2, grip.y + grip.height / 2];
      await page.mouse.move(x, y);
      await page.mouse.down();
      if (via) await page.mouse.move(x + via.dx, y + via.dy, { steps: 4 });
      await page.mouse.move(x + dx, y, { steps: 6 });
      await expect(page.locator("html")).toHaveAttribute("data-editor-drag", "");
      await page.mouse.up();
      await expect(page.locator("html")).not.toHaveAttribute("data-editor-drag");
    };
    await at(room);

    // Toward the middle, down over the panel's own frame on the way (the handle keeps the pointer), let go near the
    // middle: it docks there, the round button beside it on its left.
    await drag(-room / 2 + 25, { dx: -room / 4, dy: 300 });
    await at(room / 2);
    expect((await launcher.boundingBox())!.x).toBeLessThan(room / 2);
    // Past the left edge: at the left edge, the button on its right.
    await drag(-room);
    await at(0);
    const width = (await panel.boundingBox())!.width;
    expect((await launcher.boundingBox())!.x).toBeGreaterThan(width);
    expect(await page.evaluate(() => localStorage.getItem("factory-editor:panel-shift"))).toBe("1.0000");

    // Closed, it leaves past its nearer edge; opened again after a reload, it is where it was left.
    await launcher.click();
    expect(await panel.evaluate((element) => element.getBoundingClientRect().right)).toBeLessThan(1);
    await page.reload();
    await launcher.click();
    await expect(panel).toHaveClass(/is-open/);
    await at(0);

    // Keys: End to the right edge, ArrowLeft a tenth of the way, Home to the left edge; a double click back to the right.
    await handle.press("End");
    await at(room);
    await handle.press("ArrowLeft");
    await at(room * 0.9);
    await handle.press("Home");
    await at(0);
    await handle.dblclick();
    await at(room);
    expect(await page.evaluate(() => localStorage.getItem("factory-editor:panel-shift"))).toBeNull();

    // Phones: the panel takes the whole screen, without a handle, wherever it was left.
    await handle.press("Home");
    await page.setViewportSize({ width: 390, height: 800 });
    await expect(handle).toBeHidden();
    await at(0);
    expect((await panel.boundingBox())!.width).toBe(390);
  });
});

test.describe("without an editor origin", () => {
  test.skip(Boolean(editorOrigin), "a preview build for the editor");

  test("the build has no bridge code", async ({ page, request }) => {
    await page.goto("/");
    await expect(page.locator("[data-editor-origin]")).toHaveCount(0);
    // v3.17: the photos carry no asset ids.
    await expect(page.locator("[data-asset]")).toHaveCount(0);

    const files = await page.locator('script[src], link[rel="stylesheet"]').evaluateAll((elements) =>
      elements.map((element) => element.getAttribute("src") ?? element.getAttribute("href")!),
    );
    const sources = [await page.content(), ...(await Promise.all(files.map(async (file) => (await request.get(file)).text())))];

    for (const source of sources) {
      // v3.27.3: nor any of placing a new section.
      expect(source).not.toMatch(/factory:ready|factory:image|is-editor-focus|editor-photo-outline|factory:place|editor-place/);
    }
  });

  // v3.28.4: a comment in a site's source is a tell of a generated site. Every page (and the 404 page), the scripts and
  // styles in it, every script it loads with its imports and every stylesheet: no comment but the Factory signature.
  test("the build ships no comments but the Factory signature", async ({ request }) => {
    const files = await shippedFiles(request, [...PAGES, "/no-such-page"]);
    expect(files.filter((file) => file.kind === "js").length).toBeGreaterThan(1);
    expect(files.filter((file) => file.kind === "css").length).toBeGreaterThan(0);

    for (const file of files) {
      expect(shippedComments(file), file.url).toEqual([]);
      if (file.kind === "html") expect(htmlComments(file.text).filter(isSignature), file.url).toHaveLength(1);
    }
  });

  test("the contact form has no templates (v3.27.2: only a preview build draws them)", async ({ page }) => {
    await page.goto("/contact");
    await expect(page.locator("form[data-contact-form]")).toHaveCount(1);
    await expect(page.locator("[data-contact-prototypes], template")).toHaveCount(0);
  });

  test("icons carry no editor marks (v3.29: only a preview build has them) and no drawings", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("main svg use").first()).toBeAttached();
    await expect(page.locator("[data-icon-field], [data-icon], [data-action-field], script[data-editor-icons]")).toHaveCount(0);
  });
});
