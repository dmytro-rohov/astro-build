/**
 * v3.27: the publisher's SEO controls shared by pages (site.ts PageSchema) and blog posts (blog.ts PostSchema): own
 * JSON-LD nodes, robots directives, canonical, sitemap entry, sharing texts. Kept apart so both schemas import them
 * without importing each other.
 */
import { z } from "zod";
import { jsonLdProblems } from "../jsonld";
import { SEO_TITLE_MAX } from "../seo";
import { HttpsUrl, text } from "./fields";

/**
 * v3.27: a site's or a page's own schema.org nodes (src/site/jsonld.ts), added to the page's @graph after the
 * engine's own. Only what the page really shows: never ratings, reviews or prices that are not on it.
 */
export const JsonLdNodes = z
  .array(z.record(z.string(), z.unknown()))
  .min(1)
  .superRefine((nodes, context) => {
    for (const message of jsonLdProblems(nodes)) context.addIssue({ code: "custom", message });
  })
  .describe("v3.27: extra schema.org JSON-LD nodes (objects with @type), added to the page's @graph. Only facts the page shows.");

/** v3.27: optional robots directives of a page (src/site/robots.ts robotsContent). */
export const RobotsDirectivesSchema = z
  .strictObject({
    nofollow: z.boolean().optional(),
    noarchive: z.boolean().optional(),
    nosnippet: z.boolean().optional(),
    noimageindex: z.boolean().optional(),
    maxSnippet: z.number().int().min(-1).max(10_000).optional(),
    maxImagePreview: z.enum(["none", "standard", "large"]).optional(),
  })
  .describe("v3.27: robots directives on top of index/noindex: nofollow, noarchive, nosnippet, noimageindex, max-snippet, max-image-preview.");

/** The controls of a page or a post (spread into its `seo` object). */
export const SeoControls = {
  canonical: HttpsUrl.optional().describe(
    "v3.27: the canonical URL when it is not the page itself (an absolute https URL, another domain allowed). " +
      "Default: its own address. A page or post whose canonical is elsewhere is left out of the sitemap.",
  ),
  robots: RobotsDirectivesSchema.optional(),
  sitemap: z.boolean().optional().describe("v3.27: false leaves an indexable page or post out of the sitemap (default: in it)."),
  social: z
    .strictObject({
      title: text(SEO_TITLE_MAX).optional(),
      description: text(300).optional(),
    })
    .optional()
    .describe("v3.27: og:title / og:description (and X's) when sharing should say something else than search results."),
  jsonLd: JsonLdNodes.optional(),
};
