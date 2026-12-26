# Astro Starter: instructions for coding sessions

[README.md](README.md) is the manual: read the parts you need before you write code.

## Reuse first

Work in this order and stop at the first step that gives the result:

1. **Use what exists.** Content, pages, theme and layout come from `site.json`: archetype, accent, font pair, section
   types and variants, navbar and footer variants, button styles. Look through "Section catalog" and "Theme" in the
   README, or run `npm run catalog`.
2. **Modify what exists.** Extend the closest variant, component or stylesheet: a new option with a default that keeps
   the current look, an extra modifier class, another token.
3. **Add something new** only when steps 1 and 2 cannot do it, and say why. Build it from the existing parts:
   - a section layout: a new variant of an existing type ("Adding a variant" in the README), or `customLayouts` in
     `site.json` when only one site needs it;
   - inside it: `SectionShell`, `SectionHeader`, the layout primitives (`Container`, `Section`, `Stack`, `Cluster`,
     `Grid`, `Split`, `Sidebar`), and `src/components/` (`ui`, `form`, `media`, `widgets`).

Before a bigger change, list what is reused, what is modified and what is new.

## Styles

- Colors, spacing, typography, radii, shadows, motion and z-index come from the design tokens
  (`src/design-system/`); components use the semantic color tokens, so light and dark both work.
- No hard-coded values where a token exists, no inline `style` (the CSP forbids it).
- Breakpoints only through `@include mq(...)` (mobile first) and `mq-down(...)`.
- A variant's styles go to `src/styles/sections/<type>/_<variant>.scss`, imported by its component and kept in the
  cascade layers of `src/styles/abstracts/_layers.scss`.

## Rules of the engine

- Pages are never written as `.astro` files: add them to `pages[]` in `site.json`.
- Client content never goes into components. Content belongs to the section type, a variant adds only props.
- Generated files are not edited by hand (`npm run build:system` writes them).
- Shared engine changes must not change existing sites: the Website Factory builds client sites with this engine.
  A change of the `site.json` schema needs a default or a migration.
- Accessibility (WCAG AA), no overflow from 320 px, and reduced motion apply to every new or changed piece.

## A new site

Start from the newest release tag, copy the closest fixture from `sites/_fixtures/` and edit its `site.json` and
`assets/`. A project that needs its own code (a database, custom pages) keeps this structure and the same reuse order.

## Checks

- A site: `npm run site:validate -- --site <dir>`, then `npm run site:report -- --site <dir>` before launch.
- Engine code: `npm run validate`; for a new or changed variant also `npm run test:catalog`.
