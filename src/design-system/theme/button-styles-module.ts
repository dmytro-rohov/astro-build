/**
 * v3.11: the entry of the catalog's button-styles.mjs (scripts/site/catalog.ts bundles it into one
 * plain ES module): what an editor of theme.buttons needs, the same code the engine builds with.
 * v3.27.1: also the check of a developer's own button CSS (theme.customCss.buttons): checkButtonsCss, BUTTONS_CSS_MAX.
 */
export * from "./buttons";
export * from "./buttons-css";
export { buttonDefaults, type ButtonDefaults } from "./button-defaults";
export { contrast } from "./color";
