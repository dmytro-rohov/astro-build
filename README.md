# Astro Starter v3.1

A website engine for small business sites: one `site.json` (content, business data,
theme, layout) in, a fast, accessible, secure static site out. Built for an
orchestrator (Mytko Website Factory) that turns a client brief into two clearly
different designs from the same content — but just as usable by hand.

- **19 section types, 112 variants**, 8 navbars, 8 footers and 7 blog post layouts, all validated by Zod schemas
- **149 Lucide icons** for small businesses (per-site sprite), embeds (maps, Calendly, video) loaded on click
- **8 archetypes** (style presets) × brand accent with automatic WCAG AA correction,
  12 local font pairs (Latin, Latin Extended, Cyrillic), light / dark / auto schemes
- SEO and JSON-LD from business data (opening hours, address, FAQ), GDPR cookie banner,
  CSP without `unsafe-inline`, contact form — own Node API or any form service
- CLI for the orchestrator: validate, build (also into its own workspace), screenshots,
  `report.json` with axe and Lighthouse gates, `site:compare` for two designs of one brief,
  AI catalog and JSON Schema, schema migrations
- Tests on every change: Vitest unit tests, Playwright e2e + axe, Lighthouse, a generated
  min/max catalog in all archetypes, six realistic fixture sites, Docker smoke test

## Quick start

```bash
nvm use && npm ci
npm run dev                                                 # demo site (sites/_demo)
npm run site:preview -- --site sites/_fixtures/cafe-warm   # any other site
npm run site:report -- --site sites/_fixtures/cafe-warm    # build + quality report
```

A new site = a new directory with `site.json` and `assets/` (copy a fixture from
`sites/_fixtures/`). Run `npm run catalog` once to get `dist-catalog/site.schema.json`
for autocompletion in your editor (`"$schema"` in site.json points to it).

---

## Tech Stack

- Astro 7 (static output; Node adapter only for the local contact API)
- TypeScript, Zod 4 (schemas → types, validation, JSON Schema)
- SCSS / Sass with design tokens (OKLCH palettes generated per site)
- SVG sprite icons, local variable fonts (@fontsource, subset per language)
- Vitest, Playwright, axe-core, Lighthouse CI
- Docker + `server.mjs` (security and caching headers) for VPS deployment

---

## Project Structure

```txt
sites/
├─ _demo/             demo site (default SITE_DIR)
└─ _fixtures/         six realistic Polish sites: 3 businesses × 2 designs

src/
├─ site/              the engine: loader, schemas, registry, migrations, CSP, Vite plugin
│  ├─ schema/         site.json schema (fields, site, assets)
│  ├─ migrations/     schemaVersion migrations
│  └─ routes/         routes only some sites have: contact API, rss.xml, the IndexNow key (astro.config.mjs)
├─ sections/<type>/   schema.ts + one .astro per variant (+ _shared)
├─ layout/            navbar and footer schemas
├─ design-system/
│  ├─ archetypes/     8 style presets
│  ├─ theme/          palette generation, contrast, shape tokens
│  ├─ fonts/          font families and pairs
│  ├─ tokens/         core tokens
│  └─ utils/          tokens → SCSS (per site)
├─ components/        layout, UI, form and media primitives (Accordion, ContactForm…)
├─ layouts/           BaseLayout, Header, Navbar, Footer
├─ i18n/dictionaries/ one file per language (cs, de, en, es, fr, it, nl, pl, pt, ru, tr, uk)
├─ lib/contact/       contact form validation and delivery
├─ pages/             [...slug].astro (all site pages), privacy, contact results, 404/500
└─ styles/           main.scss (what every page needs), sections/<type>/ (one sheet per variant)

scripts/
├─ site/              CLI: validate, build, preview, screenshot, report, migrate,
│                     catalog, gallery, make-catalog, make-fixtures, test scripts
└─ build-*.ts|js      per-site system assets: tokens, fonts, icons, app icons, OG image

tests/unit/           Vitest (schemas, theme, fonts, CSP, migrations, catalog…)
tests/e2e/            Playwright (pages, a11y, cookies, contact, keyboard, security, editor bridge, site.spec)
```

---

## The site comes from `site.json`

The engine builds a website from **one data file**. All content and
configuration live in `SITE_DIR/site.json` (default `sites/_demo`); there is no
client content in `.astro` files.

```
sites/<site>/
  site.json            ← pages, sections, business data, theme, layout
  assets/assets.json   ← images: { "hero": { "file": "hero.jpg", "alt": "…" } }
  assets/hero.jpg
```

```bash
npm run site:validate -- --site <dir>               # schema, contrast, fonts, assets — no build
npm run site:build -- --site <dir> [--out <dir>]    # full build (default ./dist)
npm run site:preview -- --site <dir> [--port 4321]  # dev server with live reload
npm run site:screenshot -- --site <dir> [--out <dir>] [--no-build]  # desktop + mobile PNG of every page
npm run site:report -- --site <dir> [--out <dir>] [--no-lighthouse] [--no-screenshots]  # build + axe + Lighthouse + screenshots → report.json
npm run site:compare -- --site <dirA> --site <dirB> [--same-brand-accent] [--json]  # two designs of one brief differ enough?
npm run site:check-section -- --site <dir> --section <id> [--out <dir>] [--no-build]  # v3.13: gates of one section at 320/390/768/1440 → section.json
```

`--out` may point anywhere, also outside the project (the orchestrator's workspace): the
build runs in `.generated/staging` and is moved there; a contact-`local` build gets a
`node_modules` link so `OUT_DIR=<out> node server.mjs` runs from that folder.

`site:screenshot`, `site:report` and `gallery` serve the build on a free port, so several runs
can work in parallel (`--port <n>` or `SITE_PORT` for a fixed one). The URL comes from the
server's own "listening" line, and a server that exits (e.g. a taken port) fails the run — it
never measures another site.

`site:report` writes `<out>/report.json` for the orchestrator (default out:
`.generated/sites/<siteId>`): engine and schema version, validation issues and warnings
(legal review of the privacy template, missing data, accent adjustments), resolved theme,
per page axe violations, Lighthouse scores and screenshot paths, and the quality gates
(`build`, `a11y`, `lighthouse` ≥ 90/95/95/95, or `"skipped"` with `--no-lighthouse`). Exit code 1 when a gate fails; an invalid
site still gets a report with the readable issues.

- Schemas (Zod) in `src/site/schema/` and `src/sections/<type>/schema.ts` are the single
  source of truth for TS types, validation and the JSON Schema for AI (`npm run catalog`).
- **Content belongs to the section type**, a variant only adds props and lists the optional
  fields it shows — switching variants never loses content.
- `site.json` is untrusted input: links only `https:`, `mailto:`, `tel:`, site paths and
  anchors; rich text is a small Markdown-like subset (`**bold**`, `*italic*`, `[text](/link)`)
  rendered by the engine, never HTML. Secrets stay in environment variables.
- Every page comes from `pages[]` (`src/pages/[...slug].astro`); the first section renders
  the page's only `<h1>`. Engine pages (privacy, contact results, 404/500, API)
  use reserved slugs that site.json cannot take.
- **Strict:** unknown keys are errors (a typo such as `"titel"` never disappears silently);
  text must not contain control or bidi-override characters; asset file names are lowercase.
- Section ids are also DOM ids and cannot take the engine's own (`main-content`,
  `navbar-menu`, `contact-name`…). At most one `contact` and one `faq` section per page.
  Every `href` to `/#id` or `/page#id` (menu, buttons, footer) must hit a section id.
- **The menu** (`navigation.auto`, the default; `src/site/menu.ts`): a site of several pages lists
  its pages (`pages[].nav`). v3.10: a one-page site (one page besides the blog's) lists that page's
  sections as anchors (`/#id`), on computers and in the phone menu: by default `services`, `about`,
  `pricing`, `contact`, `testimonials`, `gallery`, `team`, `faq`, `process`, `schedule`, `features`,
  `hours-location`, `posts`, at most 6 (those first in this list stay), each under its type's word
  in the site's language; then the blog's page. A section's `nav` decides for it:
  `"nav": { "show": false }` keeps it out, `"show": true` puts any section in, `"label"` (24 characters)
  is its own word (e.g. "O mnie" on a personal site). The footer's default link group follows the menu.
- `business.type` is one of the schema.org types listed in `BUSINESS_TYPES`
  (`src/site/schema/site.ts`, also in `catalog.json`); `meta.url` is an origin without a path.
- `business.legal` (since 3.15) holds the registration data an online seller must show: `name` (full legal
  name), `representative`, `taxId` (NIP or VAT ID), `regon`, `krs`, `register`, `capital`. The footer shows
  one line under the copyright ("Brzytwa Jan Kowalski · NIP … · REGON … · KRS …"), the privacy page names the
  controller by it, the structured data get `legalName`, `taxID` and `vatID`, and a German site (`lang: "de"`)
  gets an `/impressum` page linked from the footer.
- `privacy` (since 3.16, optional) holds what the privacy page cannot know from the rest of site.json:
  `processors` (who processes the data for the site), `serverLogDays` (only when the hosting keeps server
  logs with IP addresses), `ipOnTheFly` (since 3.28.1: the host uses IP addresses only on the fly, no visit logs),
  `basicStats` (since 3.30: the host counts page views on the server, without cookies or IP addresses) and `aiAssisted` (the site was made with AI, marked as such on every page).
  See [Privacy page and AI marking](#privacy-page-and-ai-marking).
- `factoryCredit` (since 3.32, optional): since 3.34 `false` leaves all of the Factory's marks out: the strip under
  the footer, the tab at the right edge and the Factory's welcome screen (the "Report content" link stays).
  `preloader` (since 3.34, optional): the welcome screen, `{ "mode": "factory" | "own" | "none", "text"?: "…" }`;
  v3.36 for `own` also `"figure"?: "logo" | "name" | "icon"` and `"icon"?: "<an icon of the set>"`.
  See [Factory Signature](#factory-signature).
- Errors are listed per field, e.g.
  `pages[0].sections[0].content.title: Too big: expected string to have <=80 characters`.

`src/config/site.ts` is now a compatibility layer computed from site.json — do not put content there.

### Schema versions and migrations

Every site.json declares `schemaVersion` (the format) and `engine` (a semver range of the
starter it needs). The engine reads exactly one `schemaVersion` (`SCHEMA_VERSION` in
`src/site/schema/site.ts`, currently `1`):

- an **older** site stops with `schemaVersion: 1 is older than 2. Run npm run site:migrate…`,
- a **newer** site stops with `…is newer than this engine supports` — update the starter.

```bash
npm run site:migrate -- --site sites/<client>            # keeps site.v<N>.backup.json
npm run site:migrate -- --site sites/<client> --dry-run  # prints the result only
```

A breaking schema change bumps `SCHEMA_VERSION` and adds a pure migration function
(`src/site/migrations/v<N>-to-v<N+1>.ts`, registered in `src/site/migrations/index.ts`);
the migrated site is validated like any build.

### Section catalog

| Type | Variants |
|---|---|
| `hero` | `split-image`, `centered`, `cover-image` (photo behind text, always the dark palette), `panel` (edge-to-edge split), `minimal` (oversized type + facts), `title-below` (photo first with a floating facts-and-buttons card, headline and text under it), `band` (centered text over an edge-to-edge photo band), `offset-card` (headline, wide photo, text card cut into its corner), `rounded-card` (inset rounded photo card, frosted arch behind the centered text), `bold-type` (huge uppercase headline with a pill button in its last line, photo card, facts bar), `giant-word` (one oversized word threaded through the photo, optional `word`) |
| `about` | `image-side` (a second photo overlaps the first), `centered` (values in small columns), `textured` (photo over the edge of an engraved plaster pattern), `experience` (offset outline frame, years badge from the first highlight, vision/mission columns over faint stripes), `editorial` (magazine columns: highlighted title words, drop cap, pull quote, side stories), `bio` (one person: big name, lead, portrait with a contact card, a client's quote), `milestones` (history on a timeline of years, alternating above and below the line) — optional `titleHighlight`, `secondImage`, `points`, `quote` + `quoteAuthor`, `milestones` |
| `services` | `cards`, `price-list` |
| `features` | `cards-grid`, `icon-list`, `icon-badge` (round icon on the card edge, link per card), `staggered` (zigzag cards over a colored band), `orbit` (items around a central circle; a list on phones), `spotlight` (one raised card), `bento` (tiles of different sizes, one accent tile) |
| `testimonials` | `cards` (a slider over 3 reviews), `spotlight` (first three, stacked), `carousel` (one quote at a time on a brand panel, arrows + dots), `portraits` (photo tile + brand quote card, checkerboard), `quote-cards` (quote mark in a curved corner, one card on the brand color), `rating` (overall score + review rows); without a photo the initials are shown, stars only for a real `rating`; optional `ratingAverage`, `ratingCount`, `ratingSource`, `ratingLink` from a review profile (Google…) |
| `gallery` | `grid` (even 4:3 tiles, captions below), `mosaic` (first photo large, square tiles closing a rectangle), `slider` (pages of up to five tall, wide and small tiles, arrows beside the title, dashes), `masonry` (columns of different heights ending level, captions on the photos), `polaroid` (tilted prints over a brand band), `checkerboard` (photos alternate with text tiles: optional `items[].title`, `text`, `link`), `explore` (vertical word on a framed panel beside staggered portraits) — every photo opens a full-screen viewer (prop `lightbox`, default on; without JavaScript it links to the image), optional `link` to more photos |
| `pricing` | `cards`, `compact`, `featured-center` (recommended plan in the middle, on the brand color), `table` (comparison: features × plans), `split` (intro left, plan rows right), `minimal` (typographic columns, thin rules) |
| `faq` | `accordion`, `two-column`, `split-contact` (title and a contact card with phone and e-mail from `business`, optional photo and button), `categories` (a category menu switching the questions; without categories the questions are the menu), `with-image` (numbered questions beside a photo or a brand question-mark panel), `search` (brand panel with a search field, category pills and a live result count) — all publish FAQPage JSON-LD and list everything without JavaScript; optional `items[].category`, `image`, `action` |
| `cta` | `boxed` (glow over a dot grid), `banner` (edge-to-edge band, brand bar, stacked actions), `rings` (brand card, concentric circles), `gradient-cards` (gradient band with wave lines, facts on floating cards), `faces` (light card, round photos around it — tinted dots without them), `band-card` (light card on a brand band, spaced uppercase title); optional `highlights` (gradient-cards) and `images` (faces); `description` optional |
| `contact` | `form-split` (details as icon rows beside the form card), `form-centered` (one card: details on a brand panel + form), `info-columns` (open form, then large icon columns over a brand strip), `big-card` (one large card on a soft brand gradient), `methods` (call / write / visit action cards, form panel over a deep brand block), `map` (form + tall map with a place card) — details and hours from `business`, the same form in every layout; optional `mapUrl` (map embed) |
| `hours-location` | `card`, `compact` (one-row contact bar), `today` (door sign: the week day by day, today marked, live "open now" status), `map` (side panel + a map loaded after a click from the optional `mapEmbed`, a drawn map without it), `image-side` (photo of the place with an overlapping card, optional `image`), `week-strip` (seven day tiles with a 24-hour track) — hours, address, phone from `business`; days with the same hours are grouped ("Pn–Pt"); the status is computed in the browser in the business time zone (from `address.country`, default Europe/Warsaw) |
| `posts` | `cards`, `featured` (the newest post large, cards below), `rows` (photo left, text right), `magazine` (one big post with its title on the photo, two medium, small cards), `minimal` (typographic rows without photos), `photo-grid` (square photo tiles like an Instagram profile), `carousel` (cards in a slider), `timeline` (posts by month on a vertical line). The blog's posts from `blog.posts` (v3.9, [Blog](#blog)); props `limit`, `category`, `filter` (category buttons), `perPage` ("show more") |
| `stats` | `row`, `cards`, `rings` (progress rings), `bars` (progress bars, two columns), `chart-cards` (decorative mini charts), `highlight` (one big number + text), `bento` (tiles, first on the brand color); key numbers, accent tone allowed, optional `items[].progress` 0–100 |
| `process` | `steps` (one connecting line), `timeline` (alternating around a central line), `cards` (outlined numbers), `wave` (wavy path), `snake` (line looping over and under round nodes), `chevrons` (rings with numbered arrows) — 2–8 steps, optional icons and time labels; all collapse to one vertical sequence on phones |
| `team` | `cards` (portraits 4:5), `compact` (round photos, balanced rows), `social-cards` (big round photo, icon links on its edge), `spotlight` (featured person in the middle, on the brand color), `color-tiles` (arch portraits on tiles of rotating soft colors), `directory` (dense small cards) — initials wherever a photo is missing, optional `members[].socials` icon links |
| `schedule` | `week` (calendar board: a framed column per day), `table` (grouped by day), `day-columns` (bold colored day headers), `matrix` (instructors or classes × days), `tabs` (one day at a time, today first), `agenda` (timeline list) — weekly classes, sorted by day and time; `matrix` rows by `instructor` or `class` (prop `rows`) |
| `logo-cloud` | `row` (muted, balanced rows), `grid` (light tiles), `coverflow` (3D carousel, big card in the middle; 2–3 logos as a still fan), `split-image` (photo beside the title and tiles, pages of six with dots), `marquee` (endless band between rules: pauses on hover, focus and a button, still for reduced motion), `color-tiles` (logos knocked out white on strong tiles from the accent, `palette` brand / spectrum) — partner / client logos, SVG or PNG, sized by their proportions; a white plate behind a logo melts into the background; optional `image` for `split-image` |
| `embed` | `full`, `split` (OpenStreetMap, Google Maps, YouTube, Vimeo, Calendly — see below) |
| `suggestion` | `box` (preview only, never published: a recommended section the generator cannot build yet — why it helps, what is missing, links to add or dismiss it) |
| layout `navbar` | `simple`, `centered`, `topbar` (phone/email bar), `brand-bar` (whole bar in the brand colour, outlined button), `dark-bar` (dark on every site, name in a brand block, links as cells), `split` (logo in the middle, links on both sides), `floating` (rounded bar with a gap and a shadow, compact while scrolling), `minimal` (large name, full-screen menu on every screen) — shared props `sticky`, `hideOnScroll`, `menuButton`; each variant's styles load only on its site |
| layout `footer` | `columns`, `simple`, `centered`, `cta-band` (brand-gradient or photo band with one call to action on top of the columns), `cards` (brand row, link groups and contact on separate rounded cards), `contact-first` (large phone, e-mail, address and hours with the open-now status, round social icons, links in one quiet row), `big-name` (giant business name across the bottom), `rounded-card` (the footer as one rounded card inset from the edges, dark by default) — prop `tone` (`auto`, `light`, `dark`, `brand`) on every variant; optional `ctaTitle`, `ctaText`, `ctaAction`, `ctaImage`, `wordmark`; the v3.5 variants keep the privacy link in the bottom row |

**Rules:** at most one `contact` and one `faq` section per page; the first section of a page
renders its only `<h1>`, so `stats`, `logo-cloud` and `embed` need a title there.

**Embeds** (`src/site/embeds.ts`): embed sections and the contact `map` variant's `mapUrl` (map
providers only) accept only links from the listed providers
(YouTube becomes `youtube-nocookie.com`, Vimeo gets `dnt=1`). Nothing is requested from the
provider before the visitor clicks "Show content from …"; without JavaScript a link opens it
in a new tab. The CSP `frame-src` lists exactly the providers the site uses (embed sections and
the `map` variant of `hours-location`), and the privacy page names them. Script widgets
(e.g. Booksy) are not embeddable — link to them with a button.

Common section props: `tone` (`default`, `muted`, `inverse`; `accent` for hero, about, cta, stats),
`spacing`, `align`. Without `tone` the archetype default for the type is used.

**Adding a variant:** add it to `variants` in `src/sections/<type>/schema.ts` (description,
used optional fields, own props), create `src/sections/<type>/<Variant>.astro` with
`SectionShell` + `SectionHeader`, register it in `src/site/components.ts` and add its styles in
`src/styles/sections/<type>/_<variant>.scss`, imported by the component. Content stays the type's
content — never add variant-only content fields.

**CSS per site:** a build imports only the components of the variants its pages use
(`virtual:section-components`, `src/site/vite-plugin.ts`), and each component imports its own
stylesheets (widgets like `Slider` and `Lightbox` too), so a site ships the CSS of its variants
only; `main.scss` keeps what every page needs (tokens, base, layout primitives, header, footer,
the hero's first-screen rules). The footer works the same way: its variants are components in
`src/layouts/footer/` (`virtual:layout-components`) with styles in `src/styles/layouts/footer/`. Every split stylesheet starts with the cascade layer order (`abstracts/_layers.scss`).

**Boundary tests:** `scripts/site/make-catalog.ts` generates a site from the schemas with every
variant twice — minimum and maximum content (every field at its limit, long Polish words).
`npm run test:catalog` builds it in all 8 archetypes (rotating navbar/footer variants and
pl/en/uk) and checks that nothing overflows at 320/768/1440 px and that axe passes.

**AI catalog:** `npm run catalog` writes `dist-catalog/` — `site.schema.json` (full JSON Schema
with editor metadata: labels, field types, image slots), `site.schema.llm.json` (the same for
LLM structured output: limits moved into descriptions, no regex patterns — the result is always
re-validated with Zod) and `catalog.json` (types, variants with their `uses` and props, content
fields with limits, archetypes, font pairs, icons, reserved slugs). The orchestrator reads it
to pick two clearly different designs for one brief.

**Visual gallery:** `npm run gallery [-- --archetypes default,bold]` builds the catalog site in
each archetype and saves element screenshots of every variant (min/max content, light/dark) to
`dist-gallery/index.html`, filterable by type, variant, archetype, scheme and content. It is a
local QA tool (replaces the v2 `/playground` page) and is never deployed.

### Custom sections (`customLayouts`, since 3.13)

A section no variant can draw (before/after photos, an unusual comparison) is a **custom section**:
a layout of the site's own in `customLayouts.<name>`, drawn by every section `{ "type": "custom",
"variant": "<name>" }` with that layout's content. The factory's AI writes it when a client asks for
something the catalog does not have; a person reviews it later; a layout that proves itself becomes a
real variant almost 1:1 (its parts mirror a variant's `.astro`, `.scss` and `schema.ts`).

```json
"customLayouts": {
  "before-after": {
    "version": 1,
    "label": "Przed i po",
    "fields": [
      { "key": "title", "type": "text", "label": "Tytuł sekcji", "required": true },
      { "key": "pairs", "type": "list", "label": "Pary zdjęć", "min": 1, "max": 6, "fields": [
        { "key": "before", "type": "image", "label": "Przed", "aspect": [4, 3], "minWidth": 800, "required": true },
        { "key": "after", "type": "image", "label": "Po", "aspect": [4, 3], "minWidth": 800, "required": true }
      ] }
    ],
    "template": "<h2 class=\"c-title\" data-text=\"title\"></h2><ul class=\"c-pairs\"><li data-each=\"pairs\"><div data-behavior=\"compare\" data-before=\"before\" data-after=\"after\"></div></li></ul>",
    "css": ".c-pairs { display: grid; gap: var(--spacing-lg); margin: 0; padding: 0; list-style: none; }"
  }
}
```

Every part is checked, so a layout can never break a site, its look or its safety
(`src/sections/custom/`):

- **fields** (`layout.ts`): the content, in the engine's field vocabulary (text, textarea,
  richtext, image with aspect and minimum width, action, icon, toggle, list of items with ids).
  The section's content is validated against them, its images get the usual size checks.
- **template** (`template.ts`): HTML from a short list of elements; every text, image and link
  comes from a field (`data-text`, `data-rich`, `data-image`, `data-action`, `data-icon`,
  `data-each`, `data-if`, `data-unless`, `data-counter`). No scripts, styles, ids, handlers, URLs
  or text of its own; the title is an `<h2 data-text>` (the page's h1 when the section opens it).
  Classes start with `c-`.
- **css** (`css.ts`): scoped to the section (`.s-custom--<name>`, `:scope` for the section itself)
  in `@layer widgets`; colors and fonts only from the theme's tokens (so tones and dark mode just
  work), no `url()`, `!important`, `position: fixed`, `@import`, text in `content`. Compiled into
  the site's stylesheet (`virtual:custom-layouts.css`): the CSP stays without `unsafe-inline`.
- **interactions** are the engine's widgets, picked with `data-behavior`: `compare` (before/after
  photos with a slider, `components/widgets/Compare.astro`) and `slider`; questions open with
  `<details>`.

Refusals name the line and what to change, for the AI to fix. `catalog.json` `custom` holds the
whole contract with an example; `npm run site:check-section` runs the gates of one section
(drawn, nothing overflowing at 320/390/768/1440 px, images loaded, axe in every scheme) and writes
`section.json` with one readable line per issue. The fixture `auto-bold` has one.

### Theme: archetypes, colors, fonts

```json
"theme": { "archetype": "energetic", "accent": "#e4572e", "colorScheme": "light", "fontPair": "space-grotesk+inter" }
```

- **Archetypes** (`src/design-system/archetypes/`): `default` (v2 look), `minimal`, `elegant`,
  `bold`, `warm`, `premium-dark`, `corporate`, `energetic`. An archetype sets the neutral
  scale, default accent, background tint, font pair, radius, button shape (square / rounded /
  pill), image style (sharp / rounded / shadow / border), card style, spacing density,
  heading style (weight, case, tracking) and default section tones.
- **Two designs, two color families**: accents belong to families by OKLCH hue (`red`,
  `orange`, `yellow`, `green`, `teal`, `blue`, `purple`, `pink`, `neutral`). Every archetype
  recommends 4 accents from 4 families (`recommendedAccents`, also in `catalog.json`).
  `npm run site:compare` fails when two designs of one brief share the archetype, the accent
  family or the hero variant (`--same-brand-accent` when the brief fixes the brand color:
  then the font pair must differ) and suggests accents from another family.
- **Accent**: the whole palette (light and dark) is generated in OKLCH from one color.
  When the client's color fails WCAG AA it is darkened or lightened (same hue) and the change
  is reported in the build output and `src/design-system/theme.generated.json`.
- **Manual overrides** (`theme.overrides.light|dark`, e.g. `"action.primary"`) are an exception
  and must pass contrast as they are — otherwise the build stops.
- **Fonts**: 12 pairs of OFL variable fonts (`src/design-system/fonts/library.ts`) from
  `@fontsource-variable/*`. Only the chosen pair is shipped (latin, latin-ext, plus cyrillic for
  Cyrillic languages) with metric-matched fallbacks and `public/fonts/LICENSES.txt`.
  A pair without the language's script (e.g. no Cyrillic for `uk`) stops the build with
  a list of suitable pairs.
- **Inverse sections** use the opposite scheme's palette, so everything inside keeps its contrast.
- `npm run build:system` generates tokens and fonts for `SITE_DIR`; the output is not committed.

#### Button styles (`theme.buttons`, since 3.11)

A site may give each kind of button its own look, for every button of that kind: `primary` (the
main action), `secondary` (a quieter button) and `ghost` (a button that looks like a link; `danger`
is not styled by sites). Every property is optional; what is not set stays the theme's design.

```json
"theme": {
  "archetype": "warm",
  "accent": "#c2410c",
  "buttons": {
    "primary": { "background": "#123456", "text": "#ffffff", "radius": "pill", "paddingX": 1.75, "uppercase": true, "letterSpacing": 0.05, "hoverEffect": "glow" },
    "secondary": { "background": "transparent", "border": "#123456", "text": "#123456", "borderWidth": 2 },
    "ghost": { "text": "#123456" }
  }
}
```

| Property | Values |
|---|---|
| `text`, `background`, `border` | `#rrggbb`; `background` and `border` also `"transparent"` |
| `hover.text`, `hover.background`, `hover.border` | the same; not set: the resting color (the background a shade darker; a primary border follows its background) |
| `paddingX` | 0.5 to 2.5 rem, step 0.125: the usual size; small and large buttons scale (×2/3, ×4/3) |
| `paddingY` | 0 to 1.25 rem, step 0.125, added inside the minimum height (a button never gets smaller) |
| `borderWidth` | 0 to 3 px |
| `radius` | `"0"`, `"0.25"`, `"0.5"`, `"0.75"`, `"1"`, `"1.5"` (rem) or `"pill"` |
| `weight` | 400, 500, 600, 700 (the fonts are variable) |
| `uppercase`, `letterSpacing` | true/false; 0 to 0.12 em, step 0.01 |
| `shadow` | `"none"`, `"soft"`, `"strong"` |
| `hoverEffect` | `"lift"` (the theme's own), `"glow"`, `"none"`; no lift with reduced motion |

- The properties become CSS custom properties `--button-<kind>-<name>`, only for what the site sets
  (`design-system/theme/buttons.ts`); `styles/components/_button.scss` reads them with the theme's
  tokens as the fallback. A site without `theme.buttons` looks exactly as before.
- **Contrast is a warning, not an error** (the build goes on): the label against its background, on
  hover too (4.5:1), and the button against the page (3:1, by its background or its border). Only
  colors the site sets are judged.
- **v3.12: failing colors are fixed in the build**, in the scheme the site shows first: the nearest
  colors that pass (only the lightness moves; `fixButtonStyles` in `design-system/theme/buttons.ts`),
  the shape first (the background the site set, else the border), then the label, then the label on
  hover. The warning says which colors the build used. The editor preview shows the same fixed colors.
  Only the operator keeps a client's failing colors: `"theme": { "allowLowContrastButtons": true }`
  (never set it from a brief or the client's panel; the warning stays).
- **Parts of the page with their own palette** (inverse and accent sections, the brand and dark bars,
  footers, the cover hero, the other color scheme): a kind keeps the site's colors there unless they
  would vanish (the same checks against that palette); then the theme's button adapted to that part
  stays. Its shape, text and effects still follow the site.
- Section styles follow the site's buttons: the CTA's knob and the bold hero's arrow take the button's
  colors (`--button-current-*`), the floating navbar's and the bold hero's pills keep their pill until
  the site sets a radius. Exceptions: the brand-bar navbar button keeps its outlined colors, and the
  narrow pricing table keeps its own side padding.
- `npm run catalog` writes `dist-catalog/button-styles.mjs` (the same code bundled into one plain ES
  module) for an editor: the properties and ranges, `buttonVars`, `buttonIssues`, `fixContrast` and
  `buttonDefaults(theme)` (each kind's colors in both schemes, the page, the theme's radius). v3.27.1: also
  `checkButtonsCss` and `BUTTONS_CSS_MAX` ([Own button CSS](#own-button-css-themecustomcss-since-3271)).

#### Own button CSS (`theme.customCss`, since 3.27.1)

For developers (the Factory panel's "Zaawansowane" field), never from a brief: CSS of the site's own for its buttons,
put after the engine's button styles. The buttons of the site's header (every navbar variant, its phone menu too) keep
the theme's look: the CSS never reaches them.

```json
"theme": {
  "archetype": "warm",
  "customCss": {
    "buttons": ".button--primary:hover { letter-spacing: 0.08em; }\n.button--ghost .icon { transition: transform 0.2s; }\n@keyframes button-shine { from { opacity: 1 } to { opacity: 0.85 } }"
  }
}
```

One check for everyone: `checkButtonsCss(css)` (`src/design-system/theme/buttons-css.ts`: the build, the editor bridge and,
through the catalog's `button-styles.mjs`, the Factory) returns `{ ok, problems: [{ line, column, code, detail? }] }`
(line and column from 1; `detail`: the token, at-rule, selector or declaration). It refuses and never strips: CSS with
any problem is not used at all.

| Code | Refused |
|---|---|
| `forbidden-token` | anywhere, also in comments and strings, any case: `url(`, `@import`, `@font-face`, `@charset`, `@namespace`, `expression(`, `javascript:`, `behavior:`, `-moz-binding`, `</`, `<`, a backslash (an escape could spell any of them), `image-set(`, `image(`, `cross-fade(`, `element(`, `src(`, `paint(`, `attr(` |
| `unbalanced`, `unterminated` | braces, parentheses and brackets; comments and strings |
| `at-rule` | anything but `@media`, `@supports` and `@container` around rules and `@keyframes` whose name starts with `button` (a button may animate) |
| `not-buttons` | a selector whose subject (its last compound) is not a button (the class `.button` or `.button--<kind>`, or `:is()`/`:where()` of those) and does not lie inside one: `.button--primary:hover`, `.section .button--ghost`, `.button--primary .icon`, `.button--secondary::after` pass; `body`, `.navbar`, `*`, `.cookie-consent`, `.button ~ .cookie-consent`, `body:has(.button) .x`, `:not(.button)` do not. No `+` or `~`; `:has()`, `:not()`, `:is()`, `:where()` of button classes only; of the other functional pseudo-classes only `:nth-*()`, `:lang()`, `:dir()`. The page, the consent banner and its "Cookie settings" link are never selected |
| `position`, `z-index` | overlays: a `position` other than static, relative or absolute (fixed, sticky, inherit, `var()`); a `z-index` above 10 (or other than a number or auto) |
| `content` | text drawn by CSS (it could fake a word such as "Akceptuj" on a button): `content` other than `""`, `''` or `none`; a string in `list-style`, `text-overflow`, `hyphenate-character`, `text-emphasis` |
| `syntax` | what the build's CSS minifier could not read: a declaration outside a rule or without a colon, a nested rule, a keyframe other than from, to or a percentage, a selector going on after a pseudo-element, a condition of `@media`, `@supports` or `@container` that does not read (`(min-width 40rem)`, `and` with `or`), a second `!` |
| `too-long` | more than `BUTTONS_CSS_MAX` (4096) characters; nothing else is checked then |

- **Out of the header**: one transform for the build and the editor (`buttonsCssSheet`, `scopeButtonsCss`) gives the
  subject of every selector `:not(.site-header *)`, before a pseudo-element, also inside `@media`, `@supports` and
  `@container` (keyframes, comments and strings stay as they are): `.button--primary::after` is put on the page as
  `.button--primary:not(.site-header *)::after`. The header is a layer of its own over the page (z-index 200), so a
  button there could otherwise cover anything; its buttons follow `theme.buttons` only.
- **In the build** (`src/site/custom-css.ts`): CSS that passes, and that the build's CSS minifier (Lightning CSS) reads
  too, goes into the site's style sheet (`virtual:custom-css.css`, imported by BaseLayout after the engine's styles) in
  the cascade layer `custom.buttons`. `custom` is the last layer (`src/styles/abstracts/_layers.scss`), so the CSS wins
  over the engine's button styles and the sections' own. Never an inline `<style>`: the CSP stays strict. CSS that fails
  is left out with a warning (the build output and the site report's warnings); the build never fails on it. A site
  without it builds exactly as before.
- **In the editor**: `factory:custom-css` shows it live, checked the same way ([Editor Preview Bridge](#editor-preview-bridge)).
- **Consent stays reachable**: the controls that open the consent choices (`[data-cookie-settings]`: "Cookie settings" in
  the footer and on the privacy page) and an embed's "remember my choice" are `position: relative; z-index: 20`
  (important, in the layer `state`: `src/styles/state/_state.scss`), over anything this CSS may draw in the page
  (`BUTTONS_CSS_Z_INDEX_MAX`, 10); the banner and its minimised button (fixed, z-index 500) stay over everything; the
  header's buttons are out of the CSS's reach. The bridge e2e suite pins it with every button and its `::after` at the
  check's limits (absolute, z-index 10, huge), a header button among them.
- `npm run test:custom-css` builds the demo with valid and with refused CSS.

#### Entrance animations (`theme.motion`, since 3.14)

How the blocks of the sections come in while the page scrolls:

```json
"theme": { "archetype": "energetic", "motion": "lively" }
```

| Value | What a visitor sees |
| --- | --- |
| `subtle` (the default) | a short rise (1.75 rem) with a fade, once; neighbours (a row of cards) one after another |
| `lively` | more movement (3.5 rem), pictures grow in (92 % to 100 %); a block that leaves at the top goes out and comes back when it is scrolled to again |
| `none` | no entrance animations (the script is not on the page) |

Only blocks below the first screen wait hidden: nothing on the first screen moves or blinks, and
without JavaScript nothing is hidden at all. Blocks are section headers, list items, cards, tiles and
pictures (`src/components/widgets/Reveal.astro`); nothing inside a block is marked again. The hero,
custom sections (their own motion), the logo cloud and anything inside `[data-no-reveal]` stay still.
Visitors who reduce motion, print, the editor (`html[data-editor]`, set by the bridge) and keyboard
focus always show a block as it is; the factory's screenshots reduce motion. The script sets data
attributes only (`data-reveal`, `data-reveal-order`, `data-reveal-kind`), never `style=""` (CSP); the
styles are animations, not transitions, so a section's own hover transitions stay as they are
(`src/styles/components/_reveal.scss`, cascade layer `motion`, after `tokens`).

### Assets and images

Images are referenced as `"asset:<id>"` and described in `assets/assets.json`:

```json
{ "hero": { "file": "hero.jpg", "alt": "Dancers in the studio", "focal": { "x": 50, "y": 30 } } }
```

- Each image slot declares proportions and a minimum width (e.g. hero 4:3, ≥ 960 px).
  The image is **cropped at build time** around the focal point; the build stops with a
  clear error when the image is too small for the slot, or an SVG is used where a photo is needed.
- `meta.logo` (SVG/PNG) is shown in the header and footer; without it the business name is a
  text logo in the heading font.
- `meta.icon` (square, ≥ 512 px) becomes the favicon and app icons; without it a **monogram**
  (the name's first letter or digit on the accent color; v3.35.1 any letter of the 12 languages) is generated.
- Open Graph image: `pages[].seo.image` or `meta.seo.image` (cropped to 1200×630); otherwise
  `og-cover.jpg` is generated: v3.12 from the home page's hero photo (cropped around its focal
  point, its alt text as `og:image:alt`), without one from the name, description and colors.
- Fonts, icons, favicon and `og-cover.jpg` are generated per site by `npm run build:system`
  (part of `npm run build`) and are not committed.

---

## Project Configuration

Everything a site needs is in `SITE_DIR/site.json` (see "The site comes from
`site.json`"): `lang`, `meta` (name, description, url, logo, icon, Open Graph image),
`business`, `theme`, `analytics`, `contact`, `layout` (navbar, footer) and `pages`.
`src/config/site.ts` is a compatibility layer computed from it — do not edit it.

The public site URL is `meta.url` (origin only, e.g. `https://example.com`); the
`SITE_URL` environment variable (also a Docker build arg) overrides it. It is used for
`Astro.site`, canonical links, sitemap, Open Graph URLs and `security.allowedDomains`
(`www.` is added automatically).

Without `meta.seo.image` the build generates `og-cover.jpg` (1200×630) from the home page's
hero photo (v3.12), without one from the site name, description and colors.

---

## Language

All UI texts (navigation, footer, cookie banner, contact form, validation
messages, emails, 404/500, contact result pages, privacy page) come from
dictionaries in `src/i18n/dictionaries/`. The language is chosen in **one place** —
`"lang"` in site.json:

```json
{ "lang": "pl" }
```

Any language works. The file name is the language code:

1. Copy `en.ts` to `<code>.ts` (e.g. `de.ts`, `pt-BR.ts`).
2. Translate the texts and set `meta.ogLocale` (e.g. `de_DE`) and `meta.dir`
   (`"rtl"` for Arabic, Hebrew…).
3. Set `"lang"` in site.json.

Ready: Czech (`cs`), German (`de`), English (`en`), Spanish (`es`), French (`fr`),
Italian (`it`), Dutch (`nl`), Polish (`pl`), Portuguese (`pt`, Portugal), Russian
(`ru`), Turkish (`tr`) and Ukrainian (`uk`). Languages in other scripts (Chinese,
Arabic, Hindi…) also need fonts with that script and, for right-to-left ones, a
check of the layout.

No registration is needed — dictionaries are picked up automatically, and
`npm run catalog` lists them in `catalog.json` (`languages`: code, own name,
English name, Open Graph locale, direction, scripts) for the generator. The site
**content** in site.json must be written in that language. TypeScript checks that
every dictionary has the same keys as `en.ts`; an unknown `lang` stops validation
with a clear error, and a font pair without the language's script (e.g. Cyrillic
for `uk`) is rejected with a list of suitable pairs.

In components use:

```astro
---
import { t, format } from "@/i18n";
---
<p>{t.footer.cookieSettings}</p>
<p>{format(t.footer.copyright, { year: 2026, siteName: "Acme" })}</p>
```

---

## SEO and Indexing

- `robots.txt` is generated with the sitemap URL; `/api/` is disallowed (v3.27: only on sites that have it, contact
  mode `local`).
- `humans.txt` names the site owner and the Factory ([Factory Signature](#factory-signature)).
- `rss.xml` lists the blog's posts (v3.9, only on sites with posts); every page announces it with
  `<link rel="alternate" type="application/rss+xml">`. Posts are in the sitemap like pages.
- URLs have no trailing slash (`trailingSlash: "never"`) — canonical links and the
  sitemap use the same form; `/contact/` redirects to `/contact`.
- `src/config/indexing.ts`:
  - `noindexPaths`: `noindex, follow` meta and left out of the sitemap (`/contact/sent`,
    `/contact/failed`; v3.12 `/privacy` too: the same template on every Factory site)
  - `sitemapExcludedPaths`: indexable, but not in the sitemap (empty by default)
- Custom `404` (prerendered) and `500` pages, both `noindex`.
- v3.12: `SITE_NOINDEX=1` (or `true`) at build time makes a site no search engine may index (the
  factory's previews): every route (pages, blog posts, privacy, contact results, 404, 500) gets
  `<meta name="robots" content="noindex, nofollow">` and no canonical, no sitemap is written and
  `robots.txt` has no `Sitemap` line. Crawling stays allowed on purpose: a crawler must fetch a page to
  see its `noindex` (a `Disallow` would keep a shared link in the results). Empty, `0` or `false` is
  a normal build; any other value stops the build.
- v3.12 webmaster tools: `meta.verification` (`google`, `bing`, `yandex`, `seznam`: only the
  `content` value) renders `google-site-verification`, `msvalidate.01`, `yandex-verification` and
  `seznam-wmt` meta tags; `meta.indexNow` (an 8 to 128 character key) makes the build write
  `/<key>.txt` containing the key, so a publish can ping IndexNow. Neither in a `SITE_NOINDEX`
  build.
- v3.12 `meta.locale` (e.g. `en_GB`, `pt_BR`, in the site's language) sets `og:locale`; default:
  the language's usual one (`en_US`, `pt_PT`…). `<html lang>` stays the language.
- v3.12 sitemap: the home page as `https://host/` (as its canonical link) and `<lastmod>` only
  where the site knows when a page changed: a post's `updated`, else its `date`; a page's own
  `pages[].updated` (YYYY-MM-DD, set when its content changes); a page listing posts also moves
  with its newest post. Never the build time (that would say every page changes on every build).
- v3.12 titles: `{title} | {site name}` only while the whole fits in 60 characters, else the title
  alone (search results cut longer ones). `pages[].seo.title` and `blog.posts[].seo.title` (at most
  60 characters) replace the whole `<title>` and `og:title` as they are.
- v3.12 descriptions: a subpage without its own `description` gets the start of its sections' texts
  (section descriptions, the about text, cut at a word to 155 characters) instead of repeating
  `meta.description` on every page; the home page keeps `meta.description`.
- Every page has exactly one `<h1>`.
- v3.31 the site for AI assistants (`src/site/agent-pages.ts`, the `mytko-agent-pages` integration), written from
  the built HTML after every build search engines may index (never `SITE_NOINDEX`, never `meta.seo.noindex`):
  - every indexable page with its own canonical gets `<page>.md` beside it (the home page `/index.md`): front matter
    (`title`, `description`, `url`, `language`), then its `<main>` as Markdown; the navigation, controls (buttons,
    forms), drawings, `aria-hidden` parts and screen-reader-only texts stay out;
  - `/llms.txt` ([llmstxt.org](https://llmstxt.org/)): the site's name, the home page's description, the owner's facts
    from its JSON-LD (type, address, area served, phone, e-mail, opening hours, price range, topics, map, profiles),
    then the pages and, apart, the blog's posts, each with its description and Markdown address;
  - each such page names its Markdown in `<link rel="alternate" type="text/markdown">`, the default `robots.txt` names
    `/llms.txt` in a comment. Nothing shows on the site itself. The host should serve `.md` as `text/markdown` with a
    `Link: <page>; rel="canonical"` header, so search engines keep the page itself (the Factory's Caddy does).
- v3.27 the publisher's controls (the Factory's "Widoczność i SEO" panel writes them; `src/site/robots.ts`,
  `src/site/jsonld.ts`):
  - `meta.seo.noindex`: the whole published site out of search results: `noindex, follow` on every route, no
    canonical, no sitemap, no `Sitemap` line; crawling stays allowed and verification tags stay (not a preview:
    previews use `SITE_NOINDEX`).
  - `meta.seo.sitemap: false`: no sitemap and no `Sitemap` line; pages stay indexable.
  - `meta.seo.robotsTxt`: the whole `robots.txt`, served as written. The schema refuses what crawlers would
    misread (a line that is no `Field: value`, Allow/Disallow before a User-agent, a path without `/` or `*`, a
    relative Sitemap, control characters, more than 16 KB); whether the rules are wise is the publisher's call.
    Ignored in a `SITE_NOINDEX` build.
  - `pages[].seo.description` (up to 300 characters, wins over `description`), `pages[].seo.title` now up to 100
    characters (about 60 show whole), `pages[].seo.canonical` (an absolute https URL, another domain allowed: the
    page leaves the sitemap), `pages[].seo.robots` (`nofollow`, `noarchive`, `nosnippet`, `noimageindex`,
    `maxSnippet`, `maxImagePreview`), `pages[].seo.sitemap: false` (indexable, not in the sitemap),
    `pages[].seo.social` (`og:title`/`og:description` and X's when sharing says something else).

---

## Structured Data (JSON-LD)

Every page gets one `@graph` built from `siteConfig` (`src/lib/seo/schema.ts`);
the FAQ widget adds a separate `FAQPage` block:

- The site's owner from `business` (v3.12, `src/site/structured-data.ts`; empty fields are skipped):
  - `business.kind: "personal"` (a site about one person): a `Person` (`name`, `jobTitle`,
    `knowsAbout`, contact, `sameAs`, the blog author's photo as `image`); when the person has a
    place (see below) also the practice as a local business, linked by `worksFor` / `founder`
  - a business with an address or a service area (`business.areaServed`): its `LocalBusiness`
    subtype with the address, opening hours, price range and `hasMap` (the Google Maps link
    among `sameAs`); engine types schema.org does not have become real ones (`DanceSchool`,
    `MusicSchool`, `LanguageSchool`: `LocalBusiness` + `EducationalOrganization`, `YogaStudio`:
    `SportsActivityLocation`)
  - without either: an `Organization` (Google wants an address for every `LocalBusiness`);
    `OnlineBusiness` / `OnlineStore` and `Organization` types stay as they are
  - `name` is `business.name` with `meta.name` as `alternateName` when they differ; `logo` is
    `meta.logo` as a PNG of at least 112 px (`/icons/logo.png`), else an uploaded `meta.icon`,
    none for a monogram; `image` is the sharing photo (the hero photo or `meta.seo.image`, not
    the text card)
- `WebSite` and `WebPage` (with language); v3.16: on an AI-assisted site (`privacy.aiAssisted`) the
  `WebSite` node has `digitalSourceType` ([Privacy page and AI marking](#privacy-page-and-ai-marking))
- `BreadcrumbList` — automatic Home › page on subpages; override with
  `<BaseLayout breadcrumbs={[...]}>` or turn off with `breadcrumbs={false}`
- `FAQPage` — added by the `FAQ` widget (`structuredData={false}` to turn off)
- v3.9: `BlogPosting` on every post page (headline, dates, image, category, tags, word count, the
  blog's author as a `Person` or the business), `Blog` with its posts on the blog page; post pages
  have `og:type` article with `article:published_time`, `modified_time`, `section` and `tag`, and
  the trail Home › Blog › post. v3.12: dates with the time and zone (noon in the business time
  zone, e.g. `2026-11-18T12:00:00+01:00`); the author's `url` is the site's about section; on a
  personal site an author with the person's name is the `Person` node

Extra nodes (Service, Product, Event…) can be passed with `<BaseLayout jsonLd={...}>`.

---

## Security

- Content Security Policy (`security.csp` in `astro.config.mjs`) with hashes for
  Astro's scripts and styles — no `unsafe-inline`. Google Analytics hosts are allowed.
  Not active in `astro dev`; test with `build` + `preview`.
- v3.37: the build puts that policy in each page's `<meta>`, where it starts only at the tag, cannot forbid framing
  and stays unseen by scanners. `server.mjs` reads it from the built page and sends the same policy as a
  `Content-Security-Policy` **header** too, with `frame-ancestors 'none'` added (a 404 and the API get the 404 page's).
  A header is in force from the first byte: an inline script anywhere in the page needs its hash in the policy, also
  one before the `<meta>`. Astro does not hash `is:inline` scripts: add theirs to `cspForSite().scriptHashes`
  (`src/site/csp.ts`), as the welcome screen's switch does. The e2e suite opens every built page and fails on
  anything blocked.
- v3.37: a site served as files by another server (Caddy) keeps the policy in the `<meta>`; its framing is forbidden
  by a header that is the same for every site, `Content-Security-Policy: frame-ancestors 'none'`
  (`deploy/Caddyfile.example`). The browser applies both. Never paste the whole policy into a server's config: its
  hashes change with the build, and an old header would block the new scripts.
- v3.37: `/.well-known/security.txt` (RFC 9116) says where to report a security problem: `meta.securityContact` (an
  e-mail address or an https page of whoever runs the site technically: an agency, the Factory), else
  `business.email`; a site with neither has no file, nor has a `SITE_NOINDEX` build. It expires 360 days after the
  build, and every build renews it: a site not rebuilt for a year needs a new build.
- `server.mjs` (the production server, also used by Docker and the tests) adds
  `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` (for a preview build for the
  editor: `frame-ancestors` of the editor, see [Editor Preview Bridge](#editor-preview-bridge)),
  `Cross-Origin-Opener-Policy`, `Permissions-Policy` and HSTS (for an `https://`
  `SITE_URL` with `NODE_ENV=production`) to **every** response: pages, the 404 page,
  static files and the API.
- Caching: `/_astro/*`, fonts and the icon sprite have content hashes in their names
  and are served as `immutable` (1 year); favicon, manifest and app icons for 1 day.
- Pages are prerendered (`output: "static"`), so images are generated at build time
  and the on-demand `/_image` endpoint is disabled.
- The reverse proxy should handle HTTPS and compression (gzip/brotli) and must
  **overwrite** `X-Forwarded-For` — the contact rate limit trusts its first entry.

---

## Cookies and Analytics

v3.27 **Factory Consent** (`src/site/consent.ts` decides what is asked, `scripts/consent.ts` keeps the choice):

- Categories: necessary (always on, never asked), functional (the site's embeds: maps, video, booking), analytics
  (Google Analytics 4) and marketing (reserved: pixels and ad tags come later). A technology goes in the category of
  what it does; nothing optional is "necessary".
- The banner exists only when the site uses analytics or marketing. Embeds alone need none: each still loads only
  after its own click; with the banner, an allowed "functional" category loads them by themselves.
- With more than one optional category "Choose" opens a checkbox per category (all off by default, "necessary"
  shown as always on) and "Save my choice"; Reject and Accept keep the same weight and stay on the first screen.
- The choice: `localStorage["site-consent"] = { version, scope, categories, updatedAt }`. It is asked again when
  `consent.version` changes or something new is asked about (a category or provider not in the stored `scope`); a
  choice stored before v3.27 (`site-analytics-consent`) still counts on sites that ask only about analytics.
- Withdrawing: Google is told (`analytics_storage: denied`), its `_ga*` cookies are cleared, and what already ran
  (GA, a loaded embed, a marketing script) stops with a reload.
- For integrations: `hasConsent(category)`, `onConsentChange(callback)` and `window.siteConsent` (`has`,
  `onChange`, `open`); `<script type="text/plain" data-consent-category="marketing" data-src="https://…">` runs
  once its category is allowed (the CSP still decides which hosts may run).
- v3.35 **the owner's own tools** (`analytics.own` in site.json, at most 3): `{ provider, category: "analytics" |
  "marketing", scripts: [{ src? (https), code? (inline, up to 10 000 characters, never `<script`, `</script` or
  `<!--`), attributes? (async, defer, crossorigin, integrity, referrerpolicy, id, data-*), module? }] }`, a source or
  code per script. Each script waits in the `<head>` as `<script type="text/plain" data-consent-own>`
  (`src/components/OwnTools.astro`): nothing loads or runs before its category is allowed; then
  `activateConsented` puts the real script after it with the tool's attributes, in the page's order (async only when
  the tool asks). The banner asks about each tool by its `provider` (a marketing tool asks on the first visit too),
  withdrawing one that ran reloads the page, and the privacy page names the tools of each category
  (`pages.privacy.ownToolsText`) instead of "no analytics cookies". The CSP of such a site hashes each tool's code and
  allows `https:` for scripts, requests and images (the tools load and send to their own hosts); a site without them
  keeps the strict policy. `src/site/own-tools.ts`, `src/site/site-consent.ts`.
- `consent` in site.json: `position` (`bottom`, `bottom-start`, `bottom-end`), `tone` (`inverse`, `surface`),
  `title`, `description`, `version`. None of them can remove Reject or the settings.

v3.28 **Mytko Factory Analytics** (`analytics.factory` in site.json: `endpoint`, `site`, `mode`; set by the Factory on
live builds only): a first-party collector in the analytics category (provider "Mytko Factory", so the banner asks).
`scripts/factory-analytics.ts` starts only after consent, keeps a random tab id in sessionStorage (no cookie, no
localStorage), sends page views and coarse clicks (`src/site/analytics-events.ts`: phone, e-mail, WhatsApp, directions,
social network, booking, file type, a button's section), a delivered form (`site:form-sent` with the form service's
receipt), a video started by a click (`site:embed-load`) and `window.siteAnalytics.track(name)`, with `sendBeacon`
(`text/plain`); a withdrawal stops it and forgets the id. The CSP allows the endpoint's origin in `connect-src`; the
privacy page explains it in every language. `mode: "cookieless"` (no consent, no storage) exists for a later legal
decision. Also v3.28: `meta.verification.google` takes up to three codes (one tag each).

v3.28.1, the texts after the privacy review: a site whose only optional use is Mytko Factory Analytics gets its own
banner text (`cookies.descriptionFactory`: visits counted without cookies, nothing before "accept"; with Google
Analytics the banner keeps `cookies.description` / `descriptionMany`, and `consent.description` still wins). In the
analytics category's text the collector keeps its plain name ("Visit statistics (Mytko Factory)"), as in the scope, so
a stored choice stays valid. The privacy page's paragraph (`pages.privacy.factoryAnalyticsText`) gives the legal basis (consent, GDPR art. 6(1)(a) and art. 399 of the
Polish Electronic Communications Law), how to withdraw it, who processes the data and where, how long (180 days of
detailed records, 25 months of daily totals, backups up to 6 months longer) and what a request about one's data needs.

Google Analytics 4 is enabled only when `PUBLIC_GA_MEASUREMENT_ID` is set
(build time, also as a Docker build arg; v3.28.4: the ID is checked at build time, `src/site/ga-id.ts`, and the
browser gets a real ID or none). Without it the site sets no optional
cookies and **no banner is shown**.

With analytics enabled:

- GA loads only after consent; Consent Mode v2 defaults are all `denied`.
- "Reject" and "Accept" have the same visual weight.
- The banner does not steal focus on page load.
- "Cookie settings" in the footer (and on the privacy page) reopens the banner,
  so consent can be withdrawn at any time. Any element with
  `data-cookie-settings` does the same. v3.27.1: these controls (and an embed's "remember my choice") stay over
  what a site's own button CSS may draw ([Own button CSS](#own-button-css-themecustomcss-since-3271)).
- v3.12 (WCAG 2.4.11, 2.4.3): the banner comes right after the skip link (first in the Tab
  order); Escape minimises it to a small "Cookie settings" button for the session (no choice
  is stored); while it shows, focused elements scroll above it (`scroll-padding-bottom` and
  room under the footer); it never gets taller than the screen (it scrolls, compact on phones);
  after a choice focus returns to the control it was opened from.

---

## Privacy page and AI marking

`/privacy` (`src/pages/privacy.astro`, texts in every dictionary under `pages.privacy`) is built from the
site's data; the build report flags it for legal review before launch. v3.16 (`src/site/privacy.ts`):

- **What the site collects** follows the real form: the labels of `contact.form.fields`, else the default
  form's (name, e-mail, subject, message, from the dictionary), as a list. A site whose form is off
  (`contact.form.enabled: false`) or that has no `contact` section says it has no form.
- **Messages** from the form go to the site owner's mailbox and are kept there for as long as needed,
  then up to 12 months.
- **Server logs** are mentioned only with `privacy.serverLogDays`: the hosting's technical data (IP
  address, date and time) in the data section, and "kept for up to N days" (the days in the language's own
  plural forms) in the retention section. Without it the page says nothing about server logs.
- **IP addresses only on the fly** (v3.28.1, `privacy.ipOnTheFly: true`, set by the Factory for its hosting): the
  data section says the server uses the visitor's IP address only to deliver the page and protect it against abuse
  (request limits), does not store it, on the basis of a legitimate interest (`pages.privacy.ipText`). Meant for a
  host without visit logs, so without `serverLogDays`.
- **Page views counted on the server** (v3.30, `privacy.basicStats: true`, set by the Factory for a live site with its
  basic statistics on): the data section says the server counts page views for the owner without cookies and without
  storing the IP address (the page, the referring site's name or campaign parameters, the type of device), keeps only
  daily totals without any identifier for 25 months (backups up to 6 months longer), Mytko Factory keeping them on the
  owner's behalf in the EU, on the basis of the owner's legitimate interest (`pages.privacy.basicStatsText`). Nothing
  runs in the visitor's browser for it, so no banner.
- **Processors** (`privacy.processors`) are listed in their own section, each as "name: purpose, location".
- **AI** (`privacy.aiAssisted: true`): a note before the date ("The texts and layout of this website were
  prepared with the help of artificial intelligence in Mytko Factory.", in the site's language).
- **The date** is `meta.privacyUpdated` (the Factory sets it when it publishes); without it the build
  date, when the text was made from the site's data, so it is never older than the text's last change.

```json
"privacy": {
  "processors": [
    { "name": "Mytko Factory (Dmytro Rohov)", "purpose": "hosting i obsługa formularza" },
    { "name": "OVHcloud", "purpose": "serwery", "location": "UE" },
    { "name": "Resend", "purpose": "wysyłka wiadomości", "location": "USA, DPF/SCC" }
  ],
  "serverLogDays": 14,
  "aiAssisted": true
}
```

`processors`: at most 10, each `name` (120 characters), `purpose` (160) and an optional `location` (80: where
the data are processed and, outside the EEA, the transfer safeguard), written in the site's language.
`serverLogDays`: a whole number from 1 to 365. `ipOnTheFly` and `basicStats`: `true` or left out. Every key is optional, and so is
the block.

**Machine-readable AI marking** (EU AI Act art. 50(2)): an AI-assisted site marks every page, also in a
`SITE_NOINDEX` build:

- in the head, next to the generator tag: `<meta name="ai-generated" content="text; Mytko Factory">`, what was
  made with AI (`text`: the texts and their layout), then `; ` and the system;
- in the JSON-LD `@graph`, on the `WebSite` node (every page has it, while `WebPage` is left out of noindex
  pages such as `/privacy`): `"digitalSourceType": "https://schema.org/CompositeWithTrainedAlgorithmicMediaDigitalSource"`.
  `digitalSourceType` is schema.org's property of any `CreativeWork` for the IPTC digital source type; the
  *composite with trained algorithmic media* code says the content mixes AI output (the texts, the layout)
  with the owner's own (business data, photos, edits).

---

## Main Features

### Design System

The project uses design tokens as the source of truth for:

- colors
- spacing
- typography
- radius
- shadows
- motion
- z-index

Tokens are generated into SCSS custom properties and used across the whole project.

Semantic colors exist in two schemes with the same token names:

- `semanticColors` — light
- `semanticColorsDark` — dark

Both live in `src/design-system/tokens/semantic/color-semantic.ts`.
`npm run tokens` generates `:root` (light), `:root[data-theme="dark"]` and an automatic
`prefers-color-scheme: dark` block. Components only use semantic tokens, so they work in both schemes.

---

### Layout Primitives

Available layout primitives:

- `Container`
- `Section`
- `Stack`
- `Cluster`
- `Grid`
- `Split`
- `Sidebar`

These components are used to compose page layouts without rewriting the same CSS repeatedly.

Spacing props (`space`, `gap`) accept **only spacing token names**
(`"0"`, `"xs"`, `"sm"`, `"md"`, `"lg"`, `"xl"`, `"2xl"` … `"5xl"`) and render a
modifier class such as `stack--space-md`. Arbitrary values (`"13px"`) are not
supported on purpose: layouts stay predictable and no inline `style` is needed,
which keeps the Content Security Policy strict. `Sidebar` width is `"sm" | "md" | "lg"`.

---

### UI Components

Available UI primitives:

- `Button`
- `Link`
- `Card`
- `Tag`
- `Divider`
- `Progress` (v3.3) — a ring or a horizontal bar filled to `value` 0–100

`Progress` draws the fill with SVG attributes (no inline styles, CSP-safe), so without
JavaScript and in screenshots it shows the final state; just before it scrolls into view it
empties and fills with a CSS transition at the pace of the count-up numbers (no animation with
reduced motion). Its accessible name is the percentage (`role="img"`, `aria-label="75%"`) or
`label`; `decorative` hides it from screen readers. Content in the slot sits inside the ring;
`--progress-fill`, `--progress-track` and `--progress-thickness` (bar) restyle it.

```astro
<Progress value={75} />
<Progress value={98} variant="bar" label="Zadowoleni klienci: 98%" />
<Progress value={100} decorative><span>4,9</span></Progress>
```

---

### Form Components

Available form primitives:

- `FormGroup`
- `FormField`
- `Label`
- `FieldHint`
- `FieldError`
- `Input`
- `Textarea`
- `Select`
- `Checkbox`
- `Radio`
- `Switch`

---

### Media Components

Available media primitives:

- `Img`
- `Picture`
- `Figure`
- `Icon`

`Icon` uses the per-site SVG sprite built from the Lucide set (see Icons).

---

### Section components

Every section variant lives in `src/sections/<type>/` and renders through `SectionShell`
(anchor id, tone, spacing, `data-section-type` for the tests). Shared building blocks:
`Accordion` (`components/ui`), `ContactForm` (`components/form`: the form alone, laid out by
its own width), `Slider` and `Lightbox` (full-screen photo viewer on a native `<dialog>`:
arrows, swipe, Escape, captions, counter; `components/widgets`), `SectionHeader`, `Actions`,
`RichText`, `EmbedFrame` (`sections/_shared`). There is no separate "widgets" layer any more.

Site layouts (`src/layouts/`): `BaseLayout`, `Header`, `Navbar`, `Footer`.

`Button` renders a `<button>` by default and a link styled as a button when `href` is set:

```astro
<Button href="/contact" size="lg">Contact</Button>
```

---

## Contact Form Backend

The `ContactForm` widget posts data to:

```txt
/api/contact
```

The backend flow:

```txt
ContactForm.astro
  ↓
src/site/routes/contact-api.ts (injected as /api/contact in contact.mode "local")
  ↓
validateContactForm.ts
  ↓
sendContactMessage.ts
  ↓
console delivery / Resend
```

Server-side checks follow the form's fields (`contact.form.fields`, or the default form):
required fields, the type of each (email, phone, a select's options, date, number), length
limits (also `maxlength` in the form), privacy consent, honeypot, line breaks removed from
single-line values (email header safety) and a rate limit of 5 valid messages per 10 minutes
per IP (invalid attempts do not count). The pure check is `src/lib/contact/checkSubmission.ts`
(no Astro: a form service can use it with the site's field list and a dictionary).
A filled honeypot gets a normal "sent" answer and nothing is sent. v3.27.2: the honeypot is `contact_hp` (id
`contact-hp`, its label "Leave this field empty" in the site's language, off-screen, `aria-hidden`, `tabindex="-1"`,
`autocomplete="off"`): some browsers' autofill filled the old `website` field in for real visitors. A filled
`website` still counts as a bot (`HONEYPOT_FIELDS`: a page built before 3.27.2, from a cache, sends that one).

Without JavaScript the form still works: the browser posts it natively and the
visitor is redirected to `/contact/sent` or `/contact/failed`. v3.12: the "failed" page links back
to the page that holds the contact section, at that section (`/#kontakt`), found at build time
(`src/site/contact-link.ts`).

In development the form logs submissions to the terminal by default.
In production `CONTACT_DELIVERY_MODE` **must** be set — otherwise the form
returns an error instead of silently dropping messages.

Example `.env`:

```env
CONTACT_DELIVERY_MODE=console
```

When the form is submitted correctly, the data appears in the terminal running:

```bash
npm run dev
```

not in the browser console.

---

### Contact modes

```json
"contact": { "mode": "local" }
"contact": { "mode": "remote", "endpoint": "https://forms.example.com/v1/submit" }
```

- **local** — the site runs `server.mjs` with `/api/contact` (Docker); mail via Resend.
- **remote** — a **purely static** build (no Node, no adapter, no `/api/contact`). The form posts
  to `contact.endpoint`; the CSP allows only that origin (`form-action`, `connect-src`).
  Serve the output with any static server — `deploy/Caddyfile.example` has the same headers
  and caching as `server.mjs` (which also serves static builds: `OUT_DIR=<dir> node server.mjs`).

### The form's fields (`contact.form`, since 3.8)

```json
"contact": {
  "mode": "local",
  "form": {
    "submitLabel": "Poproś o wycenę",
    "successMessage": "Dziękujemy! Oddzwonimy w ciągu jednego dnia roboczego.",
    "fields": [
      { "id": "name", "type": "text", "label": "Imię", "required": true, "width": "half", "icon": "user" },
      { "id": "phone", "type": "tel", "label": "Telefon", "required": true, "width": "half", "icon": "phone" },
      { "id": "service", "type": "select", "label": "Czego potrzebujesz?", "required": true, "options": ["Bukiet", "Dekoracje ślubne"] },
      { "id": "date", "type": "date", "label": "Termin", "width": "half", "icon": "calendar" },
      { "id": "guests", "type": "number", "label": "Liczba gości", "width": "half" },
      { "id": "details", "type": "textarea", "label": "Szczegóły", "placeholder": "Kolory, kwiaty, budżet…", "maxLength": 1000 },
      { "id": "callback", "type": "checkbox", "label": "Proszę o telefon zwrotny" }
    ]
  }
}
```

- Without `form` (or without `fields`) the form is the one before 3.8: name, e-mail, subject,
  message, with labels and messages from the dictionary (`src/lib/contact/fields.ts` `DEFAULT_FIELDS`).
- Field types: `text`, `email`, `tel`, `textarea`, `select` (with 2–20 different `options`), `checkbox`
  (its `label` is its text), `date`, `number`. Each field: `label`, optional `placeholder` (an example in
  the empty field; for a select the text of its empty first choice, "Choose…" by default; not for
  checkbox and date), `hint` (a line under it), `required`, `width` (`full`, or `half`: side by side when
  the form is wide enough; pair half fields), `icon` (an engine icon at the start of text, email, tel,
  date and number fields), `minLength` / `maxLength` (text, textarea, tel; within the type's own limit;
  the minimum is checked by the server, in the site's language).
- Autofill: `autocomplete` (an HTML token: `given-name`, `family-name`, `organization`, `street-address`,
  `postal-code`, `address-level2`, `country-name`, `bday`, `off`…); without it the engine picks one by type
  (email, tel) and by id in English and Polish (`company`/`firma`, `city`/`miasto`, `postal-code`/`kod-pocztowy`,
  `last-name`/`nazwisko`…; `src/lib/contact/fields.ts` `AUTOCOMPLETE_BY_ID`). Not on checkbox and select.
- `successMessage` (v3.27.2): the site's own text under the form once the message is sent, one line, at most 200
  characters (`SUCCESS_MESSAGE_MAX`); also on `/contact/sent`, the page a visitor without JavaScript lands on. It wins
  over the server's or the form service's `message` (a bot's fake success reads the same); without it the
  dictionary's text, or the answer's `message` when there is one. Errors stay the engine's own texts.
- Rules: at most 12 fields; `id`s unique, of lowercase letters, digits and `-`, starting with a letter,
  at most 32 characters; none of the form's own names (`website`, `contact_hp`, `privacy`, `siteid`, `lang`, `form`,
  `fields`, v3.27.2 `challenge`, `nonce`) or the form element's properties a control would shadow (`action`, `method`, `submit`,
  `reset`, `elements`, `length`, `target`, `enctype`, `encoding`, `dataset`); no field id may produce
  another's DOM id (`email` and `email-error`; v3.27.2 nor the honeypot's `contact-hp`: no field `hp`); at least one **required** `email` or `tel` field so the
  reply can reach the visitor. Section ids cannot take the fields' DOM ids (`contact-<id>`,
  `contact-<id>-error`, `contact-<id>-hint` when the field has a hint).
- `"enabled": false`: no form on the site. Every contact variant shows the heading and the contact
  details only (a business-card site reached by phone or e-mail): `business.phone` or `business.email` is
  then required, `showDetails` must stay on, and a local site's `/api/contact` answers 404.
- The e-mail lists every filled answer under its label in the form's order; the reply goes to the
  first e-mail field (none: no reply-to); the subject line uses a single-line `subject` field, else
  `name`, else the site's name.

#### The form's contract in the catalog

`npm run catalog` also writes, next to `catalog.json` in `dist-catalog/`, `form-contract.json` (field types, limits, patterns,
rules, autofill, the default form, and the messages and e-mail texts of every language) and `form-check.mjs`
(`lib/contact/fields.ts` + `checkSubmission.ts` as one plain ES module, no imports). A form service imports
`form-check.mjs` and runs `checkSubmission(body, site's fields or defaultFields, messages[lang])` with any
body that has `get(name)` (a `FormData`, a `URLSearchParams`): it judges a submission exactly as this engine's
own `/api/contact` does. Both files are regenerated with the catalog; never edit them. v3.27.2: `form-check.mjs` also
has `formProblems(form)` (the fields' rules together, each problem with its path and message: the schema's own check)
and `isHoneypotFilled` takes both names; `form-contract.json` has `honeypotFields`, `successMessageMax` and `challenge`
(what the form sends for the service's challenge).

#### Contact API contract (for the shared form service)

`POST <endpoint>` with `multipart/form-data` or `application/x-www-form-urlencoded`:

| Field | Required | Notes |
|---|---|---|
| `siteId` | yes | `site.json` siteId — the service maps it to the site's domain and recipient |
| `lang` | yes | site language, for messages and emails |
| the form's fields | as set | one value per field `id` of `contact.form.fields` (checked by their rules: the service keeps the site's field list, given with the site, and runs `checkSubmission`); without a list the default form: `name` (2–100 chars, single line), `email` (valid, ≤ 254), `subject` (optional, ≤ 150, single line), `message` (10–5000) |
| `privacy` | yes | non-empty (checkbox `on`) |
| `contact_hp` | no | v3.27.2 honeypot: when filled, answer like a success and send nothing |
| `website` | no | the honeypot of pages built before 3.27.2 (cached ones still send it): the same |
| `challenge`, `nonce` | no | v3.27.2: the service's challenge token and its solution (below); missing when the challenge could not be fetched |
| `returnTo` | no | v3.12: the path of the form on the site with its section (`/#kontakt`, `/kontakt#form`): where a "failed" answer may send the visitor back (a path only; the service puts the site's domain in front) |

The request comes from the site's origin (`Origin` header): allow it with CORS and reject other origins.

**The challenge (v3.27.2)**: an invisible check without cookies or third parties (`src/lib/contact/challenge.ts`),
only for a site that asks for it (`contact.challenge: true` in remote mode; a form service without challenges, such as
a third-party one, is never asked). At
the visitor's first touch of a field (focus or input, not on load) the form asks `GET <origin of the endpoint>/v1/challenge?site=<siteId>`
(no credentials; `connect-src` already allows the service's origin) and expects `200 { "token": "<opaque>",
"difficulty": <bits> }` (14 in production; the form solves at most 24). It finds the smallest whole `nonce` from 0
whose SHA-256 of the UTF-8 string `<token>:<nonce>` starts with `difficulty` zero bits (Web Crypto, in batches of 1024,
about a quarter of a second for 14 bits) and sends `challenge` (the token) and `nonce` with the message. A send before
it is solved waits for it under the usual "Sending…" line. A token goes with one message: after any answer it is
dropped, and after a refusal (any answer without success, maybe the token's: too early, used, expired) a new one is
fetched and solved at once, so it is ready and old enough when the visitor sends again; after a success the next
touch fetches one. No challenge (an older service, an error, no network, a wrong answer): the form is sent without
the two fields, the visitor is never held back. The service judges the token (its signature, its age, once only), the
proof and the time to fill in; its refusal text is its own `message`, shown in the status line. Local mode has no
challenge.

Responses when the request has `Accept: application/json` (the form's JavaScript):

```json
{ "success": true, "message": "…" }
{ "success": false, "message": "…", "errors": [{ "field": "email", "message": "…" }] }
```

Status codes: `200` sent, `400` validation (field errors as above), `429` rate limited,
`500` delivery failed. Without `Accept: application/json` (no JavaScript) answer
`303 See Other` to `https://<site domain>/contact/sent` or `/contact/failed` — the domain comes
from the `siteId` mapping, never from the request (no open redirects).

`npm run test:remote` builds the demo in remote mode and checks all of the above on the site side.

## Environment Variables

Create `.env` from `.env.example`.

```env
SITE_URL=http://localhost:4321
PUBLIC_GA_MEASUREMENT_ID=
CONTACT_DELIVERY_MODE=console
```

Email delivery through Resend:

```env
CONTACT_DELIVERY_MODE=resend
RESEND_API_KEY=
CONTACT_TO_EMAIL=
CONTACT_FROM_EMAIL=
```

Preview builds for the factory editor only ([Editor Preview Bridge](#editor-preview-bridge)):

```env
PREVIEW_EDITOR_ORIGIN=https://factory.mytko.dev
```

v3.12: builds no search engine may index, e.g. the factory's previews ([SEO and Indexing](#seo-and-indexing)):

```env
SITE_NOINDEX=1
```

---

## Installation

```bash
npm install
```

---

## Development

```bash
npm run dev
```

Then open:

```txt
http://localhost:4321
```

Useful pages:

```txt
/           - demo home page
/contact    - contact form demo
/privacy    - privacy placeholder
```

---

## Build

```bash
npm run build
```

Run lint, type check and build together:

```bash
npm run validate
```

Run the production build locally (same server as in Docker):

```bash
npm run build
npm start
```

---

## System Build

Before production build, the project can generate system assets:

```bash
npm run tokens
npm run build-icons
npm run build:fonts
npm run build:app-icons
```

Recommended combined script:

```bash
npm run build:system
npm run build
```

---

## Icons

One consistent family: **Lucide** (`lucide-static`, ISC license) — 149 icons curated
for small-business sites in `src/design-system/icons/library.ts`, grouped into 12
categories (contact, time & booking, business, food, beauty & health, sport, auto,
home & construction, education, media & events, nature & pets, general) with Polish
and English keywords. `catalog.json` lists them for the orchestrator; site.json uses
them by name (`services` and `features` items, footer social links).

`npm run build-icons` (part of `build:system`) puts only the icons the site needs into
its sprite — the engine's own (`arrow-right`, `check`, `mail`, `map-pin`, `phone`) plus every `icon`
in site.json — so a page downloads a few KB. `ICONS=all npm run build-icons` builds the
whole set. The Lucide license is copied to `public/icons/LICENSE-lucide.txt`.

**Adding an icon:** add an entry to `icons` in `library.ts` (category, keywords and the
Lucide name in `lucide` when it differs), then `npm run build:system`.

**Not offered to the AI** (v3.28.4): `UNOFFERED_ICONS` in `library.ts` lists the icons a site may keep but the AI
that writes sites is never offered: `catalog.json` `icons` and the icon lists of `site.schema.llm.json` leave them out
(`scripts/site/catalog.ts`), `site.schema.json` and the site schema keep them, so a site.json that has one still
validates and renders. Today that is `sparkles`, the universal symbol of AI: on a business's site it reads as a
generated page. It stays in the set (and in the count above).

```astro
---
import Icon from "@/components/media/Icon.astro";
---

<Icon name="mail" />
```

Icons follow the text color (`currentColor`) in light and dark schemes. Brand logos
(Facebook, Instagram…) are not included — they are trademarks; social links use
`external-link`.

---

## App Icons and Manifest

Source: `meta.icon` in site.json (square SVG or PNG, at least 512×512). Without it the
build draws a monogram: the first letter or digit of `meta.name` on the accent color (v3.35.1: each letter
from the Inter subset that has it, `scripts/text-paths.js`; the Open Graph text card too).
`npm run build:app-icons` (part of `build:system`) generates `favicon.ico`,
`favicon.svg` (SVG sources and monograms), `icons/icon-192.png`, `icons/icon-512.png`
and `icons/apple-touch-icon.png` (opaque), plus the Open Graph image when
`meta.seo.image` is not set (v3.12: the home page's hero photo cropped to 1200×630 around its
focal point, the text card only without one), and `icons/logo.png` from `meta.logo` for structured
data (v3.12; an uploaded icon serves without a logo, a monogram never);
`site.webmanifest` is generated from site.json.

---

## Fonts

Fonts come from `@fontsource-variable` packages (SIL Open Font License) — no font
files are committed. `src/design-system/fonts/library.ts` lists the families and the
12 pairs; the site picks one with `theme.fontPair` (default: the archetype's pair).

`npm run build:fonts` (part of `build:system`, `scripts/build-fonts.ts`) copies only
the families of that pair and only the subsets the language needs — `latin` and
`latin-ext`, plus `cyrillic` for Cyrillic languages — to `public/fonts/` with a
content hash in each file name, and generates:

- `src/styles/abstracts/_fonts.scss` — `@font-face` rules (variable weight range,
  `unicode-range`) and a metric-matched `"<Family> Fallback"` face per family
  (local Arial / Times New Roman with `size-adjust` and ascent/descent overrides);
- `src/design-system/fonts.generated.ts`: the regular face of the main script is preloaded
  (v3.12: `latin-ext` too for languages whose letters are in it, e.g. Polish, Czech, Turkish:
  `preloadSubsets` in `library.ts`, so ą ę ł ś ż come without a second font swap);
- `public/fonts/LICENSES.txt` — the licenses of the shipped fonts.

**Adding a family:** `npm install @fontsource-variable/<family>`, add it to
`fontFamilies` (and a pair to `fontPairs`) in `library.ts`, then
`npm run build:system`. `tests/unit/fonts.test.ts` checks that every pair resolves.

---

## Creating a New Site

1. Copy a fixture: `cp -r sites/_fixtures/cafe-warm sites/<client>`.
2. Edit `site.json` (`siteId`, `meta`, `business`, `theme`, pages and sections) and put the
   images in `assets/` with their `alt` text in `assets/assets.json`.
3. `npm run site:validate -- --site sites/<client>` — every problem is one readable line.
4. `npm run site:preview -- --site sites/<client>`, then `npm run site:report` before launch.

Pages are never written as `.astro` files: add a page to `pages[]`, a section to its
`sections[]`. New layouts of a section are new **variants** (see "Section catalog");
components in `src/components/` are the building blocks variants are made of.

---

## Testing

```bash
npm run validate         # system build, lint, unit tests (Vitest), type check, build
npm run test:unit        # Vitest only
npm run test:e2e         # Playwright: builds the demo with test values, browser tests
npm run test:lighthouse  # Lighthouse CI on the test build (run after test:e2e)
npm run test:broken-site # an invalid site.json stops validation and the build
npm run test:remote      # contact "remote" mode produces a purely static site
npm run test:outside     # builds into a folder outside the project, both contact modes
npm run test:catalog     # generated min/max catalog in all 8 archetypes
npm run test:fixtures    # the six fixture sites (+ report gates for three of them)
npm run test:bridge      # editor preview bridge: the demo built for an editor, in its iframe
npm run test:custom-css  # v3.27.1: the site's own button CSS in a real build (in its layer, refused CSS left out)
npm run test:contact-remote # v3.27.2: the demo's form in remote mode against a played form service (the challenge)
npm run ci               # validate + broken-site + remote + outside + custom-css + e2e + Lighthouse + bridge + contact-remote
npm run test:docker      # production Docker image smoke test (needs Docker)
```

End-to-end tests (`tests/e2e/`, desktop and mobile Chrome, demo site):

- **pages** — status, one `<h1>`, `lang`, title, description, canonical, valid JSON-LD,
  404 page, trailing-slash redirect, `robots.txt`, sitemap, manifest, icons
- **a11y** — axe-core WCAG 2.2 AA on every page, light and dark scheme
- **cookies** — banner without focus stealing, reject, accept (GA loads only after
  consent), reopening from the footer, equal button weight; v3.12: right after the skip
  link, Escape minimises it, focus back to "Cookie settings", focused elements above it
- **contact** — successful send, field errors (focus on the first invalid field),
  consent and length validation, rate limit, honeypot, header injection, no-JS
  redirect, `405` with `Allow`; v3.12: the form's own check in the site's language
  (`novalidate`), the required note, focus on the status line after sending; v3.27.2: the site's own text once
  sent (also on `/contact/sent`), the honeypot `contact_hp` (and `website`)
- **contact-remote** (`npm run test:contact-remote`, v3.27.2): the demo in remote mode, the form service played by
  the test: the challenge asked for at the first touch (not on load), solved (the smallest nonce) and sent with the
  message, a new one at once after a refusal, the form sent without one when the service has none
- **keyboard** — skip link, mobile menu (Enter, Tab into links, Escape returns focus,
  outside click closes; v3.12: the page behind is inert, a section link focuses the
  section's heading), navigation without JavaScript, visible focus
- **focus** (v3.12): every keyboard stop shows its focus ring with 3:1 against what it
  is drawn on (also brand-colored panels); the generic site tests run it on every page
- **security** — headers on pages, 404, API and static files, CSP without
  `unsafe-inline`, immutable assets/fonts/sprite, `/_image` disabled, no inline `style`; v3.37: every built page
  sends its own policy as a header with `frame-ancestors 'none'` and nothing of it is blocked, `security.txt`
- **editor-bridge** (`npm run test:bridge`, `PREVIEW_EDITOR_ORIGIN`) — the demo in an iframe of a
  tiny editor page on another port: ready, layout, focus, select, links do not navigate, messages
  of another origin ignored, `frame-ancestors`; without the variable: no bridge in the build. v3.27.1: a kind's
  button scrolled to and a section in focus move the frame only (the editor's page has room to scroll and stays),
  the site's own button CSS live (a constructed sheet, refused CSS answered with its problems, removed). v3.27.2:
  the contact form live (fields added, removed, reordered, typed values kept, the button's words, the text once sent,
  the form's own check on the new fields, a refused form not shown, off and on), the preview scrolled to the form;
  without the variable: no templates in the form; v3.28.4: no comment in the pages, their scripts and styles but the
  Factory signature (`tests/e2e/shipped.ts`). v3.27.3: placing a new section (an outline in each visible section,
  a slot after each one on the boundary and none before the first, nothing in `<main>` changed, the card focused and
  named, clicks on the page doing nothing, the slots following a new order, a slot chosen by a click and by Tab and
  Enter, Escape, the cancel button, `null`, the card dragged onto a slot, a press and a drop on the card choosing
  nothing, the page scrolled near the edge, a phone's width); without the variable: none of its code in the build
- **site** (`SITE_SMOKE=1`, any `SITE_DIR`) — one `<h1>` and valid JSON-LD per page,
  nothing overflows and no section container collapses at 320/768/1440 px, axe clean; v3.28.4: the footer's year is
  the visitor's, no comment shipped but the signature; used by the catalog and fixture tests

Every test fails on console errors or CSP violations. Google Analytics requests are
blocked in tests.

### Fixture sites

`sites/_fixtures/` holds six realistic Polish sites — a dance school (4 pages), a car
repair shop (one page) and a café (2 pages), each in two designs built from **the same
content**, like the two proposals the orchestrator makes for a brief:

| Site | Archetype · accent | Notes |
|---|---|---|
| `dance-elegant` / `dance-energetic` | elegant · pink / energetic · purple | 4 pages: schedule, team, map; hero split-image / minimal |
| `auto-corporate` / `auto-bold` | corporate · orange / bold · yellow | stats, process; hero panel / cover; corporate uses contact `remote` |
| `cafe-warm` / `cafe-premium-dark` | warm · orange / premium-dark · yellow | partner logos, map; premium-dark is a dark site |

`npm run test:fixtures` also runs `site:compare` on every pair. Images are generated abstract
placeholders (no stock photos or licences) — real photos come from the client or the
generator, not from the engine. The content lives in `scripts/site/make-fixtures.ts`; after
changing it run `npx tsx scripts/site/make-fixtures.ts` and commit the result.

Lighthouse thresholds (`lighthouserc.cjs` and `site:report`): performance ≥ 90,
accessibility, best practices and SEO ≥ 95.

GitHub Actions (`.github/workflows/ci.yml`) on every pull request and push to `main`:
quality (validate, broken site, remote mode, e2e, Lighthouse), Docker smoke test,
catalog in 8 archetypes and the fixture sites; reports are uploaded as artifacts.

The first run needs Playwright's Chromium: `npx playwright install chromium`.

---

## Breakpoints

`@include mq(md)` is **mobile-first** — styles apply from the breakpoint up
(`min-width`). Use `@include mq-down(sm)` for styles below a breakpoint.
Breakpoints: `sm` 640px, `md` 768px, `lg` 1024px, `xl` 1280px, `2xl` 1536px.

---

## Deployment Notes

Pages are static; the contact form API runs on demand. The site is served by
`server.mjs` (Astro's Node handler plus security and caching headers) inside Docker:

```bash
cp .env.example .env   # set SITE_URL, PUBLIC_GA_MEASUREMENT_ID, CONTACT_* values
docker compose up -d --build
```

`SITE_URL` and `PUBLIC_GA_MEASUREMENT_ID` are build-time values (passed as build args by
`compose.yaml`). The container listens on `127.0.0.1:4322` and is meant to sit behind a
reverse proxy (e.g. Caddy) that handles HTTPS and compression.

`npm run test:docker` builds the image and checks that it really runs in production
mode (HSTS, contact form refuses to "send" without `CONTACT_DELIVERY_MODE`, no GA
debug mode, immutable font caching). CI runs it on every pull request.

---

## Editor Preview Bridge

v3.6: the factory editor shows a preview build of the site in an iframe next to its sections panel
and drives it with `window.postMessage`. The build gets the editor's origin:

```bash
PREVIEW_EDITOR_ORIGIN=https://factory.mytko.dev SITE_URL=https://<preview host> \
  npm run site:build -- --site <site dir> --out <dir>
```

Without `PREVIEW_EDITOR_ORIGIN` (every production build) the bridge is not even imported — no
script, no CSS (`virtual:editor-bridge`; the e2e suite checks it). Anything but an http(s) origin
stops the build. `server.mjs` with the same variable sends `Content-Security-Policy: frame-ancestors
<origin>` instead of `X-Frame-Options: DENY`; a Caddy preview host needs the same header (a
`<meta>` policy cannot allow framing).

The bridge (`src/components/EditorBridge.astro`) runs only when the page is in a frame. It posts to
the editor's origin only, never `"*"`, and ignores every message that does not come from the parent
window with the editor's origin. The editor sends its messages after `factory:ready`.

| Direction | Message | What happens |
|---|---|---|
| preview → editor | `{ type: "factory:ready", page, sections: [{ id, type, variant, title }] }` | on load: the page path (`/`, `/contact`) and its sections in DOM order; `title` is the section's heading text or `null` |
| editor → preview | `{ type: "factory:layout", order: [ids], hidden: [ids] }` | sections in `<main>` reordered without a reload: the listed ids first, the others after them in their order, unknown ids ignored; the first section stays first (it has the page's only `<h1>`); `hidden` ones get the `hidden` attribute, the others lose it |
| preview → editor | `{ type: "factory:layout-applied" }` | after every layout message |
| editor → preview | `{ type: "factory:focus", id }` | smooth scroll to the section (instant with reduced motion) and an outline (`.is-editor-focus`) until the next focus; `id: null` clears it. v3.27.1: the frame's own window scrolls (`window.scrollTo`, the section under the sticky header); the editor's page around the frame never moves |
| preview → editor | `{ type: "factory:select", id }` | the visitor clicked inside a section |
| (a click) | a link to another page of the site | v3.28.2, in the editor's frame only: the page opens there (`sitePageLink`: same origin, another path, no `target`, no `download`) a moment after the click (280 ms; Enter at once) and says `factory:ready` from there; a double click edits the link's words instead (the inline editor, as for a button); a photo under the link (a post card's cover) stays a photo's click. Other links (other sites, `tel:`, `mailto:`, new tabs, files) do nothing; a preview in its own tab keeps its page (the panel lives in it) |
| preview → editor | `{ type: "factory:button", kind, section }` | v3.11: a click on a button the site styles (`primary`, `secondary`, `ghost`): nothing else happens (no link, no form, no frame); its kind is highlighted; `section` is the section's id or `null` (header, footer) |
| editor → preview | `{ type: "factory:button-style", styles }` | v3.11: a `theme.buttons` value shown live, without a rebuild: checked value by value (anything else dropped) and set as the same custom properties the build makes, with the same rule for parts with their own palette; `styles: null` goes back to the built style |
| preview → editor | `{ type: "factory:button-style-applied" }` | after every style message |
| editor → preview | `{ type: "factory:focus-buttons", kind, scroll? }` | v3.11: a dashed outline on every button of the kind; `kind: null` clears it. v3.27.1, `scroll: true`: the first button of the kind the page shows (not in a hidden section or the closed phone menu) in the middle of the frame's own window (it stays put in the sticky header) and a pulse in the focus ring's color for 1.6 s (`.is-editor-button-pulse`; a static outline with reduced motion) |
| editor → preview | `{ type: "factory:custom-css", scope: "buttons", css }` | v3.27.1: the site's own button CSS ([Own button CSS](#own-button-css-themecustomcss-since-3271)) shown live, checked with `checkButtonsCss` first. Passed, it is the scope's one constructed style sheet (`buttonsCssSheet`: as the build puts it, scoped out of the header) in `document.adoptedStyleSheets` (in the layer `custom.buttons`), replaced by every message; `""` (or `null`) removes it; refused, the page keeps what it shows. The first message takes the built CSS out of the page, so what the developer deletes goes at once too |
| preview → editor | `{ type: "factory:custom-css-applied", scope, ok, problems }` | v3.27.1: after every custom-css message: `ok` and the `problems` of `checkButtonsCss` (`[{ line, column, code, detail? }]`) |
| editor → preview | `{ type: "factory:contact-form", form: { enabled, fields?, submitLabel?, successMessage? } }` | v3.27.2: the "Formularz" tab's `contact.form` shown live, without a rebuild ([Contact form live](#contact-form-live-v3272)). Checked with the schema's rules first (`parseContactForm`: every value as `contact.form` takes it, then `formProblems`); a form the schema would refuse is dropped and not answered |
| preview → editor | `{ type: "factory:contact-form-applied", forms }` | v3.27.2: after every contact-form message the page shows: how many forms of the page show it (`0`: a page without a form, also a site built with the form off: the change shows after the next build) |
| editor → preview | `{ type: "factory:focus-form" }` | v3.27.2: the frame's own window scrolls to the page's first contact form, its top under the sticky header (a form switched off: its section); no highlight |
| editor → preview | `{ type: "factory:place", place: { title, hint, slot, cancel } }` | v3.27.3: placing a new section ([Placing a new section](#placing-a-new-section-v3273)): every visible section outlined, a slot after each one, the card at the bottom of the window. The texts in the client's language: `title` the new section's name on the card (1 to 80 characters), `hint` the line under it (1 to 160), `slot` every slot's words (1 to 40), `cancel` the card's button (1 to 40); each trimmed, one line, no invisible characters (`parsePlaceTexts`), else the message is dropped. Sent again while placing, the new texts replace the old ones. `place: null` ends placing, without an answer. Only while the editor drives the page (in a tab: the panel open) |
| preview → editor | `{ type: "factory:place-at", after, page }` | v3.27.3: the client chose a slot (the card dropped on it, a click, Enter or Space): `after` is the id of the section the new one follows (never before the first section), `page` the page's path (`/`, `/contact`); placing ends |
| preview → editor | `{ type: "factory:place-cancel" }` | v3.27.3: the client left placing (the card's cancel button, Escape, in a tab the panel closed); placing ends |
| preview → editor | `{ type: "factory:image", section, asset, src, alt }` | v3.17: a click on a photo of a section, after its `factory:select`: nothing else happens (no link, no lightbox). `asset` is the photo's id in `assets.json` (`"img-3"`), `src` the path of the file the browser shows (`currentSrc`, e.g. `/_astro/img-3-ab12cd34.DrhLoewG_Z1KcIap.webp`), `alt` its alt text (`""` for a decorative one) |
| preview → editor | `{ type: "factory:text", section }` | v3.17: a double click on a section's text (not on a button the site styles, a form field or a photo): the editor opens that section's texts; the word is not selected |
| preview → editor | `{ type: "factory:suggestion", section, action }` | v3.19.1: a click on a suggestion box's link (`action: "add"` for `?section=`, `"dismiss"` for `?dismiss=`): nothing else happens, the editor adds or dismisses that box (instead of the button style the link wears) |
| editor → preview | `{ type: "factory:texts", sections: { [id]: [{ path, kind, value, max }] } }` | v3.21: the texts of the page's sections the client may change in place (`kind`: `text`, `textarea`, `rich`), checked field by field |
| preview → editor | `{ type: "factory:text-edit", section, path, value }` | v3.21: a text changed in place (its new words, plain text); a rich text is not edited in place: its click sends `factory:text` with `field` (the editor's dialog at that field) |
| preview → editor | `{ type: "factory:icon", section, path, name }` | v3.29: a click on an icon of the content (a service's, a feature's, a process step's, a team member's or the footer's profile link), after its section's `factory:select` (none for the footer's): nothing else happens (no link). `section` is the section's id, or `"footer"` / `"navbar"`; `path` where the content holds the icon, as the editor saves texts (`items.2.icon`, `steps.0.icon`, `members.1.socials.0.icon`, `footer.socialLinks.0.icon`, a button's `primaryAction.icon` or `link.icon`); `name` the icon shown (an icon list's item without one shows `check`). The icon under the pointer gets a box around it (also under a card's stretched link) |
| editor → preview | `{ type: "factory:icon-set", section, path, name }` | v3.29: the editor's pick shown at once, without a rebuild: every icon with that path in that part (Bento's first feature shows its icon twice) drawn from the whole set the preview carries (`virtual:form-icons`: the sprite holds only the icons the site uses). Checked first: a part, an icon's path, a name of the set; anything else dropped |
| editor → preview | `{ type: "factory:preloader", preloader: { mode, text, figure, icon } \| null, replay? }` | v3.36 (feature `preloader`): the welcome screen with the panel's settings, before they are saved: the Factory's or the site's own with its line and figure (an icon drawn from the whole set the preview carries), held on screen instead of fading to the page; a change shows at once, `replay: true` plays it from the start, `null` takes it away. A preview build has both screens and every figure (`FactoryPreloader` `preview`), the ones not in use hidden; it never shows by itself in the frame. Checked first: a mode, a line of at most 80 characters, a name of the set (else the logo) |
| preview → editor | `{ type: "factory:map", section }` | v3.33: a click on a location section's map (the drawn map, its "Show the map", the contact map), after its `factory:select`: the editor's map settings; the map is not loaded in the editor |
| editor → preview | `{ type: "factory:hello" }` | v3.19, the panel beside a page in its own tab: the page answers `factory:ready` (the panel loads after the page) |
| editor → preview | `{ type: "factory:reload" }` | v3.19, in a tab: the site was built again: the page loads again, the panel opens at once (no sliding in) |
| editor → preview | `{ type: "factory:close" }` | v3.19, in a tab: the panel's own close button |
| editor → preview | `{ type: "factory:detach" }` | v3.20, in a tab: the panel went to a window of its own; its frame stays (hidden) as the relay, the page stays in the editor's hands, the round button brings the panel back |
| both ways | `{ type: "factory:attach" }` | v3.20, in a tab: the panel is back in the page (from its window), or the round button asks for it (the relay closes the window) |
| editor → preview | `{ type: "factory:access", edit }` | v3.19, in a tab: the answer of the editor's `/edycja/<label>/dostep` page in a hidden frame; `edit: true` only for the order's owner, signed in |

`factory:ready` also carries `features: ["buttons"]` since 3.11 (an editor offers button styles only
then), `["buttons", "images", "text"]` since 3.17. v3.27.1 adds `custom-css` (`factory:custom-css`) and `buttons-scroll`
(`factory:focus-buttons` with `scroll: true`), v3.27.2 `contact-form` (`factory:contact-form`, `factory:focus-form`),
v3.27.3 `section-place` (`factory:place`, `factory:place-at`, `factory:place-cancel`), v3.29 `icons` (`factory:icon`,
`factory:icon-set`). In a preview build an icon of the content carries `data-icon-field` (its path) and `data-icon` (its
name): `Icon.astro`'s `field`, given where a section or the footer draws an icon from its content; icons fixed in code
(contact details, arrows, checks of a price list) have none. Other builds carry neither.

#### Contact form live (v3.27.2)

A preview build (`PREVIEW_EDITOR_ORIGIN`, the builds with the bridge) draws, inside every contact form, a hidden
`<div data-contact-prototypes>` (with the dictionary's button words, text once sent, e-mail hint and select
placeholder) holding one `<template data-field-prototype="<type>">` per field type, made by the same
`ContactField.astro` as the real fields (a label with the required mark, the control, a placeholder, a hint, the error
line), and one `<template data-icon-prototype="<name>">` per icon a field may show (every icon of the set, drawn inline
from lucide-static by `virtual:form-icons`, `src/site/form-icons.ts`: the site's sprite has only the icons it uses).
Production builds have neither (their form's HTML is as before, apart from the honeypot).

`factory:contact-form` rebuilds the form's fields from those templates in the form's order (none: the default form
with the dictionary's labels): ids, names, `label for`, the required mark (`aria-hidden`), `required`, placeholder,
hint (`aria-describedby` with the error line, as the build sets it), width (`half`), the icon, a select's options, the
browser's autofill and length. What the visitor typed into a field stays while its id and type stay. The button's
words (none: the dictionary's), `data-msg-success` with `data-own-success` (the form's script reads them when the
message is sent) and `data-check-fields` (the form's own check reads them when it is sent) follow. `enabled: false`
hides the form, with its box when that holds nothing else (`data-editor-form-off`; an approximation: the section's
layout without a form, its other description, come with the next build); `enabled: true` shows it again.

#### Placing a new section (v3.27.3)

The client filled in a new section (a special section, a custom layout) in the editor's panel and chooses where on the
current page it goes; the page itself does not change, the factory builds the site with the section there afterwards.
`factory:place` with its texts starts it:

- **Nothing goes into the page.** Its sections keep their elements, order and classes (their tones and spacing may
  depend on them). One layer over the page, `.editor-place` (appended to `<body>`, absolutely placed at the page's top
  left), holds a dashed outline inside every visible section (`main > [data-section-type]`, 4 px in, so neighbours
  never merge; a dark dash over a white line, read on light and dark sections) and a slot after each one: none before
  the first section (it holds the page's h1 and stays first, as with `factory:layout`), its middle line on the boundary
  between a section and the next visible one, after the last one just below it (`placeSlots` in
  `src/site/editor-bridge.ts`). Hidden sections get nothing. The bridge places every box again, in document
  coordinates (a box's place in the window less the layer's), when the window's size changes, when `main` or `<body>`
  change size (a ResizeObserver), when fonts or photos load and after `factory:layout`, so the boxes stay on the
  sections at any width and scroll with the page.
- **A slot** is a real `<button type="button">` (`.editor-place__slot`, `data-after="<section id>"`): a dashed pill with
  the editor's `slot` words, named for a screen reader `"<slot>: after <section>"`. The section is its `aria-label`,
  its first heading (h1, h2, h3: `factory:ready`'s `title`) or its id; "after {section}" is `editorPanel.placeAfter`
  in the site's dictionary (12 languages). Pointed at, focused or dragged over, it lights (solid lime, a little taller;
  taller still for a finger, `pointer: coarse`). A click, Enter or Space chooses it.
- **The card** (`.editor-place-card`, a non-modal `role="dialog"` named by `title`, described by `hint`) is fixed at
  the bottom middle of the window (at most 28rem, a phone's width less 1rem gutters, above the safe area), over
  everything; in a tab it keeps beside the editor's open panel. On entering it takes the focus without scrolling the
  page; Tab goes on to its cancel button and the slots in the page's order. While the lit slot is in the window's lower
  30 % the card moves to the top (`.is-top`), so it never covers the slot being chosen.
- **Dragging the card** (its grip and words, `touch-action: none`; Pointer Events with pointer capture: a mouse, a
  finger, a pen): past 6 px a small ghost of it follows the pointer (`.editor-place-ghost`, above it, where a finger
  does not hide it), the slot nearest to the pointer lights (`nearestSlot`), and within 64 px of the window's top or
  bottom edge the page scrolls, faster nearer the edge (`autoScrollStep`, a requestAnimationFrame loop; only once the
  pointer has been away from the edges, as the card starts near the bottom one). Let go on the page, the lit slot is
  chosen; a press that hardly moved, let go on the card or outside the window: nothing.
- **Chosen**: `factory:place-at` with the section's id and `location.pathname`; **the cancel button or Escape**:
  `factory:place-cancel` (Escape before the site's menu, cookie banner and the panel). Either way the layer, the card
  and the ghost go, every listener with them, and the focus goes back where it was. `place: null` does the same
  without a message; in a tab, closing the panel cancels.
- **Meanwhile the page does nothing else**: the rest of `<body>` is `inert` (the editor's panel and its button in a tab
  excepted; restored afterwards), a click on the page selects no section, follows no link, opens no text and reports
  no photo or button, nothing is outlined under the pointer, a text being edited is finished first.
  `html[data-editor-place]` is set while placing. With reduced motion nothing animates.

Placing lives in the page only: a reload (a new build, `factory:reload`) ends it, and the page's `factory:ready` does
not say it was on, so an editor still placing sends `factory:place` again after it.

**Photos and texts (v3.17).** In a preview build every photo of the site that `Img.astro` draws (the
section photos, gallery items, post covers, team and testimonial portraits, raster partner logos) carries
its asset id, `<img data-asset="img-3">`, found from the image itself (`assetIdOf` in `src/site/assets.ts`:
the file's id in `assets.json`), so the call sites stay as they are. Production builds have no `data-asset`
(byte-identical HTML). Not marked: SVG images (logos drawn as `<img>`), the header logo, icons and the
lightbox. Only photos inside a section are reported (not the footer's band photo).

The bridge looks at everything under the pointer (`document.elementsFromPoint`), so a photo is found also
under an overlay (the cover hero) or under a card's stretched link, but not under text, a form field, a site
button or a widget's control (slider arrows, the before/after line), which keep their clicks. On hover the
photo gets a dashed outline (one box over the page, clipped like the photo) and a hand pointer.

The editor maps a click to the photo by `asset`. It is `null` only when two ids of `assets.json` share one
file (the picture cannot tell which one was clicked). The built file name names the source file too:
`/_astro/<source file name without its extension>.<hash>_<hash>.<format>`, e.g. `img-3-ab12cd34` for
`img-3-ab12cd34.webp`, whose id `assets.json` gives. `factory:text` names only the section: the texts are not
marked field by field.

In the editor, links do not leave the page: a click on a link to another site, `tel:`, `mailto:` or
a new tab only selects its section (the panel is the place to edit; header and footer links do
nothing). v3.28.2: in the editor's frame a link to another page of the site opens that page (a double click edits its
words); in a tab, where the page holds the panel, it does not. Links within the page, buttons, forms and widgets (menu, sliders, lightbox, FAQ) work as
usual, except that a click on a photo only reports it (v3.17: a gallery's lightbox does not open).
Opened on its own, outside a frame, a preview build behaves like a normal site (v3.19: for anyone but
its owner, see below).
v3.14: in the editor the bridge sets `html[data-editor]`, and every block shows as it is, without
entrance animations.

**The preview in its own tab (v3.19).** The editor's "open in a new tab" shows the preview on its own. The
bridge then asks the editor whether this visitor may edit it: a hidden frame of
`<editor origin>/edycja/<label>/dostep`, where `<label>` is the first label of the preview's host
(`20261123-gogzfa-a` of `20261123-gogzfa-a.preview.factory.mytko.dev`; `previewLabel` in
`src/site/editor-bridge.ts`, none for `localhost` or an IP address). The editor answers `factory:access` to
that host's origin only, `edit: true` only for the order's owner, signed in; no answer within 15 s, or
`false`: nothing happens and the page stays a normal site.

For the owner a round button sits in the bottom right corner (above a cookie banner while it shows), in the
Factory's own colors on every site. v3.28.5: in the Mytko look, Factory Lime with a black pencil (as the panel's main
button) and Factory Black once open; the panel's handle, the text popup, the place card and the outlines take the same
palette (Factory Lime, Factory Black, neutral greys). It slides in, from the right, the editor's panel: a frame of
`<editor origin>/edycja/<label>` (loaded on the first opening), `clamp(24rem, 32vw, 34rem)` wide, the whole
screen on phones (below 48rem, where the panel closes with its own button). Open, the button closes it, as
does Escape. While the panel is open the page behaves as in the editor's frame (`html[data-editor]`, clicks
select sections, photos and texts are reported, links do not leave the page, not even for the site's own pages) and the panel drives it with the
same messages; the panel is the child frame here, so it starts with `factory:hello`. Closed, the page is a
normal site again (no section in focus, no buttons highlighted). After a change that needs a build the panel
sends `factory:reload`: the page loads again with the panel open (sessionStorage `factory-editor:open`).

v3.19.1: the photo outline (`.editor-photo-outline`) stays under the panel and its button.

**Texts in place (v3.21).** With the editor driving the page, a click on a text the editor sent (`factory:texts`,
matched by its words as shown: `textFieldOf`, `shownText` in `src/site/editor-bridge.ts`) makes that element editable
(plain text) with a small bar: the counter against the field's limit, "Anuluj" and "Zapisz" (`editorPanel.save`,
`.cancel`). Enter (one line; Ctrl/Cmd+Enter in a longer text) or "Zapisz" sends `factory:text-edit` when the words
changed, Escape or "Anuluj" restores them, a click anywhere else saves. Hovered, such a text gets a dotted outline.
`factory:ready.features` has `"inline-text"`.

**Rich texts in place (v3.22).** A rich text is edited in place too, like in a word processor: a toolbar over it
(bold, italic, undo, redo: `editorPanel.bold`, `.italic`, `.undo`, `.redo`; Ctrl/Cmd+B and +I), its links kept as they
are; what is saved is richtext-lite (`richTextOf` in `src/site/editor-bridge.ts`: `**bold**`, `*italic*`, `[words](address)`,
paragraphs, line breaks). A plain text gets undo and redo only; pasted text comes in as plain words. Texts are matched by
their visible words (`visibleText`: links' "opens a new tab" notes left out). `factory:ready.features` has `"inline-rich"`.

**Texts in a popup (v3.23).** The click no longer makes the page's own element editable: a popup opens next to the text
(under it, above it when there is no room; `.editor-text-pop`), the text in it (a rich one with its marks and links, a
copy of what the page shows), the same toolbar over it, the counter, "Anuluj" and "Zapisz". The text on the page keeps
its outline while the popup is open; once saved, the page shows the new words until it is built again. Keys, pasting
and the saved format are as in v3.21 and v3.22; the messages are unchanged.

**Descriptions with marks, a fuller toolbar (v3.24).** The client's descriptions (every editable `textarea` field:
sections' and items' descriptions, quotes, bios, points, milestones, the footer's description and text) are shown
with `renderMarks` (`src/site/richtext.ts`: HTML-escaped, then `**bold**` and `*italic*`; no links, no line breaks;
`marksToPlain` for plain places), so the popup gives them bold and italic too. The popup's toolbar: bold, italic,
clear formatting, undo, redo (`editorPanel.clear`; a one-line text shows the first three unavailable,
`editorPanel.plainOnly` says why). The popup never goes under the editor's panel (`popupPlace`: the side with more
room, narrower when it must, always inside the window) and sits over everything. The footer's texts open it too
(`factory:texts` may carry `footer` and `navbar`; the edit comes back with that section), and a double click on a
button the site styles changes its words (one click still shows its style). `features`: `inline-marks`,
`inline-layout`.

**Every text with marks, changes shown at once (v3.26).** Every word text the client edits (headings, eyebrows,
buttons' words, names, roles, captions, questions, descriptions...) is shown with `renderMarks` (`src/site/marks.ts`,
re-exported by `src/site/richtext.ts`): `**bold**`, `*italic*`, HTML-escaped; words with marks sit in a
`<span class="marks">` and a text the site shows bold (a heading) with words the client un-bolded shows those
regular (`.marks` in base typography). Plain places (alt and aria texts, initials, the FAQ's structured data) use
`marksToPlain`. Data fields (`PLAIN_FIELDS`: numbers, prices, times, years, the wordmark, a frame's title) take no
marks: the popup shows bold and italic unavailable for them (`editorPanel.plainOnly`). `npm run test:marks` marks every
editable text of the catalog site, builds it and fails on any asterisk or HTML left in words, attributes or
structured data. The popup takes the text's own weight and slant (a bold heading opens with bold pressed; un-bolding
a word sets it apart), every change shows on the page at once (`renderMarks`, as it will be built), "Gotowe"
(`editorPanel.done`) keeps it and sends `factory:text-edit` (the editor saves by itself), "Anuluj" or Escape puts the
text back. A preview build allows `style-src-attr 'unsafe-inline'` (the browser un-bolds with style attributes);
production builds keep the strict policy. The panel's side edges change its width (`.factory-edit-panel__resize`,
`editorPanel.resize`: dragged, the arrow keys, a double click back to its own width; kept in localStorage).
`features`: `marks-all`, `inline-live`.

**The panel in a window of its own (v3.20).** The panel may move to a separate window (`factory:detach`): the page
keeps its frame, hidden, which the editor loads as `<editor>/edycja/<label>?relay=1` after a reload and which relays
between the window and the page; the page stays in the editor's hands (clicks select sections) and the round button
(`data-mode="window"`, `editorPanel.attach`) brings the panel back (`factory:attach` to the frame). The panel's place
survives a reload (sessionStorage `factory-editor:open`: `1` in the page, `window` in its window).

**Moving the panel (v3.25).** A strip at the top of the panel (`.factory-edit-panel__handle`, a button named
`editorPanel.drag`, "Przeciągnij panel") takes it anywhere across the window: dragged, the panel follows the pointer
(the handle holds it with pointer capture, and while `html[data-editor-drag]` is set no frame takes the pointer and
nothing slides) and, let go within 40 px of an edge or the middle, docks there; focused, the arrow keys move it a tenth
of the way at a time, Home and End take it to the left and right edge (the start and the end), a double click puts it
back at the right. Its place is a share of the room beside it, from the edge it opens at (`--factory-edit-shift`, 0 to
1: `panelShift` in `src/site/editor-bridge.ts`), so it stays inside the window at any width, and is kept for the next
opening of that preview in that browser (localStorage `factory-editor:panel-shift`). Nearer the other edge
(`data-side="start"` on the panel and the round button) the panel closes past that edge and the button sits on its
other side. Phones have no handle (the panel takes the whole screen). With reduced motion nothing slides. The panel
keeps its id (`#factory-edit-panel`) and its open state (`.is-open`) wherever it stands, so the text
popup keeps clear of it.

A preview build's policy allows framing the editor (`frame-src` gets `PREVIEW_EDITOR_ORIGIN`,
`cspForSite(site, gaId, editorOrigin)`); production builds have no bridge, no button and no such source. The
names of the button, the panel and its handle are `editorPanel.open`, `.close`, `.panel` and `.drag` in the site's
dictionary.

---

## Blog

v3.9: a site may have a blog. The posts live in `blog` in site.json, outside `pages` (no page limit,
each post has its own date, cover, category and tags); every post gets its own page at
`<blog.path>/<slug>`.

```jsonc
"blog": {
  "path": "/blog",                       // a page in pages[] with a "posts" section
  "author": { "name": "Anna Kowalska", "role": "instruktorka", "bio": "…", "photo": "asset:anna", "profile": "https://www.instagram.com/anna" },
  "categories": [{ "id": "porady", "name": "Porady" }],
  "posts": [{
    "id": "pierwsza-lekcja", "slug": "jak-przygotowac-sie-do-pierwszej-lekcji",
    "title": "…", "excerpt": "…", "date": "2026-11-15", "updated": "2026-11-18",
    "format": "article",                 // or "short": a photo post (photos and a few sentences)
    "cover": "asset:hero", "category": "porady", "tags": ["początkujący"],
    "body": [
      { "type": "paragraph", "text": "**bold**, *italic*, [link](/cennik)" },
      { "type": "heading", "level": 2, "text": "Co założyć" },
      { "type": "list", "ordered": true, "items": ["…"] },
      { "type": "quote", "text": "…", "cite": "Anna" },
      { "type": "image", "image": "asset:sala", "caption": "…", "wide": true },
      { "type": "gallery", "images": ["asset:g-1", "asset:g-2"] },
      { "type": "video", "url": "https://www.youtube.com/embed/…", "title": "…" },
      { "type": "callout", "title": "Wskazówka", "text": "…" },
      { "type": "cta", "title": "…", "action": { "label": "Zapisz się", "href": "/kontakt" } }
    ]
  }]
}
```

- **Read also** (v3.28.3, `post.related`): up to 3 ids of other posts, shown under the post in that order (an unknown id
  and the post itself are left out); without it the blog picks three, the same category first.
- **The author's profile** (v3.28.3, `author.profile`, https): the byline's name links to it (`rel="me"`), the author card
  shows it named by its network ("Instagram", "LinkedIn") or its host, and the post's `BlogPosting` author gets `sameAs`.
- **A gone post** (v3.28.3): the 404 page, asked for under the blog's address, also shows three posts ("read also") and
  "all posts", so an old link still finds the blog (a redirect to the list would count as a soft 404).
- **The order** (v3.28.2, `blog.order`): `"date"` (default) newest first, the same day the later in `posts` first;
  `"manual"`: the lists show the posts as `posts` has them (the first one first), "read also" too. The timeline
  layout, a post's "older" and "newer" links and the RSS feed stay by date.
- **The list** is the `posts` section (8 layouts, see the section table). On the blog page it shows
  every post with category buttons and "show more" (`perPage`, default 9); anywhere else
  `limit` gives "latest posts" (e.g. 3 on the home page) and `link` points to the blog. A blog
  without posts shows "coming soon". Without JavaScript every post is shown.
- **The post page** uses the site's article layout, `layout.article` (default `classic`; one per
  site, only sites with a blog load it):

| Layout | Look |
|---|---|
| `toc` | the text left, a sticky table of contents right that marks the chapter being read (phones: a folded list above the text); posts with fewer than two chapters get one column |
| `classic` | one narrow column: meta, title, lead, the cover, the text |
| `cover` | the cover across the first screen with the title on it, the text below |
| `split` | desktops: the cover sticky in the left half, the text scrolling on the right |
| `editorial` | a very large centered title, a wide cover, a drop cap, large pull quotes, wide photos |
| `author` | the text with a sticky card: the author and the call to action button |
| `photo` | photo posts like on Instagram: the photos (a slider) left, the short text right |

  Every layout has the trail Home › Blog › post, category, date and reading time, the byline, tags,
  share links (Facebook, LinkedIn, WhatsApp, e-mail, copy link: plain links, no third-party
  scripts), a call to action box (`layout.article.content.ctaTitle` / `ctaText` / `ctaAction`,
  default: the contact section), older/newer post and "read also" (the same category first).
  Props `progress` (reading bar), `share` and `related` turn those off.
- **Rules:** at most 60 posts; slugs unique and free (not a page, not an engine path); categories
  must exist; `updated` not before `date`; text is richtext-lite (no HTML); videos only from the
  allowed players (they load on click and join the CSP's `frame-src`); covers at least 800 px wide
  (3:2), photos in the text 640 px, gallery tiles 400 px (checked like section images). Post dates
  are shown in the site's language (`src/site/dates.ts`).
- **Pure helpers** (`src/site/blog.ts`, tested): order, chapters and their ids, reading time,
  related and adjacent posts, months, the post's photos, its meta description.
- **Tooling:** `scripts/site/lib.ts` lists posts as pages (report, screenshots), the site e2e test
  checks every post page (one h1, JSON-LD, nothing sticking out at 320/768/1440 px, axe), and the
  generated catalog has a blog at its limits shown in a different article layout per archetype.

---

## Factory Signature

v3.7: every site carries a few quiet easter eggs that lead to one another (`src/site/signature.ts`).
Their texts are in the site's language (`signature` in every dictionary); the "Mytko Factory"
lockup is a brand name and stays the same everywhere. v3.12: no engine version anywhere on a site.

| Where | What |
|---|---|
| page source | a comment under the viewport meta: "mytko factory" in box-drawing letters, who built the site, a hint to open the console (no `--` inside, whatever the site name); v3.28.4: the only comment a site ships |
| browser console | v3.14.2: two small badges on one line, "Mytko Factory" and "❤️ with love" (`consoleSignature`), then who built the site with a link to factory.mytko.dev and the way to `/humans.txt` |
| `/humans.txt` | the site owner, Mytko Website Factory and the studio, language, last build date, technology (`<link rel="author">` points to it); v3.34: no hint to a footer mark any more |
| `<meta name="generator">` | `Mytko Website Factory`, the only generator tag (v3.12: no versions, no Astro tag) |
| footer, v3.18 | "Report content" (`signature.report`: "Zgłoś treść", "Inhalt melden", "Повідомити про вміст"…) at the end of the bottom row: a link to the Factory's form for reporting illegal content on the site (EU Digital Services Act, notice and action), `https://factory.mytko.dev/zglos-tresc?site=<host>`. In a new tab, `rel="nofollow noopener"`, quiet and underlined like the footer's other small links, the engine's focus ring (`ReportContent.astro`). |

The report link has no switch: the footer draws it on every page of every site the engine builds, also in a preview
build for the editor, where a click on it does nothing, like on every footer link
([Editor Preview Bridge](#editor-preview-bridge)). v3.18: `<host>` is the host of the URL the build is given, the one
of the canonical links: `SITE_URL`, else `meta.url` (`?site=kowalski.pl`, a preview host for a preview build). A build
with neither (its canonical links fall back to `http://localhost:4321`) links to the form without the query
(`reportUrl` in `src/site/signature.ts`; the URL reaches the components as `siteUrl` of `virtual:site`).

### The Factory's marks (v3.34)

In place of the footer's "Powered by [mark] Mytko Factory" and its popover (v3.7-v3.33), three marks in the Factory's
own colors (lime #baf82d, black #0a0a0a, white), each in a dark and a light version (`src/site/branding.ts`,
`src/components/factory/`, `src/styles/components/_factory-badges.scss`):

| Mark | What |
|---|---|
| strip under the footer | a thin band with one line of words and the mark, no frame: "Made with ♥ \| (mark) Mytko Factory" (`signature.made`), linking to factory.mytko.dev with `utm_source=<host>&utm_medium=strip&utm_campaign=made-with`, `rel="noopener nofollow"`, new tab. The band takes the footer's tone: black under a dark footer, white under a light one (a guess from the theme in the HTML, then the footer's real background in the browser, also when an "auto" site's scheme changes). A screen reader hears `signature.sentence` ("Made with love by Mytko Factory."). |
| tab at the right edge | fixed at the bottom right, flat side on the edge: the Mytko mark (`FactoryLogo.astro`, the window with its three dots and the m, as the Factory's favicon) on a lime disc, turned by 90 degrees (its foot on the edge), in a lime ring. The mouse, the keyboard's focus or a first touch turns the mark upright and opens the tab to the left with one line, `signature.cta` ("Want a website like this?"), and an arrow; a second touch follows the link (`utm_medium=tab`). The screen reader name is the call and `signature.sentence`. On the first page of a visit it opens once by itself for 4 s (never with less motion or for automated browsers). Dark or light from what is behind it (the first opaque background under it, or over a photo the text color there), checked as the page scrolls. It rises over the consent banner while that reaches the right edge, sits under the header's layer (the phone menu covers it), hides behind the welcome screen, in the editor (`html[data-editor]`) and in print. |
| welcome screen | `site.preloader.mode`: `factory` (default) the Mytko mark built from its three dots (the Factory's own welcome screen, quicker), "Mytko Factory" and `signature.loading` ("We build websites with ♥"), 2.3 s; `own` (a paid option) the site's logo (or name), `preloader.text` and three dots in the site's accent, 1.5 s (v3.36: `preloader.figure` puts the name as text or an icon of the set, `preloader.icon`, in the accent in place of the logo; the icon goes into the site's sprite like any `icon` of site.json); `none`. In the page's own background and text colors. v3.36: 0.8 s and already built for a visitor from a search engine (`factory-preloader-quick`). Once a visit (sessionStorage `mytko-factory:preloader`), never in a frame, for automated browsers (unless the address has `?preloader`), with less motion or without storage; a click, a key, the wheel or a touch skips it. A one-line inline script in the `<head>` puts `factory-preloading` on `<html>` before the first paint (its hash is in the CSP's script-src, `cspForSite().scriptHashes`); without JavaScript there is no welcome screen. |

`site.factoryCredit: false` (a paid option of the Factory's plans) takes the strip, the tab and the Factory's welcome
screen away; a site's `own` welcome screen stays. The page source comment, the console note, `/humans.txt`, the
generator tag and the report link stay whatever is chosen. One fixture (`cafe-premium-dark`) has no marks, so the site
smoke test checks both kinds.

---

## Version

Current version: **v3.37** (`3.37.0`), `schemaVersion` 1 (v3.0 sites work unchanged). The v2
starter is kept on the `v2` branch / tag `v2.0.0`.

v3.37.0: the Content Security Policy as a header, and `security.txt` ([Security](#security)). `server.mjs` sends each
page's policy, until now only in its `<meta>`, as a header too, with `frame-ancestors 'none'`: in force from the first
byte and seen by scanners. A preview build for the editor keeps its own `frame-ancestors` as before. A site that runs
`server.mjs` needs the new file; a site served as files adds the one line of `deploy/Caddyfile.example` (whose 404 page
had none of the security headers and gets them now). The build writes `/.well-known/security.txt` with
`meta.securityContact` (new, optional), else `business.email`. Whoever builds sites for others sets
`meta.securityContact` to their own address: without it the reports go to the site's owner.

v3.36.3: an address of a file that does not exist (`/nope.txt`, `/security.txt`, `/nope.xml`) is a 404 on a site that
runs `server.mjs`; it was a 500. `rss.xml` and the IndexNow key were routes for any `.txt` or `.xml` name, and Astro's
server took every such address for one of them. They are routes of their own address now, on the sites that have them
(`astro.config.mjs`). The built files are the same; sites served as files (Caddy) were never affected.

v3.36.2: a broken address no longer stops the server. `GET //` is not a URL, and `server.mjs` let the exception end the
whole Node process: every site it serves went down until a restart. It answers 400 now, and a request body over 64 KB
(or without a length) gets a 413, both with the security headers: the only body is the contact form, and the Astro
adapter alone takes 1 GB. Sites served as files (Caddy) were never affected; a site that runs `server.mjs` needs the
new file.

v3.36.1: a short contact detail never breaks mid-word. The address of a site that has only a city ("Wrocław")
broke into "Wrocła" and "w" in the contact layouts with icon rows (`form-split`, `form-centered`, `big-card`,
`map`): the text column was exactly as wide as the value, the new-tab note of the address link took a pixel off
that, and `overflow-wrap: anywhere` broke the last letter. The text now takes the rest of the row, the note stays
out of the line and only a word that cannot fit a line breaks (`overflow-wrap: break-word`, a long e-mail or
address on a phone); nothing else changes.

v3.36.0: the site's own welcome screen gets its figure and an editor preview. `site.preloader.figure` (`logo`, the
default, `name` or `icon`) and `site.preloader.icon` (an icon of the set, in the site's accent) choose what stands
above the line of the `own` screen. In a preview build for the Factory's editor both screens are in the page, and
the bridge shows the one the panel asks for with its settings before they are saved, held on screen
(`factory:preloader`, feature `preloader`). A visitor from a search engine (Google, Bing, DuckDuckGo and the like, by the
referrer; `SEARCH_HOST`) gets the quick welcome screen: the screen as it ends, without building itself, gone after
0.8 s instead of 2.3 s (the Factory's) or 1.5 s (the site's own). Existing sites build unchanged.

v3.35.1: the generated brand files draw every letter of the 12 languages. The monogram (favicon and app icons of a
site without `meta.icon`) and the Open Graph text card (a home page without a hero photo) were drawn with Inter's
latin subset only, so Polish, Czech and Turkish letters (Ł, Ś, Ż, ą, ę, Ş) and all Cyrillic came out as empty
boxes. Each character now comes from the first Inter subset that has it (`scripts/text-paths.js`; only the subsets
the texts need are loaded); a character none of them has (an emoji) is left out. The monogram takes the name's
first letter or digit ("„Pod Lipą”" gives P), as a capital of the site's language ("izmir" gives İ in Turkish),
and is the accent square alone when there is none. Latin names and texts are drawn exactly as before.

v3.35.0: the site owner's own analytics or marketing tools (`analytics.own`, [Cookies and
Analytics](#cookies-and-analytics)): their scripts wait in the page until the visitor allows the tool's category, the
banner and the privacy page name each tool in all 12 languages, a withdrawal reloads the page, and the CSP lets exactly
their code and https hosts run on such a site only. Existing sites build unchanged.

v3.34.0: the Factory's three marks instead of the footer's "Powered by Mytko Factory": the strip under the footer
("Made with ♥ | Mytko Factory"), the tab at the right edge that opens to "Want a website like this?" and the welcome
screen of a visit's first page, each dark or light to fit the site ([The Factory's marks](#the-factorys-marks-v334)). The privacy page says what the welcome screen and the tab remember in the browser (`pages.privacy.preloaderStorageText`, `tabStorageText`: sessionStorage until the tab is closed).
New optional `site.preloader` (`factory`, `own` with the site's logo and line, or `none`). `site.factoryCredit: false`
now leaves all three out. The footer mark's popover is gone, and with it the hint in /humans.txt. Existing sites build
unchanged in their content; they get the marks on their next build.

v3.33.0: the site's map. `business.mapEmbed` (an OpenStreetMap or Google Maps embed link, set by the Factory from the
address or the client's own map, never by the AI) is shown by the location sections after a click: under the "card",
"today" and "week-strip" variants of hours-location (`SiteMap.astro`: the drawn map with the street at the pin, then
the provider's frame), and by the "map" variants of hours-location and contact when they have no map of their own. The
CSP's frame-src and the privacy page list its provider only where it is shown (`siteEmbedUrls`). In an editor preview a
click on such a map posts `factory:map` (feature `map`) instead of loading it.
The privacy page says such content (maps, booking, video) loads after a click or once the visitor allows external
content, in all 12 languages.

v3.32.0: the footer's "Powered by Mytko Factory" can be left out: `site.factoryCredit: false` (a paid option of the
Factory's plans) draws no "Powered by", no mark and no popover, and /humans.txt no longer points to the mark. The
"Report content" link (EU DSA notice and action) stays where it was, and so do the signature comment in the page
source and the console note. Existing sites build unchanged. One fixture (`cafe-premium-dark`) has no credit, so the
site smoke test checks both kinds.

v3.30.0: the privacy page of a site whose host counts page views on the server (the Mytko Factory basic statistics:
daily totals, no cookies, no IP address, no script in the page) says so in all 12 languages, with the new optional
`site.privacy.basicStats` ([Privacy page and AI marking](#privacy-page-and-ai-marking), `pages.privacy.basicStatsText`).
Existing sites build unchanged unless they set it.

v3.29.0: the client's icons in the editor. A preview built for the editor marks every icon drawn from the content (a
service's, a feature's in all seven variants, a process step's, a team member's and the footer's profile links) with
where the content holds it. A button that shows an icon (the call to action's knob in "rings", the "bold-type"
headline's pill, the blog section's "all posts") takes the client's own (`IconAction`'s optional `icon`; without one
the engine picks it as before); a click reports it (`factory:icon`) and the editor's pick shows at once (`factory:icon-set`),
saved like a text. Feature `icons`. Sites build unchanged.

v3.28.5: the editor's own parts in a preview (the button and the panel of the preview in its own tab, the text popup,
the place card, the outlines) in the Mytko look: Factory Lime #baf82d with Factory Black #0a0a0a and neutral greys
instead of the earlier greens, pill buttons in the popup. Only previews built for the editor carry them; sites build
unchanged.

v3.28.4: no tells of a generated site. The footer's copyright year renews itself: the HTML keeps the build's year
in `<span data-year>` (pages without JavaScript, crawlers) and a small script of the footer puts the visitor's year
into every `[data-year]`, in every language and footer layout, also in a static (remote) build. No comment ships but
the [Factory signature](#factory-signature): the templates' HTML comments are template comments now, and a check of
the production build (`tests/e2e/shipped.ts`: the pages, the scripts and styles in them, every script with its
imports and every stylesheet) finds none in the HTML, CSS or JS. The consent script carries no developer text: the
GA4 ID is checked at build time (`src/site/ga-id.ts`, the placeholder `G-XXXXXXXXXX` stays out of the browser), and
Google Analytics stays off unless a real ID is configured. `sparkles`, the universal symbol of AI, is no longer
offered to the AI that writes sites ([Icons](#icons)); a site that has it builds unchanged. A pricing plan's
`highlighted` is described for the model as set only when the client said which plan most customers choose. Existing
sites build unchanged.

v3.28.3: a post names the posts shown under it (`post.related`, up to 3 ids, in that order; [Blog](#blog)); without it
the blog picks them as before (the same category first). The author's profile (`blog.author.profile`: a link on the
byline's name, `sameAs`), and a 404 under the blog's address shows three posts and "all posts". Existing sites build
unchanged.

v3.28.2: the blog's own order (`blog.order: "manual"`, [Blog](#blog)): the lists (the blog page, the latest posts,
"read also") show the posts in the order of `blog.posts`; the timeline, a post's older and newer neighbours and the
RSS feed stay by date; the default `"date"` changes nothing. In the editor's frame a link to another page of the site
(the menu's, the footer's, a post's card) opens it ([Editor Preview Bridge](#editor-preview-bridge)): one click goes
there a moment later, a double click changes the link's words instead; other links stay closed, and a preview in its
own tab (the panel in it) keeps its page. Existing sites build unchanged.

v3.28.1: the texts of Mytko Factory Analytics after its privacy review, in all 12 languages ([Cookies and
Analytics](#cookies-and-analytics)): a new privacy page paragraph and the banner's own text for a site that asks only
about Mytko Factory (`cookies.descriptionFactory`). New optional `site.privacy.ipOnTheFly`: the privacy page says the host uses visitors' IP addresses only on the fly
(`pages.privacy.ipText`). Existing sites build unchanged unless they set it; only sites with Mytko Factory Analytics
get the new texts.

v3.27.3: the editor places a new section on the page (`factory:place`, answered by `factory:place-at` or
`factory:place-cancel`, feature `section-place`; [Placing a new section](#placing-a-new-section-v3273)): every
visible section outlined and a slot after each one in a layer over the page, a card dragged onto a slot (mouse, touch,
pen) or a slot clicked or pressed; nothing goes into the page. A new dictionary text, `editorPanel.placeAfter`, names
the slots. Preview builds only: production builds and existing sites build unchanged.

v3.27.2: the contact form in the editor's "Formularz" tab shows live (`factory:contact-form`: the fields rebuilt from a
preview build's templates, the button, the text once sent, off and on; `factory:focus-form`; [Contact form
live](#contact-form-live-v3272)). The site's own text once the message is sent (`contact.form.successMessage`, at most
200 characters, also on `/contact/sent`) wins over the server's. The honeypot is `contact_hp` with a label that says to
leave it empty (autofill filled `website` in; a filled `website` still counts). A remote form whose site sets
`contact.challenge: true` solves the form service's challenge and sends `challenge` and `nonce` ([the
challenge](#contact-api-contract-for-the-shared-form-service)); without it the form asks nothing.
`contact_hp`, `challenge` and `nonce` are reserved field ids, and no field may be `hp` (its DOM id would be the
honeypot's). Existing sites build unchanged; sites that set `successMessage` should ask for `"engine": "^3.27.2"`.

v3.27.1: the site's own CSS for its buttons (`theme.customCss.buttons`, the Factory's "Zaawansowane" field; [Own button
CSS](#own-button-css-themecustomcss-since-3271)): one check (`checkButtonsCss`, also in the catalog's `button-styles.mjs`),
in the built style sheet after the engine's button styles (the cascade layer `custom`, the last one), never on the
header's buttons, refused CSS left out with a warning, consent controls kept over it, shown live in the editor (`factory:custom-css`). The editor scrolls the preview to a kind's first button
(`factory:focus-buttons` with `scroll: true`), and every scroll of the preview stays in its frame (`factory:focus` used
`scrollIntoView`, which moved the editor's page by about 200 px). Existing sites build unchanged; sites that set
`theme.customCss` should ask for `"engine": "^3.27.1"`.

v3.27.0: the publisher's SEO controls (whole-site noindex, sitemap off, own robots.txt, per-page description,
canonical, robots directives, sitemap entry, sharing texts, own JSON-LD; [SEO and Indexing](#seo-and-indexing)) and
Factory Consent (categories, embeds after functional consent, the banner's place, tone and texts, a choice API;
[Cookies and Analytics](#cookies-and-analytics)). Existing sites build unchanged.

v3.26.0: every word text takes bold and italic (headings, eyebrows, buttons' words...; data fields stay plain), the text
popup shows the text's own look and every change on the page at once, "Gotowe" instead of "Zapisz", the editor panel's
width changes by its side edges ([Editor Preview Bridge](#editor-preview-bridge), "Every text with marks").

v3.25.0: the editor panel on the preview tab moves anywhere across the window (dragged or with the keys, docked
at an edge or the middle, its place kept; [Editor Preview Bridge](#editor-preview-bridge), "Moving the panel");
production builds are unchanged.

v3.24.0: the text popup's toolbar (bold, italic, clear formatting, undo, redo), descriptions shown with bold and
italic (`renderMarks`), the footer's texts and buttons' words in the popup ([Editor Preview
Bridge](#editor-preview-bridge), "Descriptions with marks, a fuller toolbar"); production builds show descriptions
with their marks.

v3.23.0: the editor preview edits a text in a popup next to it, not in the page itself ([Editor Preview
Bridge](#editor-preview-bridge), "Texts in a popup"); production builds are unchanged.

v3.18.0: a "Report content" link next to the footer signature, in the site's language ("Zgłoś treść" on a Polish
site), to the Factory's form for reporting illegal content (EU Digital Services Act, notice and action):
`https://factory.mytko.dev/zglos-tresc?site=<host>`, with the host of the URL the build is given (`SITE_URL`, else
`meta.url`), without the query when there is none ([Factory Signature](#factory-signature)). Every site gets it on
its next build; site.json does not change.

v3.17.0: the editor bridge reports photos and texts. In a preview build for the factory editor
(`PREVIEW_EDITOR_ORIGIN`) a click on a photo of a section posts `factory:image` with the photo's asset id
(the photos carry `data-asset` in these builds only), its file's path and alt text, and outlines the photo on
hover; a double click on a section's text posts `factory:text` with the section's id; `factory:ready` lists
the features `images` and `text` ([Editor Preview Bridge](#editor-preview-bridge)). Production builds are
unchanged. No site.json change.

v3.16.0: the privacy page follows the site: the data its own form asks for (or that it has no form), messages
kept in the site owner's mailbox, and the optional `privacy` block: its processors, server logs only when the
hosting keeps them (`serverLogDays`; the fixed 30-day sentence is gone) and, with `aiAssisted`, a note that the
site was made with AI plus its machine-readable marking (`<meta name="ai-generated">`, `digitalSourceType` on the
`WebSite` node; [Privacy page and AI marking](#privacy-page-and-ai-marking)). Sites without the block keep
working; they lose the server log sentences. Sites that set it should ask for `"engine": "^3.16.0"`.

v3.15.0: the business's registration data (`business.legal`: legal name, representative, NIP or VAT ID,
REGON, KRS, register, capital) under the footer's copyright, in the privacy page and in the structured data;
a German site with them gets an Impressum page (`/impressum`, § 5 DDG). Sites without them are unchanged.

v3.14.2: the console note is two small badges on one line ("Mytko Factory", "❤️ with love") over the text
and the hint; the box-drawing wordmark stays only in the page source comment (in the console Chrome split it into
three big cards, the letters apart), and the hidden `data-signature` element has no `data-art` any more.

v3.14: entrance animations (`theme.motion`: `subtle` by default, `lively` or `none`;
[Entrance animations](#entrance-animations-thememotion-since-314)). The CSS minifier gets its
browsers written out (`src/site/css-target.ts`, `vite.build.cssTarget`): without them Lightning CSS
folded `animation-timeline` into the `animation` shorthand, browsers dropped the whole declaration and
the scroll-driven animations of custom sections never ran. Sites that set `theme.motion` should ask
for `"engine": "^3.14.0"`; sites without it get `subtle`. 3.14.1: the site report's axe and Lighthouse
and `site:check-section`'s axe run with reduced motion, so they check every block, not only the first
screen.

v3.13: custom sections, layouts of the site's own (`customLayouts`: fields, template, CSS), checked
by the engine and drawn like its variants ([Custom sections](#custom-sections-customlayouts-since-313));
the before/after compare widget; `catalog.json` `custom`; `npm run site:check-section`. Sites with
custom sections should ask for `"engine": "^3.13.0"`.

v3.12: SEO and accessibility review (the v3.12 notes in the sections above).

v3.11: the site's own button styles (`theme.buttons`: colors with hover, padding, border, radius,
weight, uppercase and letter spacing, shadow, hover effect, per kind of button), contrast as
warnings, the theme's buttons kept where the site's would vanish ([Button styles](#button-styles-themebuttons-since-311));
the editor bridge reports clicks on buttons and shows a button style live; the catalog's
`button-styles.mjs`. Sites with button styles should ask for `"engine": "^3.11.0"`.

v3.10: a one-page site's menu lists its sections as anchors (it showed only the home page), with a
section-level `nav` (`show`, `label`) and the section words in all 12 languages; anchor targets clear
the real height of the sticky header; "Powered by Mytko Factory" with a capital M.

v3.9: blog. Posts in `blog` (own pages at `<blog.path>/<slug>`, blocks: paragraph, heading, list,
quote, image, gallery, video, callout, cta), the `posts` section in 8 layouts, 7 article layouts
(`layout.article`), RSS, BlogPosting JSON-LD and article meta, the blog's menu link marked on its
posts ([Blog](#blog)). Sites with a blog should ask for `"engine": "^3.9.0"`.

v3.8: the contact form's own fields (`contact.form`: on/off, up to 12 fields of 8 types, the button
text), validated the same way by the engine and the form service.

v3.7: Factory signature — "Powered by Mytko Factory" with a secret mark in the footer (replaces
"Website by Mytko.dev"), a source comment, a console note, `/humans.txt` and the Factory's generator
meta tag, all in the site's language ([Factory Signature](#factory-signature)).

v3.6: editor preview bridge — a build with `PREVIEW_EDITOR_ORIGIN` lists its sections to the factory
editor and follows its panel (order, hidden sections, focus, selection) over `postMessage`;
production builds contain none of it ([Editor Preview Bridge](#editor-preview-bridge)).

v3.5: eight navbars (new `brand-bar`, `dark-bar`, `split`, `floating`, `minimal`) and eight footers
(new `cta-band`, `cards`, `contact-first`, `big-name`, `rounded-card`; prop `tone` auto | light |
dark | brand; optional `ctaTitle`, `ctaText`, `ctaAction`, `ctaImage`, `wordmark`). A site ships only
its own navbar and footer variant CSS (`virtual:navbar-style`, `virtual:layout-components`).

v3.4: 104 variants — six new hero layouts (`title-below`, `band`, `offset-card`, `rounded-card`,
`bold-type`, `giant-word`; new optional `word`) and five new about layouts (`textured`,
`experience`, `editorial`, `bio`, `milestones`; new optional `titleHighlight`, `secondImage`,
`points`, `quote`/`quoteAuthor`, `milestones`). Hero and about styles load per variant too.

v3.3 (layout review of the first generated sites):

- 18 section types, 93 variants (was 37): at least six clearly different layouts for features,
  stats, process, pricing, team, schedule, testimonials, gallery, logo cloud, FAQ, CTA, contact and
  hours & location; new optional content fields only (switching variants never loses content)
- new widgets: `Progress` (ring, bar), `Lightbox` (photo viewer on a native dialog), Slider with
  one-per-view and dots, live "open now" status in the business time zone, click-to-load maps in
  the contact and hours-location map variants
- phones: the hero shows the headline, text, then the photo, then the buttons; the menu is centered;
  navbar props `menuButton` (`label` | `icon`) and `hideOnScroll`; the columns footer has four
  columns with the contact details last; calmer counters
- lighter pages: a site ships only the CSS of the variants it uses (`virtual:section-components`,
  style files per variant, ~15 KB gzip instead of 41), `server.mjs` gzips in Astro server mode too
- colors mix in OKLab (accent tints keep their hue), card borders follow inverse/accent palettes
- every new interface text in all 12 languages

v3.2.1: lighter pages — photos encode at quality 72 (the cover hero at 55, under its overlay,
widths up to 1600), and `server.mjs` sends text files gzip-compressed in static mode, like the
Caddy sites, so the Lighthouse gate measures what visitors get.

v3.2 (design review of the first generated sites):

- wide content aims at 1224px (`container--lg`/`--xl` = 76.5rem, fluid `min()`), lower section
  rhythm (80/96px) so a section usually fits one screen
- the hero fills the first screen (`100svh` minus the sticky header, measured at runtime);
  pictures next to text take the text block's height (hero split, about)
- calmer motion (240/320/480ms), wider button paddings, secondary actions are ghost buttons,
  actions stack at full width on phones
- reusable widgets: `Counters` (count-up for `[data-counter]`: stats and highlights) and
  `Slider` (testimonials with more than 3 items)
- phone menu: full screen under the header, smooth open/close, staggered links, no page scroll
- wider contact form, smaller footer bottom padding, "Strona wykonana przez Mytko.dev" in the
  footer and a short signature in the browser console (pl/uk/en)

v3.1 adds:

- 6 section types — `schedule`, `team`, `stats`, `process`, `logo-cloud`, `embed` — and the
  hero variants `panel` and `minimal` (17 types, 37 variants)
- 149 Lucide icons in 12 business categories with keywords, per-site sprite
- distinct designs: accent families, recommended accents per archetype, `site:compare`
- `--out` outside the project (orchestrator workspace) for build, screenshot and report
- all sections render through `SectionShell` (the v2 widgets layer is gone)

v3.0 added to v2:

- the site engine: everything from `site.json`, Zod schemas, readable errors, untrusted input
- section catalog with navbar and footer variants and min/max boundary tests
- themes: 8 archetypes, generated OKLCH palettes with WCAG AA correction, shape tokens,
  12 font pairs with per-language subsets
- images: slots with proportions and minimum sizes, focal-point crops, generated app icons
  and Open Graph image
- business data → hours table, address, JSON-LD (openingHoursSpecification, FAQPage)
- contact modes: local Node API or remote form service (static site), CSP built per site
- orchestrator CLI: validate / build / preview / screenshot / report.json, AI catalog and
  JSON Schema, visual gallery, schema migrations
- six fixture sites and CI jobs for the catalog and fixtures
