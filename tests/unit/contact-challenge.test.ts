// v3.27.2: the form service's challenge as the form solves it (src/lib/contact/challenge.ts): where it asks, what it
// takes, the smallest nonce that fits, and a form that goes without when there is no challenge to solve.
import { createHash } from "node:crypto";
import { afterEach, describe, expect, test, vi } from "vitest";
import { challengeUrl, leadingZeroBits, MAX_DIFFICULTY, parseChallenge, provideProof, solveChallenge } from "../../src/lib/contact/challenge";

const zeroBits = (text: string) => leadingZeroBits(createHash("sha256").update(text, "utf8").digest());

describe("the challenge", () => {
  test("asked for on the form service's origin, for the site's id", () => {
    expect(challengeUrl("https://forms.example.com/v1/submit", "salon-anna")).toBe("https://forms.example.com/v1/challenge?site=salon-anna");
    expect(challengeUrl("https://api.example.com:8443/forms/submit?x=1", "a b")).toBe("https://api.example.com:8443/v1/challenge?site=a+b");
  });

  test("the answer: a token and a whole difficulty the form can solve", () => {
    expect(parseChallenge({ token: "abc.def", difficulty: 14, extra: 1 })).toEqual({ token: "abc.def", difficulty: 14 });
    expect(parseChallenge({ token: "abc", difficulty: 0 })).toEqual({ token: "abc", difficulty: 0 });
    for (const answer of [null, "abc", {}, { token: "", difficulty: 14 }, { token: "abc" }, { token: "abc", difficulty: 14.5 }, { token: "abc", difficulty: -1 },
      { token: "abc", difficulty: MAX_DIFFICULTY + 1 }, { token: "abc", difficulty: "14" }, { token: 3, difficulty: 14 }, { token: "x".repeat(2049), difficulty: 1 }]) {
      expect(parseChallenge(answer), JSON.stringify(answer)).toBeUndefined();
    }
  });

  test("leading zero bits of a hash", () => {
    expect(leadingZeroBits(new Uint8Array([0x80]))).toBe(0);
    expect(leadingZeroBits(new Uint8Array([0x01, 0xff]))).toBe(7);
    expect(leadingZeroBits(new Uint8Array([0x00, 0x00, 0x10]))).toBe(19);
    expect(leadingZeroBits(new Uint8Array([0x00, 0x00]))).toBe(16);
  });

  test("the smallest nonce whose SHA-256 of \"<token>:<nonce>\" has the difficulty's zero bits", async () => {
    for (const [token, difficulty] of [["tok-1", 10], ["żółw:ąę", 8], ["abc", 0]] as const) {
      const nonce = await solveChallenge({ token, difficulty });
      expect(zeroBits(`${token}:${nonce}`)).toBeGreaterThanOrEqual(difficulty);
      for (let smaller = 0; smaller < nonce; smaller++) expect(zeroBits(`${token}:${smaller}`)).toBeLessThan(difficulty);
    }
    // Batches of any size find the same one.
    expect(await solveChallenge({ token: "tok-1", difficulty: 10 }, undefined, 7)).toBe(await solveChallenge({ token: "tok-1", difficulty: 10 }));
  });
});

describe("the proof the form sends", () => {
  afterEach(() => vi.unstubAllGlobals());

  test("fetched without cookies, solved, as the fields challenge and nonce", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ token: "signed.token", difficulty: 9 }), { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    const proof = await provideProof("https://forms.example.com/v1/challenge?site=demo");
    expect(proof?.challenge).toBe("signed.token");
    expect(zeroBits(`signed.token:${proof?.nonce}`)).toBeGreaterThanOrEqual(9);
    expect(fetch).toHaveBeenCalledWith("https://forms.example.com/v1/challenge?site=demo", expect.objectContaining({ credentials: "omit", cache: "no-store" }));
  });

  test("no challenge to solve (an older service, an error, a wrong answer, no network): none, the form goes without", async () => {
    for (const answer of [
      async () => new Response("Not found", { status: 404 }),
      async () => new Response(JSON.stringify({ token: "t", difficulty: 14 }), { status: 500 }),
      async () => new Response("<html>", { status: 200 }),
      async () => new Response(JSON.stringify({ token: "t", difficulty: 99 }), { status: 200 }),
      async () => { throw new TypeError("Failed to fetch"); },
    ]) {
      vi.stubGlobal("fetch", vi.fn(answer));
      expect(await provideProof("https://forms.example.com/v1/challenge?site=demo")).toBeUndefined();
    }
  });
});
