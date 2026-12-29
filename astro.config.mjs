// @ts-check
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "astro/config";
import { loadEnv } from "vite";
import node from "@astrojs/node";
import sitemap from "@astrojs/sitemap";
import {
  noindexPaths,
  normalizePath,
  parseNoindex,
  sitemapExcludedPaths,
} from "./src/config/indexing.ts";
import { loadSite, resolveSiteDir, SiteValidationError } from "./src/site/loader.ts";
import { siteVitePlugin } from "./src/site/vite-plugin.ts";
import { CSS_TARGET } from "./src/site/css-target.ts";
import { cspForSite } from "./src/site/csp.ts";
import { previewEditorOrigin } from "./src/site/editor-bridge.ts";
import { sitemapDates } from "./src/site/sitemap.ts";
import { writeAgentPages } from "./src/site/agent-pages.ts";
import { securityContact, SECURITY_TXT } from "./src/site/security-txt.ts";

const env = loadEnv(process.env.NODE_ENV ?? "development", process.cwd(), "");

// The site to build: SITE_DIR (env or .env), the demo site by default.
const siteDir = resolveSiteDir(env.SITE_DIR || undefined);
process.env.SITE_DIR = siteDir;

let loaded;

try {
  loaded = loadSite(siteDir);
} catch (error) {
  if (error instanceof SiteValidationError) {
    // One readable line per problem, then stop the build.
    console.error(`\n✖ ${siteDir}\n${error.message}\n`);
    process.exit(1);
  }

  throw error;
}

const { site: siteData } = loaded;

// Pages marked noindex in site.json are also left out of the sitemap.
for (const page of siteData.pages) {
  if (page.seo.noindex) noindexPaths.push(page.slug);
}

// v3.9: so are blog posts marked noindex.
const blog = siteData.blog;
for (const post of blog?.posts ?? []) {
  if (blog && post.seo.noindex) noindexPaths.push(`${blog.path}/${post.slug}`);
}

const siteUrl = new URL(env.SITE_URL || siteData.meta.url || "http://localhost:4321");

// v3.27: indexable pages and posts left out of the sitemap: their own choice (seo.sitemap false) or a canonical elsewhere.
const ownEntries = [
  ...siteData.pages.map((page) => ({ path: page.slug, seo: page.seo })),
  ...(blog ? blog.posts.map((post) => ({ path: `${blog.path}/${post.slug}`, seo: post.seo })) : []),
];
for (const { path: entryPath, seo } of ownEntries) {
  const canonicalElsewhere = seo.canonical && seo.canonical !== new URL(entryPath, siteUrl).href;
  if (seo.sitemap === false || canonicalElsewhere) sitemapExcludedPaths.push(entryPath);
}
// v3.18: the URL the build is given (SITE_URL, else meta.url), "" when it falls back to localhost: the footer's
// report link names the site by its host only when the build knows it (src/site/signature.ts reportUrl).
const givenSiteUrl = env.SITE_URL || siteData.meta.url ? siteUrl.origin : "";

// v3.12: <lastmod> where the site knows when a page changed (src/site/sitemap.ts).
const lastmod = sitemapDates(siteData);

// Analytics: site.json analytics.gaId; PUBLIC_GA_MEASUREMENT_ID overrides it (test builds).
const gaId = env.PUBLIC_GA_MEASUREMENT_ID || siteData.analytics.gaId || "";
// v3.6: PREVIEW_EDITOR_ORIGIN (e.g. https://factory.mytko.dev) makes a preview build for the
// factory editor, with the editor bridge (src/components/EditorBridge.astro). Never set in production.
let editorOrigin;

try {
  editorOrigin = previewEditorOrigin(env.PREVIEW_EDITOR_ORIGIN);
} catch (error) {
  console.error(`\n✖ ${error instanceof Error ? error.message : error}\n`);
  process.exit(1);
}

// v3.19: a preview build may frame the editor (its panel beside the preview in its own tab).
const csp = cspForSite(siteData, gaId, editorOrigin);

// v3.12: SITE_NOINDEX=1 builds a site for no search engine (the factory's previews): noindex on every
// page, no canonical, no sitemap (src/config/indexing.ts).
let noindex;

try {
  noindex = parseNoindex(env.SITE_NOINDEX);
} catch (error) {
  console.error(`\n✖ ${error instanceof Error ? error.message : error}\n`);
  process.exit(1);
}

// contact.mode "local": Node server with /api/contact. "remote": a purely static
// site (no adapter) whose form posts to the shared form service.
const isLocalContact = siteData.contact.mode === "local";
const protocol = siteUrl.protocol.replace(":", "");
const hostname = siteUrl.hostname.replace(/^www\./, "");
const isLocalhost = ["localhost", "127.0.0.1"].includes(hostname);

const allowedDomains = isLocalhost
  ? [{ protocol, hostname }]
  : [
      { protocol, hostname },
      { protocol, hostname: `www.${hostname}` },
    ];

/**
 * v3.12: @astrojs/sitemap writes the home page as "https://host" (trailingSlash "never"); its canonical link is
 * "https://host/". Listed after the sitemap integration, so it runs once the sitemap files are written.
 * @type {import("astro").AstroIntegration}
 */
const sitemapHome = {
  name: "mytko-sitemap-home",
  hooks: {
    "astro:build:done": async ({ dir }) => {
      const outDir = fileURLToPath(dir);
      const home = `<loc>${siteUrl.origin}</loc>`;

      for (const file of (await readdir(outDir)).filter((name) => /^sitemap-\d+\.xml$/.test(name))) {
        const xml = await readFile(path.join(outDir, file), "utf8");
        if (xml.includes(home)) await writeFile(path.join(outDir, file), xml.replace(home, `<loc>${siteUrl.origin}/</loc>`));
      }
    },
  },
};

/**
 * v3.31: the site for AI assistants (src/site/agent-pages.ts): <page>.md beside every indexable page and /llms.txt,
 * written from the built HTML. Only a build search engines may index: never SITE_NOINDEX (the previews) nor a site
 * kept out of search (meta.seo.noindex). Nothing shows on the site itself.
 * @type {import("astro").AstroIntegration}
 */
const agentPages = {
  name: "mytko-agent-pages",
  hooks: {
    "astro:build:done": async ({ dir, logger }) => {
      if (noindex || siteData.meta.seo.noindex) return;
      const written = await writeAgentPages(fileURLToPath(dir), siteUrl.origin, { name: siteData.meta.name, blogPath: siteData.blog?.path });
      logger.info(`pages for AI assistants: ${written.length ? `${written.length - 1} Markdown pages and /llms.txt` : "none"}`);
    },
  },
};

export default defineConfig({
  site: siteUrl.origin,
  // Build output; `npm run site:build -- --out <dir>` sets OUT_DIR.
  outDir: env.OUT_DIR || "./dist",
  // Pages are prerendered at build time (fast, cacheable, images generated once).
  // Routes with `export const prerender = false` (the contact API) run on demand.
  output: "static",
  // One URL form everywhere: canonical, sitemap and links have no trailing slash.
  trailingSlash: "never",

  adapter: isLocalContact ? node({ mode: "standalone" }) : undefined,

  vite: {
    plugins: [siteVitePlugin(siteDir, { gaId, editorOrigin, noindex, siteUrl: givenSiteUrl })],
    // v3.14: the CSS minifier gets the browsers written out (src/site/css-target.ts), or it folds
    // animation-timeline into the animation shorthand and browsers drop the whole declaration.
    build: { cssTarget: CSS_TARGET },
    server: {
      // SITE_DIR may live outside the project (client sites repository).
      fs: { allow: [process.cwd(), siteDir] },
    },
    resolve: {
      alias: {
        // Assets of the site being built.
        "@site": siteDir,
        "@": "/src",
        "@components": "/src/components",
        "@styles": "/src/styles",
        "@scripts": "/scripts",
        "@assets": "/src/assets",
      },
    },
  },

  // No Markdown code blocks in the starter; Shiki's inline styles conflict with CSP.
  markdown: {
    syntaxHighlight: false,
  },

  integrations: [
    {
      name: "mytko-routes",
      hooks: {
        "astro:config:setup": ({ injectRoute }) => {
          if (isLocalContact) {
            injectRoute({ pattern: "/api/contact", entrypoint: "./src/site/routes/contact-api.ts", prerender: false });
          }
          // v3.36.3: files only some sites have, each at its own address. As pages/[name].txt.ts and pages/[name].xml.ts
          // they matched every address of that kind, and Astro's server answered a missing one with a 500.
          if (blog?.posts.length) {
            injectRoute({ pattern: "/rss.xml", entrypoint: "./src/site/routes/rss.ts", prerender: true });
          }
          if (siteData.meta.indexNow && !noindex) {
            injectRoute({ pattern: `/${siteData.meta.indexNow}.txt`, entrypoint: "./src/site/routes/indexnow.ts", prerender: true });
          }
        },
      },
    },
    // v3.37: where to report a security problem, on a published site with an address for it (never a preview).
    {
      name: "mytko-security-txt",
      hooks: {
        "astro:config:setup": ({ injectRoute }) => {
          if (!noindex && securityContact(siteData)) {
            injectRoute({ pattern: SECURITY_TXT, entrypoint: "./src/site/routes/security-txt.ts", prerender: true });
          }
        },
      },
    },
    // v3.12: a SITE_NOINDEX build writes no sitemap at all. v3.27: neither does a site kept out of search
    // (meta.seo.noindex) or one whose sitemap is switched off (meta.seo.sitemap false).
    ...(noindex || siteData.meta.seo.noindex || !siteData.meta.seo.sitemap
      ? []
      : [
          sitemap({
            filter: (page) => {
              const pathname = normalizePath(new URL(page).pathname);

              return ![...noindexPaths, ...sitemapExcludedPaths].includes(pathname);
            },
            // v3.12: lastmod where the site knows the date.
            serialize: (item) => {
              const date = lastmod.get(normalizePath(new URL(item.url).pathname));

              return date ? { ...item, lastmod: date } : item;
            },
          }),
          sitemapHome,
        ]),
    agentPages,
  ],

  security: {
    checkOrigin: true,
    allowedDomains,

    // Content Security Policy from site.json (src/site/csp.ts). Astro adds hashes
    // for its own scripts and styles, so inline code needs no 'unsafe-inline'.
    csp: {
      directives: csp.directives,
      scriptDirective: {
        resources: csp.scriptResources,
        hashes: csp.scriptHashes,
      },
      ...(csp.styleResources.length ? { styleDirective: { resources: csp.styleResources } } : {}),
    },
  },
});
