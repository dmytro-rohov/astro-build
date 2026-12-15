#!/usr/bin/env bash
# v3.27.1: the site's own button CSS (theme.customCss.buttons) in a real build. Valid CSS is in the built style sheet,
# after the engine's button styles, in the last cascade layer (custom.buttons, after the layer order that puts "custom"
# last), never in an inline <style>. CSS that fails the check is left out with a warning, and the build still succeeds.
set -uo pipefail

SITE=".generated/custom-css-site"
OUT=".generated/custom-css-dist"
LOG=".generated/custom-css-build.log"

fail() { echo "FAIL: $1"; exit 1; }

# The demo site with theme.customCss.buttons = $1.
make_site() {
  rm -rf "$SITE"
  mkdir -p "$SITE"
  cp -r sites/_demo/assets "$SITE/"
  node -e '
    const fs = require("fs");
    const site = JSON.parse(fs.readFileSync("sites/_demo/site.json", "utf8"));
    site.siteId = "custom-css-demo";
    site.theme = { ...site.theme, customCss: { buttons: process.argv[1] } };
    fs.writeFileSync(process.argv[2] + "/site.json", JSON.stringify(site));
  ' "$1" "$SITE"
}

# The demo's local contact mode builds a server too: the pages and style sheets are in client/.
build() {
  mkdir -p .generated
  npx tsx scripts/site/build.ts --site "$SITE" --out "$OUT" >"$LOG" 2>&1 || { tail -40 "$LOG"; fail "$1"; }
  DIST="$OUT"
  [ -d "$OUT/client" ] && DIST="$OUT/client"
}

# Valid CSS.
make_site '.button--primary:hover { letter-spacing: 0.0625em; }
@keyframes button-shine { from { opacity: 1 } to { opacity: 0.85 } }'
build "the build with valid CSS failed"

file=$(grep -l '@layer custom.buttons{' "$DIST"/_astro/*.css | head -1)
[ -n "$file" ] || fail "no @layer custom.buttons in the built style sheets"
css=$(cat "$file")
grep -q 'letter-spacing:.0625em' <<<"$css" || fail "the rule is not in the built style sheet"
grep -q '.button--primary:hover:not(.site-header \*){letter-spacing:.0625em}' <<<"$css" || fail "the rule is not scoped out of the header"
grep -q '@keyframes button-shine' <<<"$css" || fail "the keyframes are not in the built style sheet"
# The layers in the order they first appear (the minifier may drop the order rule once the blocks keep it): "custom"
# last, after "motion"; the site CSS after the engine's button styles in the file too.
node -e '
  const css = require("fs").readFileSync(process.argv[1], "utf8");
  const layers = [];
  for (const [, names] of css.matchAll(/@layer\s+([\w.,\s-]+?)\s*[;{]/g)) {
    for (const name of names.split(",")) {
      const top = name.trim().split(".")[0];
      if (top && !layers.includes(top)) layers.push(top);
    }
  }
  if (layers.at(-1) !== "custom" || !layers.includes("motion")) { console.error(`FAIL: the layer custom is not the last one (${layers.join(", ")})`); process.exit(1); }
  if (css.indexOf(".button--primary{") > css.indexOf("@layer custom.buttons{")) { console.error("FAIL: the site CSS comes before the engine button styles"); process.exit(1); }
' "$file" || exit 1
grep -q "$(basename "$file")" "$DIST/index.html" || fail "the page does not link the style sheet with the site CSS"
grep -q 'button-shine' "$DIST/index.html" && fail "the site CSS is inline in the page"

# CSS that fails the check: left out, with a warning, the build goes on.
make_site 'body { display: none }'
build "the build with refused CSS failed (it must only leave the CSS out)"
grep -q 'theme.customCss.buttons: left out' "$LOG" || fail "no warning in the build output"
grep -q -e 'custom.buttons{' -e 'body{display:none}' "$DIST"/_astro/*.css && fail "refused CSS is in the built style sheet"

echo "Custom button CSS check passed: valid CSS in the built style sheet (layer custom.buttons, last), refused CSS left out with a warning."
