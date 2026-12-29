/**
 * serve() (scripts/site/lib.ts): reports running in parallel each get a server of their own on a
 * free port, and a taken port fails the run instead of measuring the server already on it.
 * server.mjs: a request it cannot read gets an answer and never stops the server; v3.37: a page's policy as a header.
 */
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, describe, expect, test } from "vitest";
import { serve, type SiteContext } from "../../scripts/site/lib";
import { takeScreenshots } from "../../scripts/site/screenshot";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "serve-test-"));
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

/** A built static site (no Astro server: server.mjs serves the files) of one page in one colour. */
function site(siteId: string, color: string): SiteContext {
  const out = path.join(root, siteId);
  fs.mkdirSync(path.join(out, "dist"), { recursive: true });
  fs.writeFileSync(
    path.join(out, "dist", "index.html"),
    `<!doctype html><html lang="en"><title>${siteId}</title><style>html { min-height: 100%; background: ${color}; }</style></html>`,
  );
  return { dir: out, out, loaded: { site: { siteId, pages: [{ id: "home", slug: "/", title: siteId }] } } } as unknown as SiteContext;
}

/** Mean red and blue (0–255) of a screenshot. */
async function colorOf(file: string) {
  const { channels } = await sharp(file).stats();
  return { red: channels[0].mean, blue: channels[2].mean };
}

test("two reports in parallel each screenshot their own site", async () => {
  const sites = [site("red-site", "#ff0000"), site("blue-site", "#0000ff")];
  const servers = await Promise.all(sites.map((context) => serve(context)));

  try {
    expect(servers[0].url).not.toBe(servers[1].url);
    const [[red], [blue]] = await Promise.all(sites.map((context, index) => takeScreenshots(context, servers[index].url)));

    const [redShot, blueShot] = await Promise.all([colorOf(red.desktop), colorOf(blue.desktop)]);
    expect(redShot.red).toBeGreaterThan(200);
    expect(redShot.blue).toBeLessThan(50);
    expect(blueShot.blue).toBeGreaterThan(200);
    expect(blueShot.red).toBeLessThan(50);
  } finally {
    for (const server of servers) server.stop();
  }
}, 60_000);

test("a taken port fails instead of serving the other server's site", async () => {
  const other = http.createServer((_request, response) => response.end("another site"));
  await new Promise<void>((resolve) => other.listen(0, "localhost", resolve));
  const { port } = other.address() as AddressInfo;

  try {
    await expect(serve(site("late-site", "#00ff00"), port)).rejects.toThrow(/late-site exited before it listened/);
  } finally {
    other.close();
  }
}, 30_000);

test("an explicit port is used as is", async () => {
  const probe = http.createServer();
  await new Promise<void>((resolve) => probe.listen(0, "localhost", resolve));
  const { port } = probe.address() as AddressInfo;
  await new Promise((resolve) => probe.close(resolve));

  const server = await serve(site("fixed-site", "#ffffff"), port);
  try {
    expect(server.url).toBe(`http://localhost:${port}`);
    expect(await (await fetch(server.url)).text()).toContain("<title>fixed-site</title>");
  } finally {
    server.stop();
  }
}, 30_000);

test("a broken address or a huge body gets an answer and the server keeps running", async () => {
  const server = await serve(site("tough-site", "#ffffff"));
  const { port } = new URL(server.url);
  // http.request, not fetch: fetch would clean the address up. Only the headers are sent, never the body.
  const ask = (url: string, method = "GET", headers: http.OutgoingHttpHeaders = {}) =>
    new Promise<http.IncomingMessage>((resolve, reject) => {
      const request = http.request({ host: "localhost", port, path: url, method, headers, agent: false }, (response) => {
        resolve(response);
        request.destroy();
      });
      request.on("error", reject);
      request.flushHeaders();
    });

  try {
    const broken = await ask("//");
    expect(broken.statusCode).toBe(400);
    expect(broken.headers["x-content-type-options"]).toBe("nosniff");
    expect(broken.headers["x-frame-options"]).toBe("DENY");

    const huge = await ask("/api/contact", "POST", { "Content-Length": 1_000_000 });
    expect(huge.statusCode).toBe(413);
    expect(huge.headers["x-content-type-options"]).toBe("nosniff");
    expect((await ask("/api/contact", "POST", { "Transfer-Encoding": "chunked" })).statusCode).toBe(413);

    // A normal form's size passes on to the site (static files here: no POST).
    expect((await ask("/api/contact", "POST", { "Content-Length": 2_000 })).statusCode).toBe(405);
    expect((await ask("/")).statusCode).toBe(200);
  } finally {
    server.stop();
  }
}, 30_000);

describe("v3.37: a page's policy as a header", () => {
  const meta = "default-src 'self';script-src 'self' 'sha256-abc=';";
  const page = (policy: string) => `<!doctype html><html lang="en"><head><meta http-equiv="content-security-policy" content="${policy}"></head></html>`;
  const files = (siteId: string) => {
    const context = site(siteId, "#ffffff");
    const dist = path.join(context.out, "dist");
    fs.writeFileSync(path.join(dist, "index.html"), page(meta));
    fs.writeFileSync(path.join(dist, "404.html"), page("default-src 'none';"));
    fs.writeFileSync(path.join(dist, "app.js"), "");
    return { context, dist };
  };
  const policyOf = async (url: string, init?: RequestInit) => (await fetch(url, init)).headers.get("content-security-policy");

  test("the <meta> policy with frame-ancestors, on pages and 404s, and the new one after a new build", async () => {
    const { context, dist } = files("policy-site");
    const server = await serve(context);

    try {
      const sent = "default-src 'self';script-src 'self' 'sha256-abc='; frame-ancestors 'none'";
      expect(await policyOf(`${server.url}/`)).toBe(sent);
      expect(await policyOf(`${server.url}/`, { method: "HEAD" })).toBe(sent);
      expect(await policyOf(`${server.url}/nope`)).toBe("default-src 'none'; frame-ancestors 'none'");
      expect(await policyOf(`${server.url}/app.js`)).toBeNull();

      fs.writeFileSync(path.join(dist, "index.html"), page("default-src 'self';"));
      fs.utimesSync(path.join(dist, "index.html"), new Date(), new Date(Date.now() + 5_000));
      expect(await policyOf(`${server.url}/`)).toBe("default-src 'self'; frame-ancestors 'none'");
    } finally {
      server.stop();
    }
  }, 30_000);

  test("a page without a policy still cannot be framed", async () => {
    const server = await serve(site("bare-site", "#ffffff"));
    try {
      expect(await policyOf(`${server.url}/`)).toBe("frame-ancestors 'none'");
    } finally {
      server.stop();
    }
  }, 30_000);

  test("a preview build for the editor: the editor may frame it, no other header policy", async () => {
    process.env.PREVIEW_EDITOR_ORIGIN = "https://factory.example";
    const starting = serve(files("preview-site").context);
    delete process.env.PREVIEW_EDITOR_ORIGIN;
    const server = await starting;

    try {
      for (const address of ["/", "/nope", "/app.js"]) {
        const { headers } = await fetch(server.url + address);
        expect(headers.get("content-security-policy"), address).toBe("frame-ancestors https://factory.example");
        expect(headers.get("x-frame-options"), address).toBeNull();
      }
    } finally {
      server.stop();
    }
  }, 30_000);
});
