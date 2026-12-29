/**
 * Production server with security and caching headers on EVERY response.
 *
 * - contact.mode "local": wraps Astro's Node handler (static files + /api/contact)
 * - contact.mode "remote": the build has no server; static files are served
 *   from the output directory (same headers — also the model for a Caddyfile)
 *
 * Usage: node server.mjs          (PORT, HOST, SITE_URL, OUT_DIR, PREVIEW_EDITOR_ORIGIN from the environment)
 *        node server.mjs 4331     (port as an argument; 0: a free port, printed when listening)
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { pathToFileURL } from "node:url";
import zlib from "node:zlib";

process.env.ASTRO_NODE_AUTOSTART = "disabled";

const port = Number(process.argv[2] ?? process.env.PORT ?? 4321);
const host = process.env.HOST ?? "localhost";
const outDir = path.resolve(process.env.OUT_DIR || "dist");
const entry = path.join(outDir, "server", "entry.mjs");

// v3.6: a preview build for the factory editor (PREVIEW_EDITOR_ORIGIN, the same value as for the build).
const editorOrigin = process.env.PREVIEW_EDITOR_ORIGIN ? new URL(process.env.PREVIEW_EDITOR_ORIGIN).origin : undefined;

const securityHeaders = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  // Nobody may frame the site (pages also say so in their policy, policyOf below); a preview build
  // for the editor may be framed by the editor only.
  ...(editorOrigin ? { "Content-Security-Policy": `frame-ancestors ${editorOrigin}` } : { "X-Frame-Options": "DENY" }),
  "Cross-Origin-Opener-Policy": "same-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
};

if (process.env.NODE_ENV === "production" && (process.env.SITE_URL ?? "").startsWith("https://")) {
  securityHeaders["Strict-Transport-Security"] = "max-age=31536000";
}

/**
 * v3.37: the policy of a prerendered page stands in its <meta> (astro.config.mjs), where it starts only at that tag,
 * cannot forbid framing and stays unseen by scanners. The same policy goes out as a header too, in force from the
 * first byte, with frame-ancestors. Read from the built page, so the two never differ; read again once the file changes.
 */
const policies = new Map();
function policyOf(file) {
  const mtimeMs = fs.statSync(file, { throwIfNoEntry: false })?.mtimeMs;
  const known = policies.get(file);
  if (known && known.mtimeMs === mtimeMs) return known.policy;

  const html = mtimeMs === undefined ? "" : fs.readFileSync(file, "utf8");
  const meta = /<meta http-equiv="content-security-policy" content="([^"]+)"/i.exec(html)?.[1].replace(/[;\s]+$/, "");
  const policy = [...(meta ? [meta] : []), "frame-ancestors 'none'"].join("; ");
  policies.set(file, { mtimeMs, policy });
  return policy;
}

const IMMUTABLE = "public, max-age=31536000, immutable";

/** Cache policy for files whose names are not handled by Astro's /_astro/ folder. */
function cacheControlFor(pathname) {
  if (pathname.startsWith("/_astro/")) return IMMUTABLE;
  // Font and sprite file names contain a content hash (see build-fonts / build-icons).
  if (/^\/fonts\/.+\.[0-9a-f]{8}\.woff2$/.test(pathname)) return IMMUTABLE;
  if (/^\/icons\/sprite\.[0-9a-f]{8}\.svg$/.test(pathname)) return IMMUTABLE;
  if (/^\/(favicon\.(ico|svg)|site\.webmanifest|icons\/.+\.png|og-cover\.jpg)$/.test(pathname)) {
    return "public, max-age=86400";
  }

  return undefined;
}

const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/vnd.microsoft.icon",
  ".woff2": "font/woff2",
};

/** Text files are sent gzip-compressed when the client accepts it (like the Caddy sites). */
const COMPRESSIBLE = new Set([".html", ".css", ".js", ".json", ".webmanifest", ".xml", ".txt", ".svg"]);

/** File for a URL path inside root: the file itself, then <path>/index.html, then <path>.html. */
function resolveFile(root, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return undefined;
  }

  for (const candidate of [decoded, path.join(decoded, "index.html"), `${decoded}.html`]) {
    const file = path.join(root, path.normalize(candidate));
    // Never serve anything outside the output directory.
    if (!file.startsWith(root + path.sep)) return undefined;
    if (fs.existsSync(file) && fs.statSync(file).isFile()) return file;
  }

  return undefined;
}

/** Sends a file, gzip-compressed for text files when the client accepts it. */
function sendFile(req, res, file, status = 200) {
  const gzip = COMPRESSIBLE.has(path.extname(file)) && /\bgzip\b/.test(req.headers["accept-encoding"] ?? "");
  res.writeHead(status, {
    "Content-Type": CONTENT_TYPES[path.extname(file)] ?? "application/octet-stream",
    Vary: "Accept-Encoding",
    ...(gzip && { "Content-Encoding": "gzip" }),
  });
  if (req.method === "HEAD") {
    res.end();
    return;
  }

  const stream = fs.createReadStream(file);
  if (gzip) stream.pipe(zlib.createGzip()).pipe(res);
  else stream.pipe(res);
}

/** Static mode (no Astro server): the file of the address (resolveFile), else 404.html. */
function staticHandler(root) {
  return (req, res, pathname, file) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { Allow: "GET, HEAD" }).end();
      return;
    }

    // One URL form (trailingSlash "never"): /contact/ → /contact
    if (pathname.length > 1 && pathname.endsWith("/")) {
      res.writeHead(301, { Location: pathname.replace(/\/+$/, "") }).end();
      return;
    }

    sendFile(req, res, file ?? path.join(root, "404.html"), file ? 200 : 404);
  };
}

const astroHandler = fs.existsSync(entry) ? (await import(pathToFileURL(entry).href)).handler : undefined;
const serveStatic = astroHandler ? undefined : staticHandler(outDir);
const publicDir = astroHandler ? path.join(outDir, "client") : outDir;

/** The only request with a body is the contact form (text fields); the Astro adapter alone would take 1 GB. */
const BODY_MAX = 64 * 1024;

const server = http.createServer((req, res) => {
  let pathname;
  try {
    ({ pathname } = new URL(req.url ?? "/", "http://localhost"));
  } catch {
    // Anyone can send "GET //", which is not a URL: uncaught, it stopped the whole server.
    res.writeHead(400, securityHeaders).end();
    return;
  }

  // A chunked body has no length to check; browsers always send one with a form.
  if (req.headers["transfer-encoding"] || Number(req.headers["content-length"] ?? 0) > BODY_MAX) {
    res.writeHead(413, { ...securityHeaders, Connection: "close" }).end();
    return;
  }

  // All pages are prerendered, so images are generated at build time.
  // The on-demand image endpoint would let anyone trigger expensive re-encoding.
  if (pathname.startsWith("/_image")) {
    res.writeHead(404, securityHeaders).end();
    return;
  }

  for (const [name, value] of Object.entries(securityHeaders)) {
    res.setHeader(name, value);
  }

  const file = req.method === "GET" || req.method === "HEAD" ? resolveFile(publicDir, pathname) : undefined;
  // An address without a file (a 404, the API) gets the 404 page's policy; a page Astro renders on demand brings its
  // own header, which wins. A preview build keeps the editor's frame-ancestors alone (securityHeaders).
  const page = file ?? path.join(publicDir, "404.html");
  if (!editorOrigin && page.endsWith(".html")) res.setHeader("Content-Security-Policy", policyOf(page));

  const cacheControl = cacheControlFor(pathname);

  if (cacheControl) {
    const setHeader = res.setHeader.bind(res);
    setHeader("Cache-Control", cacheControl);
    // Keep our value when the static file handler tries to set its own.
    res.setHeader = (name, value) => (name.toLowerCase() === "cache-control" ? res : setHeader(name, value));
  }

  if (!astroHandler) {
    serveStatic(req, res, pathname, file);
    return;
  }

  // Astro server (contact mode "local"): built CSS/JS and other text assets are sent from the
  // client folder here, gzip-compressed like the Caddy sites (Astro's handler does not compress);
  // pages, the API and 404s stay with Astro.
  const extension = file ? path.extname(file) : "";
  if (COMPRESSIBLE.has(extension) && extension !== ".html") sendFile(req, res, file);
  else astroHandler(req, res);
});

server.listen(port, host, () => {
  // The real port (port 0: a free one); scripts/site/lib.ts serve() takes the URL from this line.
  console.log(`Server listening on http://${host}:${server.address().port} (${astroHandler ? "Astro server" : "static files"})`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
