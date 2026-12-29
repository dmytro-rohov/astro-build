#!/usr/bin/env bash
# Builds the demo in contact.mode "remote" and checks that the result is a
# purely static site: no Node server, no /api/contact, the form posts to the
# form service with siteId, the CSP allows that origin, and server.mjs serves
# the files with the security headers (v3.37: the CSP among them).
set -uo pipefail

SITE=".generated/remote-demo"
OUT=".generated/remote-dist"
PORT=4591
ENDPOINT="https://forms.example.com/v1/submit"

rm -rf "$SITE" "$OUT"
mkdir -p "$SITE"
cp -r sites/_demo/assets "$SITE/"
node -e '
  const fs = require("fs");
  const site = JSON.parse(fs.readFileSync("sites/_demo/site.json", "utf8"));
  site.siteId = "remote-demo";
  site.contact = { mode: "remote", endpoint: process.argv[1] };
  site.meta.indexNow = "f3a9c1e7b2d84a6f9e0c5b1d7a3e8f42";
  fs.writeFileSync(process.argv[2] + "/site.json", JSON.stringify(site));
' "$ENDPOINT" "$SITE"

fail() { echo "FAIL: $1"; [ -n "${PID:-}" ] && kill "$PID" 2>/dev/null; exit 1; }

npx tsx scripts/site/build.ts --site "$SITE" --out "$OUT" >/dev/null 2>&1 || fail "build failed"

[ -e "$OUT/server/entry.mjs" ] && fail "remote build contains a Node server"
[ -f "$OUT/index.html" ] || fail "no static index.html"
grep -q "action=\"$ENDPOINT\"" "$OUT/contact/index.html" || fail "form does not post to the form service"
grep -q 'name="siteId" value="remote-demo"' "$OUT/contact/index.html" || fail "form does not send siteId"
grep -q "form-action 'self' https://forms.example.com" "$OUT/contact/index.html" || fail "CSP does not allow the form service"
# v3.36.3: the files only some sites have (src/site/routes): the IndexNow key and the blog's feed.
[ "$(cat "$OUT/f3a9c1e7b2d84a6f9e0c5b1d7a3e8f42.txt")" = "f3a9c1e7b2d84a6f9e0c5b1d7a3e8f42" ] || fail "no IndexNow key file"
grep -q "<rss " "$OUT/rss.xml" || fail "no rss.xml"
# v3.28.4: the footer's year renews itself (its element and script), and no comment ships but the signature.
grep -q '<span data-year>' "$OUT/index.html" || fail "no [data-year] in the footer"
grep -q '\[data-year\]' "$OUT/index.html" || fail "no script for the footer's year"
[ "$(grep -o '<!--' "$OUT/index.html" | wc -l)" = "1" ] || fail "a comment other than the signature in the page"

OUT_DIR="$OUT" PORT=$PORT HOST=localhost node server.mjs >/dev/null 2>&1 &
PID=$!
for _ in $(seq 1 20); do curl -fs -o /dev/null "http://localhost:$PORT/" && break; sleep 0.5; done

headers=$(curl -fsI "http://localhost:$PORT/contact")
grep -qi "^x-frame-options: DENY" <<<"$headers" || fail "security headers missing in static mode"
# v3.37: the page's policy as a header too, and security.txt with the site's own address.
grep -qi "^content-security-policy: .*form-action 'self' https://forms.example.com.*; frame-ancestors 'none'" <<<"$headers" || fail "the page's policy is not sent as a header"
grep -q "^Contact: mailto:hello@example.com$" "$OUT/.well-known/security.txt" || fail "no security.txt with the site's address"
[ "$(curl -s -o /dev/null -w '%{http_code}' "http://localhost:$PORT/api/contact")" = "404" ] || fail "/api/contact exists in remote mode"
[ "$(curl -s -o /dev/null -w '%{http_code}' "http://localhost:$PORT/nope")" = "404" ] || fail "missing page is not 404"
[ "$(curl -s -o /dev/null -w '%{http_code}' "http://localhost:$PORT/contact/")" = "301" ] || fail "trailing slash not redirected"
[ "$(curl -s -o /dev/null -w '%{http_code}' --path-as-is "http://localhost:$PORT/../package.json")" = "404" ] || fail "path traversal not blocked"

kill "$PID"
echo "Remote mode check passed: static output, form → $ENDPOINT, headers OK."
