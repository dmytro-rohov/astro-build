import type { APIContext } from "astro";
import { noindex, site } from "virtual:site";
import { hasSitemap } from "@/config/indexing";
import { normalizeRobotsTxt } from "@/site/robots";

export const prerender = true;

/**
 * robots.txt. v3.12: a SITE_NOINDEX build has no sitemap; crawling stays allowed, as only a crawled page shows its
 * noindex. v3.27: a published site's own text (meta.seo.robotsTxt, checked by the schema) is served as written;
 * without it the default allows everything and names the sitemap when there is one; /api/ is blocked only where the
 * site has one (contact mode "local").
 */
export function GET({ site: origin }: APIContext) {
  const own = site.meta.seo.robotsTxt;
  if (own !== undefined && !noindex) {
    return new Response(normalizeRobotsTxt(own), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }

  const sitemapUrl = new URL("/sitemap-index.xml", origin);
  const tail = [
    // v3.31: where AI assistants find the site's pages as Markdown (src/site/agent-pages.ts), a comment for people.
    ...(noindex || site.meta.seo.noindex ? [] : [`# For AI assistants: ${new URL("/llms.txt", origin).href}`]),
    ...(hasSitemap(noindex, site.meta.seo) ? [`Sitemap: ${sitemapUrl.href}`] : []),
  ];
  const body = [
    "User-agent: *",
    "Allow: /",
    ...(site.contact.mode === "local" ? ["Disallow: /api/"] : []),
    "",
    ...(tail.length ? [...tail, ""] : []),
  ].join("\n");

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}
