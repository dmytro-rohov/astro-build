/**
 * v3.27.2: the form service's spam check, without cookies or third parties (contact.mode "remote" only). Once the
 * visitor first touches the form it asks the service for a signed challenge (GET <the service's origin>/v1/challenge
 * ?site=<siteId>, answered { token, difficulty }), finds the smallest nonce whose SHA-256 of "<token>:<nonce>" starts
 * with `difficulty` zero bits (a moment of work for a visitor, a cost for a bot sending thousands) and sends both
 * with the message (the fields challenge and nonce). The service also judges the time between the token's issue and
 * the message. The visitor sees none of it; a service without challenges (or out of reach) gets the form without them.
 */

/** A challenge as the service gives it: an opaque token and how many leading zero bits its hash must have. */
export type Challenge = { token: string; difficulty: number };

/** What goes with the message: the fields challenge and nonce. */
export type ChallengeProof = { challenge: string; nonce: string };

/** The hardest challenge the form solves (some 16 million hashes on average); a harder one is not solved, the form goes without. */
export const MAX_DIFFICULTY = 24;
/** The longest token taken (the service's tokens are far shorter). */
const MAX_TOKEN = 2048;

/** Where the form asks for its challenge: /v1/challenge on the form service's origin, with the site's id. */
export function challengeUrl(endpoint: string, siteId: string): string {
  const url = new URL("/v1/challenge", endpoint);
  url.searchParams.set("site", siteId);
  return url.href;
}

/** The service's answer, checked: a token and a whole difficulty the form can solve; undefined for anything else. */
export function parseChallenge(value: unknown): Challenge | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const { token, difficulty } = value as Record<string, unknown>;
  if (typeof token !== "string" || !token || token.length > MAX_TOKEN) return undefined;
  if (typeof difficulty !== "number" || !Number.isInteger(difficulty) || difficulty < 0 || difficulty > MAX_DIFFICULTY) return undefined;
  return { token, difficulty };
}

/** How many zero bits a hash starts with. */
export function leadingZeroBits(hash: Uint8Array): number {
  let bits = 0;
  for (const byte of hash) {
    if (byte !== 0) return bits + Math.clz32(byte) - 24;
    bits += 8;
  }
  return bits;
}

type Digest = (data: Uint8Array<ArrayBuffer>) => Promise<ArrayBuffer>;
const sha256: Digest = (data) => crypto.subtle.digest("SHA-256", data);

/**
 * The smallest nonce (0, 1, 2…) whose SHA-256 of the UTF-8 "<token>:<nonce>" starts with `difficulty` zero bits. In
 * batches of `batch` hashes; between them the page gets the main thread back, so a visitor typing notices nothing.
 * 1024 a batch: about 70 hashes a millisecond in Chrome (256: 27, the browser's pause between them weighs more), so 14
 * bits (16384 hashes on average) take a quarter of a second on a laptop.
 */
export async function solveChallenge({ token, difficulty }: Challenge, digest: Digest = sha256, batch = 1024): Promise<number> {
  const encoder = new TextEncoder();
  for (let start = 0; ; start += batch) {
    const hashes = await Promise.all(Array.from({ length: batch }, (_, index) => digest(encoder.encode(`${token}:${start + index}`))));
    // The hashes come back in the order of their nonces: the first one that fits is the smallest.
    const found = hashes.findIndex((hash) => leadingZeroBits(new Uint8Array(hash)) >= difficulty);
    if (found >= 0) return start + found;
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

/**
 * A challenge fetched (no cookies, never from the cache) and solved, ready to go with the message; undefined when there
 * is none to send (a service without challenges, out of reach or slow, an answer that is not one, no Web Crypto): the
 * form is sent without it, the visitor is never held back.
 */
export async function provideProof(url: string, timeout = 10_000): Promise<ChallengeProof | undefined> {
  try {
    const signal = typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(timeout) : undefined;
    const response = await fetch(url, { credentials: "omit", cache: "no-store", signal });
    const challenge = response.ok ? parseChallenge(await response.json()) : undefined;
    return challenge ? { challenge: challenge.token, nonce: String(await solveChallenge(challenge)) } : undefined;
  } catch {
    return undefined;
  }
}
