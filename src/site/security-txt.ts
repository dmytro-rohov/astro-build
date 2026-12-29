/**
 * v3.37: /.well-known/security.txt (RFC 9116): where to report a security problem of the site.
 * Who that is: meta.securityContact, whoever runs the site technically (the Factory or an agency: the owner of a
 * hairdresser's site cannot fix its server), else the site's own public address, business.email. A site with neither
 * has no file (astro.config.mjs does not add the route), nor has a SITE_NOINDEX build (the previews).
 */
import type { Site } from "./schema/site";

export const SECURITY_TXT = "/.well-known/security.txt";

type ContactSite = { meta: Pick<Site["meta"], "securityContact">; business: Pick<Site["business"], "email"> };

/** The Contact field's address (mailto: or https:), or undefined when the site has none. */
export function securityContact({ meta, business }: ContactSite): string | undefined {
  const contact = meta.securityContact ?? business.email;
  if (!contact) return undefined;
  return /^https:/i.test(contact) ? new URL(contact).href : `mailto:${contact}`;
}

const DAY = 86_400_000;
/** RFC 9116 asks for less than a year; every build renews it. */
const VALID_DAYS = 360;

/** The file's text; `origin` is the site's own address (Canonical only over https, as the RFC wants it). */
export function securityTxt(site: ContactSite & Pick<Site, "lang">, origin: URL | undefined, now = new Date()): string {
  const expires = new Date(now.getTime() + VALID_DAYS * DAY).toISOString().slice(0, 10);

  return [
    `Contact: ${securityContact(site)}`,
    `Expires: ${expires}T00:00:00Z`,
    // The owner reads the site's language; without the line a reporter writes in English (whoever runs the site).
    ...(site.meta.securityContact ? [] : [`Preferred-Languages: ${site.lang}`]),
    ...(origin?.protocol === "https:" ? [`Canonical: ${new URL(SECURITY_TXT, origin).href}`] : []),
    "",
  ].join("\n");
}
