/** v3.37: /.well-known/security.txt (src/site/security-txt.ts); added by astro.config.mjs when the site has an address. */
import type { APIContext } from "astro";
import { site } from "virtual:site";
import { securityTxt } from "@/site/security-txt";

export const prerender = true;

export function GET({ site: origin }: APIContext) {
  return new Response(securityTxt(site, origin), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
