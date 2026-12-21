/**
 * v3.6: editor preview bridge — the factory editor shows a preview build of the site in an iframe
 * and drives it with window.postMessage (src/components/EditorBridge.astro, README "Editor preview
 * bridge"). It imports only pure modules: it is bundled into the bridge script.
 * v3.11: the site's button styles (theme.buttons) in the editor: a click on a button reports its
 * kind, the editor highlights a kind and shows a style live, before it is saved and built.
 * v3.17: a click on a photo of a section reports its asset id (the editor offers another photo), a
 * double click on a section's text asks the editor for that section's texts.
 * v3.19: the preview opened in its own tab: for its owner a round button slides in the editor's panel (a frame of
 * the editor's page) and the page talks to that frame the same way; the editor's page says whether the visitor may
 * edit (factory:access) and asks for the page's sections (factory:hello), to load the page again (factory:reload) or
 * to close the panel (factory:close).
 * v3.27.1: a developer's own button CSS shown live (factory:custom-css, checked like the build checks it), and the
 * preview scrolled to a kind's first button (factory:focus-buttons with scroll).
 * v3.27.2: the contact form of the editor's "Formularz" tab shown live (factory:contact-form, checked with the schema's
 * rules: parseContactForm) and the preview scrolled to it (factory:focus-form).
 * v3.27.3: a new section placed on the page (factory:place): the client chooses the slot after a section, the page
 * answers factory:place-at (or factory:place-cancel); its texts checked like the schema's one-line texts.
 * v3.29: the client's icons (a service's, a feature's, a step's, a profile's): a click on one reports where the content
 * holds it (factory:icon), the editor's pick shows at once (factory:icon-set), drawn from the whole set (the sprite has
 * only the icons the site uses).
 */
import {
  BUTTON_HOVER_EFFECTS, BUTTON_KINDS, BUTTON_RADII, BUTTON_RANGES, BUTTON_SHADOWS, BUTTON_WEIGHTS, TRANSPARENT,
  type ButtonColors, type ButtonKind, type ButtonStyle, type ButtonStyles,
} from "../design-system/theme/buttons";
import { buttonsCssSheet, checkButtonsCss, type ButtonsCssProblem } from "../design-system/theme/buttons-css";
import { ICON_NAMES } from "../design-system/icons/library";
import { AUTOCOMPLETE_TOKENS, FIELD_ID, FORM_FIELD_TYPES, MAX_FORM_FIELDS, SUCCESS_MESSAGE_MAX, TYPE_MAX, formProblems, type FormField } from "../lib/contact/fields";
import { UNSAFE_CHARACTERS } from "./schema/characters";

/** A section of the current page as the editor panel lists it. */
export type BridgeSection = { id: string; type: string; variant: string; title: string | null };

/**
 * v3.17: a photo of a section clicked: its asset id ("img-3"; null when two ids of assets.json share the
 * picture's file), the path of the file the browser shows (its currentSrc) and its alt text ("" for a
 * decorative one).
 */
export type ImageMessage = { type: "factory:image"; section: string; asset: string | null; src: string; alt: string };

/** v3.17: a section's text double-clicked: the editor opens that section's texts (v3.21: at that field, when known). */
export type TextMessage = { type: "factory:text"; section: string; field?: string };

/**
 * v3.21: a text of a section the editor lets the client change in place: its path in the section's content, its kind
 * (one line, several, or richtext-lite, which only the editor's dialog changes), its words and its limit.
 */
export type EditableText = { path: string; kind: "text" | "textarea" | "rich"; value: string; max?: number };

/** v3.21: a text changed in place: the section, the field's path and the new words. */
export type TextEditMessage = { type: "factory:text-edit"; section: string; path: string; value: string };
/**
 * v3.29: an icon of the content clicked: its part (a section's id, or "footer" / "navbar" for the layout's), where the
 * content holds it (the path the editor saves texts at: "items.2.icon", "footer.socialLinks.0.icon") and its name;
 * name null: a button without one, its "+" clicked (the editor adds one).
 */
export type IconMessage = { type: "factory:icon"; section: string; path: string; name: string | null };

/** v3.27.1: what the site's own CSS styles (theme.customCss): only its buttons. */
export const CUSTOM_CSS_SCOPES = ["buttons"] as const;
export type CustomCssScope = (typeof CUSTOM_CSS_SCOPES)[number];

/** v3.27.1: the answer to factory:custom-css: whether the CSS passed the check (then the page shows it) and its problems. */
export type CustomCssAppliedMessage = { type: "factory:custom-css-applied"; scope: CustomCssScope; ok: boolean; problems: ButtonsCssProblem[] };

/**
 * v3.27.2: the contact form as the editor's "Formularz" tab has it (contact.form), shown live: on or off, its fields
 * (none: the default form), the button's words and the text once it is sent (none: the dictionary's).
 */
export type ContactFormPreview = { enabled: boolean; fields?: FormField[]; submitLabel?: string; successMessage?: string };

/** v3.27.2: the answer to factory:contact-form: how many forms of the page show it (0: none here, it shows after a build). */
export type ContactFormAppliedMessage = { type: "factory:contact-form-applied"; forms: number };

/**
 * v3.27.3: the texts of placing a new section, in the client's language (the editor sends them): the new section's name
 * on the card, the line under it, the words of every slot and of the card's cancel button.
 */
export type PlaceTexts = { title: string; hint: string; slot: string; cancel: string };

/** v3.27.3: the longest each of those texts may be (characters, trimmed). */
export const PLACE_TEXT_MAX = { title: 80, hint: 160, slot: 40, cancel: 40 } as const;

/** v3.27.3: the place the client chose: after that section (its id) of that page (its path). */
export type PlaceAtMessage = { type: "factory:place-at"; after: string; page: string };

/** v3.27.3: the client left placing (the card's cancel button, Escape). */
export type PlaceCancelMessage = { type: "factory:place-cancel" };

/** Messages from the editor; anything else is ignored. */
export type EditorMessage =
  | { type: "factory:layout"; order: string[]; hidden: string[] }
  | { type: "factory:focus"; id: string | null }
  /** v3.11: a button style shown live (null: back to the built one). */
  | { type: "factory:button-style"; styles: ButtonStyles | null }
  /** v3.11: the buttons of a kind highlighted (null: none). v3.27.1 scroll: the preview scrolls to the kind's first button. */
  | { type: "factory:focus-buttons"; kind: ButtonKind | null; scroll?: true }
  /** v3.27.1: the site's own CSS shown live, checked first ("" removes it). */
  | { type: "factory:custom-css"; scope: CustomCssScope; css: string }
  /** v3.27.2: the contact form shown live, its fields rebuilt in the page. */
  | { type: "factory:contact-form"; form: ContactFormPreview }
  /** v3.27.2: the preview scrolled to its contact form. */
  | { type: "factory:focus-form" }
  /** v3.27.3: placing a new section: its slots and card over the page (null: placing ends, no answer). */
  | { type: "factory:place"; place: PlaceTexts | null }
  /** v3.19, the panel beside a page in its own tab: the page's factory:ready again (the panel loads after the page). */
  | { type: "factory:hello" }
  /** v3.19: the site was built again: the page loads again, the panel open. */
  | { type: "factory:reload" }
  /** v3.19: the panel's own close button. */
  | { type: "factory:close" }
  /** v3.20: the panel went to a window of its own (the frame stays as its relay): the page stays in the editor's hands. */
  | { type: "factory:detach" }
  /** v3.20: the panel is back in the page. */
  | { type: "factory:attach" }
  /** v3.21: the texts of the page's sections the client may change in place (the editor's, by section id). */
  | { type: "factory:texts"; sections: Record<string, EditableText[]> }
  /** v3.29: an icon of the page shown as the editor's pick, before it is saved and built (null: a button's taken away). */
  | { type: "factory:icon-set"; section: string; path: string; name: string | null }
  /** v3.36: the welcome screen shown with the panel's settings and held (null: taken away); replay plays it again. */
  | { type: "factory:preloader"; preloader: PreloaderPreview | null; replay?: true };

/** v3.36: the welcome screen the panel shows: the Factory's or the site's own, with its figure, icon and line. */
export type PreloaderPreview = { mode: "factory" | "own"; text: string; figure: "logo" | "name" | "icon"; icon: string | null };

/** v3.36: the panel's welcome screen as the bridge may show it (an icon of the set; "icon" only with one). */
export function parsePreloaderPreview(value: unknown): PreloaderPreview | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const input = value as Record<string, unknown>;
  if (input.mode !== "factory" && input.mode !== "own") return undefined;
  const icon = typeof input.icon === "string" && oneOf(input.icon, ICON_NAMES) ? input.icon : null;
  const figure = input.figure === "name" ? "name" : input.figure === "icon" && icon ? "icon" : "logo";
  return { mode: input.mode, text: typeof input.text === "string" ? input.text.trim().slice(0, 80) : "", figure, icon };
}

/**
 * v3.19.1: a suggestion box's link clicked in the editor ("add": its form, "dismiss": the box away), instead of the
 * button style its link wears.
 */
export type SuggestionMessage = { type: "factory:suggestion"; section: string; action: "add" | "dismiss" };

/** v3.19: the editor's answer whether this visitor may edit the preview (its owner, signed in). */
export type AccessMessage = { type: "factory:access"; edit: boolean };

/** Origin of PREVIEW_EDITOR_ORIGIN ("" when not set); throws for anything but an http(s) URL. */
export function previewEditorOrigin(value: string | undefined): string {
  if (!value) return "";

  const url = URL.canParse(value) ? new URL(value) : undefined;
  if (!url || !["http:", "https:"].includes(url.protocol)) {
    throw new Error(`PREVIEW_EDITOR_ORIGIN must be an http(s) origin, e.g. https://factory.mytko.dev (got "${value}").`);
  }

  return url.origin;
}

/**
 * Section ids in the editor's order: the listed ones first, the rest after them in their
 * current order; unknown ids are ignored. The first section stays first — it has the
 * page's only <h1>.
 */
export function sectionOrder(current: string[], order: string[]): string[] {
  const [first, ...rest] = current;
  if (first === undefined) return [];

  const listed = [...new Set(order)].filter((id) => rest.includes(id));
  return [first, ...listed, ...rest.filter((id) => !listed.includes(id))];
}

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item) => typeof item === "string") : []);

const HEX = /^#[0-9a-fA-F]{6}$/;
const isKind = (value: unknown): value is ButtonKind => BUTTON_KINDS.includes(value as ButtonKind);
/** A number within the range, on its step (the schema's rule): the preview shows only what can be saved. */
const inRange = (value: unknown, range: { min: number; max: number; step: number }) =>
  typeof value === "number" && Number.isFinite(value) && value >= range.min && value <= range.max
    ? Number((Math.round(value / range.step) * range.step).toFixed(4))
    : undefined;
const oneOf = <T>(value: unknown, options: readonly T[]) => (options.includes(value as T) ? (value as T) : undefined);
const colorOf = (value: unknown, transparent: boolean) =>
  typeof value === "string" && (HEX.test(value) || (transparent && value === TRANSPARENT)) ? value.toLowerCase() : undefined;

function colors(value: unknown): ButtonColors {
  const input = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  return { text: colorOf(input.text, false), background: colorOf(input.background, true), border: colorOf(input.border, true) };
}

const defined = <T extends object>(value: T) => Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined)) as T;

/**
 * A button style from the editor, checked value by value like theme.buttons (anything else is
 * dropped): it only ever becomes custom properties built by buttonVars, never text put into CSS.
 */
export function parseButtonStyles(value: unknown): ButtonStyles | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  const styles: ButtonStyles = {};

  for (const [kind, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!isKind(kind) || typeof raw !== "object" || raw === null) continue;
    const input = raw as Record<string, unknown>;
    const hover = defined(colors(input.hover));
    const style: ButtonStyle = defined({
      ...colors(input),
      hover: Object.keys(hover).length ? hover : undefined,
      paddingX: inRange(input.paddingX, BUTTON_RANGES.paddingX),
      paddingY: inRange(input.paddingY, BUTTON_RANGES.paddingY),
      borderWidth: inRange(input.borderWidth, BUTTON_RANGES.borderWidth),
      radius: oneOf(input.radius, BUTTON_RADII),
      weight: oneOf(input.weight, BUTTON_WEIGHTS),
      uppercase: typeof input.uppercase === "boolean" ? input.uppercase : undefined,
      letterSpacing: inRange(input.letterSpacing, BUTTON_RANGES.letterSpacing),
      shadow: oneOf(input.shadow, BUTTON_SHADOWS),
      hoverEffect: oneOf(input.hoverEffect, BUTTON_HOVER_EFFECTS),
    });
    styles[kind] = style;
  }

  return styles;
}

/**
 * v3.27.2: a value the schema leaves optional: undefined when it is left out, else checked (`check` gives undefined for
 * anything the schema refuses: then the whole form is refused, parseContactForm).
 */
function optional<T>(value: unknown, check: (value: unknown) => T | undefined): T | undefined {
  if (value === undefined) return undefined;
  const checked = check(value);
  if (checked === undefined) throw new RangeError("Refused by the schema.");
  return checked;
}

/** v3.27.2: a text as the schema's text() takes it: trimmed, 1 to `max` characters, one line, no invisible characters. */
function schemaText(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.trim();
  return text.length >= 1 && text.length <= max && !/[\r\n]/.test(text) && !UNSAFE_CHARACTERS.test(text) ? text : undefined;
}

const boolean = (value: unknown) => (typeof value === "boolean" ? value : undefined);
const length = (value: unknown) => (typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= TYPE_MAX.textarea ? value : undefined);

/** v3.27.2: one field of the editor's form, value by value as the schema (FormFieldSchema) checks it. */
function formField(value: unknown): FormField | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  const input = value as Record<string, unknown>;
  const id = typeof input.id === "string" && FIELD_ID.test(input.id) ? input.id : undefined;
  const type = oneOf(input.type, FORM_FIELD_TYPES);
  const label = schemaText(input.label, 80);
  if (!id || !type || !label) return undefined;

  return defined({
    id, type, label,
    placeholder: optional(input.placeholder, (text) => schemaText(text, 120)),
    hint: optional(input.hint, (text) => schemaText(text, 160)),
    required: optional(input.required, boolean) ?? false,
    width: optional(input.width, (width) => oneOf(width, ["full", "half"] as const)) ?? "full",
    icon: optional(input.icon, (icon) => oneOf(icon, ICON_NAMES)),
    options: optional(input.options, (options) => {
      if (!Array.isArray(options) || options.length < 2 || options.length > 20) return undefined;
      const texts = options.map((option) => schemaText(option, 80));
      return texts.every((text) => text !== undefined) ? (texts as string[]) : undefined;
    }),
    minLength: optional(input.minLength, length),
    maxLength: optional(input.maxLength, length),
    autocomplete: optional(input.autocomplete, (token) => oneOf(token, AUTOCOMPLETE_TOKENS)),
  });
}

/**
 * v3.27.2: the contact form from the editor (factory:contact-form), checked with the schema's rules (ContactFormSchema:
 * each value, then the fields together, formProblems): a form the schema would refuse is not shown at all (undefined),
 * so the preview never shows what cannot be saved. Keys the schema does not know are left out.
 */
export function parseContactForm(value: unknown): ContactFormPreview | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  const input = value as Record<string, unknown>;

  try {
    const form: ContactFormPreview = defined({
      enabled: optional(input.enabled, boolean) ?? true,
      fields: optional(input.fields, (fields) => {
        if (!Array.isArray(fields) || fields.length < 1 || fields.length > MAX_FORM_FIELDS) return undefined;
        const parsed = fields.map(formField);
        return parsed.every((field) => field !== undefined) ? (parsed as FormField[]) : undefined;
      }),
      submitLabel: optional(input.submitLabel, (text) => schemaText(text, 40)),
      successMessage: optional(input.successMessage, (text) => schemaText(text, SUCCESS_MESSAGE_MAX)),
    });
    return formProblems(form).length ? undefined : form;
  } catch {
    return undefined;
  }
}

/**
 * v3.27.3: the texts of factory:place, each as the schema's text() takes it (trimmed, one line, within its limit,
 * PLACE_TEXT_MAX, no invisible characters); undefined when any of them is not (the message is dropped).
 */
export function parsePlaceTexts(value: unknown): PlaceTexts | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  const input = value as Record<string, unknown>;
  const texts = {
    title: schemaText(input.title, PLACE_TEXT_MAX.title),
    hint: schemaText(input.hint, PLACE_TEXT_MAX.hint),
    slot: schemaText(input.slot, PLACE_TEXT_MAX.slot),
    cancel: schemaText(input.cancel, PLACE_TEXT_MAX.cancel),
  };
  return Object.values(texts).every((text) => text !== undefined) ? (texts as PlaceTexts) : undefined;
}

/** v3.27.3: a visible section's box, relative to the page's top left (document coordinates). */
export type PlaceBox = { id: string; top: number; bottom: number; left: number; width: number };

/** v3.27.3: an insertion slot: the section it follows, the y of its middle line, its left side and width (document coordinates). */
export type PlaceSlot = { after: string; y: number; left: number; width: number };

/**
 * v3.27.3: the insertion slots of the visible sections, in the page's order: one after every section, none before the
 * first (it holds the page's h1 and stays first). Its middle line is on the boundary between the section and the next
 * one (halfway across a gap between them), after the last one `below` px under its bottom; `inset` px in from the
 * section's sides.
 */
export function placeSlots(boxes: PlaceBox[], { inset = 12, below = 24 }: { inset?: number; below?: number } = {}): PlaceSlot[] {
  return boxes.map((box, index) => {
    const next = boxes[index + 1];
    const width = Math.max(0, box.width - 2 * inset);
    return {
      after: box.id,
      y: Math.round(next ? (box.bottom + next.top) / 2 : box.bottom + below),
      left: Math.round(box.left + (box.width - width) / 2),
      width: Math.round(width),
    };
  });
}

/** v3.27.3: the index of the slot whose middle line is nearest to `y` (document coordinates), -1 without slots. */
export function nearestSlot(slots: { y: number }[], y: number): number {
  let nearest = -1;
  let distance = Infinity;
  slots.forEach((slot, index) => {
    const away = Math.abs(slot.y - y);
    if (away < distance) [nearest, distance] = [index, away];
  });
  return nearest;
}

/**
 * v3.27.3: how far the window scrolls in one frame while the card is dragged at `y` (the pointer in the window, `height`
 * tall): up within `edge` px of its top, down within `edge` px of its bottom, faster nearer the edge (at most `max` px,
 * also past it); 0 elsewhere.
 */
export function autoScrollStep(y: number, height: number, { edge = 64, max = 18 }: { edge?: number; max?: number } = {}): number {
  if (y < edge) return -Math.ceil(max * Math.min(1, (edge - y) / edge));
  if (y > height - edge) return Math.ceil(max * Math.min(1, (y - (height - edge)) / edge));
  return 0;
}

/**
 * v3.27.3: a slot's name for a screen reader: its words (the editor's `slot`) and the section it follows, by
 * `after` ("after {section}" in the site's language, editorPanel.placeAfter).
 */
export function slotLabel(slot: string, after: string, section: string): string {
  return `${slot}: ${after.replace("{section}", section)}`;
}

/** The kind of a button (its class button--<kind>), or undefined for anything that is not one a site styles. */
export function buttonKindOf(element: Element | null | undefined): ButtonKind | undefined {
  const button = element?.closest(".button");
  return BUTTON_KINDS.find((kind) => button?.classList.contains(`button--${kind}`));
}

/**
 * v3.17: the asset id each image file of the site is marked with in an editor preview (data-asset): ""
 * for a file two ids share, where the picture alone cannot tell which one was clicked.
 */
export function assetIdsByFile(assets: Record<string, { file: string }>): Map<string, string> {
  const ids = new Map<string, string>();
  for (const [id, { file }] of Object.entries(assets)) ids.set(file, ids.has(file) ? "" : id);
  return ids;
}

/** v3.17: the path of an image's URL (its currentSrc, absolute or not), "" for anything but http(s). */
export function imagePath(src: string, base: string): string {
  const url = src && URL.canParse(src, base) ? new URL(src, base) : undefined;
  return url && ["http:", "https:"].includes(url.protocol) ? url.pathname : "";
}

/** v3.17: the message for a photo clicked in a section (asset: its data-asset; "" or none is null). */
export function imageMessage(section: string, image: { asset?: string; src: string; alt: string }, base: string): ImageMessage {
  return { type: "factory:image", section, asset: image.asset || null, src: imagePath(image.src, base), alt: image.alt };
}

/** v3.29: the mark of an icon the editor may swap (Icon.astro's `field` in a preview build). */
export const ICON_FIELD = "[data-icon-field]";
// Where the content holds an icon: a list item's ("items.2.icon"), a nested one's ("members.0.socials.1.icon"), the
// layout's ("footer.socialLinks.0.icon"), a button's ("primaryAction.icon", "link.icon").
const ICON_PATH = /^(?:(?:footer|navbar)\.)?[a-zA-Z]{1,40}(?:\.\d{1,3}(?:\.[a-zA-Z]{1,40}\.\d{1,3})?)?\.icon$/;
const partId = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length <= 200;

/** v3.29: the message for an icon clicked in a part of the page (undefined for a mark it does not know). */
export function iconMessage(section: string, mark: { dataset: DOMStringMap }): IconMessage | undefined {
  const { iconField: path, icon: name } = mark.dataset;
  return partId(section) && path && ICON_PATH.test(path) && oneOf(name, ICON_NAMES) ? { type: "factory:icon", section, path, name: name as string } : undefined;
}

// Where the content holds a button's action: "primaryAction", "plans.1.action", "navbar.cta", "footer.ctaAction".
const ACTION_PATH = /^(?:(?:footer|navbar)\.)?[a-zA-Z]{1,40}(?:\.\d{1,3}\.[a-zA-Z]{1,40})?$/;

/** v3.29: a button's "+" clicked: the icon its action may get (none yet). */
export function iconAddMessage(section: string, field: string | undefined): IconMessage | undefined {
  return partId(section) && field && ACTION_PATH.test(field) ? { type: "factory:icon", section, path: `${field}.icon`, name: null } : undefined;
}

/**
 * v3.29: what a factory:button message says of the button's own action, when the content holds it: its part, the
 * action's path and its icon now (null: none), for the editor's settings of that button.
 */
export function buttonAction(section: string | undefined, button: { dataset: DOMStringMap } | null | undefined, icon: string | undefined): { part: string; path: string; icon: string | null } | Record<string, never> {
  const field = button?.dataset.actionField;
  if (!section || !partId(section) || !field || !ACTION_PATH.test(field)) return {};
  return { part: section, path: field, icon: icon && oneOf(icon, ICON_NAMES) ? icon : null };
}

/**
 * v3.29: the icon under the pointer (document.elementsFromPoint, the topmost first): also under a link laid over a
 * card (its stretched ::after); none once anything else lies over it.
 */
export function iconIn(stack: Element[]): Element | undefined {
  for (const element of stack) {
    const mark = element.closest(ICON_FIELD);
    if (mark) return mark;
    if (!element.matches("a[href]")) return undefined;
  }
  return undefined;
}

/** v3.17: the message for a section's text double-clicked. */
export function textMessage(section: string, field?: string): TextMessage {
  return field ? { type: "factory:text", section, field } : { type: "factory:text", section };
}

const TEXT_KINDS = ["text", "textarea", "rich"] as const;

/**
 * v3.21: the words a text shows on the page: richtext-lite's links and emphasis dropped (rich), white space as one
 * space, Unicode composed.
 */
export function shownText(value: string, kind?: EditableText["kind"]): string {
  // v3.24: a description (textarea) carries bold and italic too (renderMarks), links only a rich text; v3.26 every text.
  const linked = kind === "rich" ? value.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1") : value;
  const plain = linked.replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\*([^*]+)\*/g, "$1");
  return plain.normalize("NFC").replace(/\s+/g, " ").trim();
}

/** v3.21: the field of a section an element shows (its words as shown, compared with each field's), if any. */
export function textFieldOf(shown: string, fields: EditableText[]): EditableText | undefined {
  const words = shownText(shown);
  if (!words) return undefined;
  return fields.find((field) => shownText(field.value, field.kind) === words);
}

/** v3.22: what the bridge reads of the markup a text is shown in (the browser's nodes, or a test's). */
export type MarkupNode = {
  nodeType: number;
  nodeName: string;
  nodeValue: string | null;
  childNodes: ArrayLike<MarkupNode>;
  getAttribute?: (name: string) => string | null;
};

const HIDDEN_NOTE = /(?:^|\s)visually-hidden-inline(?:\s|$)/;
const BLOCKS = new Set(["P", "DIV", "LI", "UL", "OL", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE"]);
// A link's "(opens in a new tab)" note (richtext.ts): read by screen readers, never part of the words.
const hiddenNote = (node: MarkupNode) => node.nodeType === 1 && HIDDEN_NOTE.test(node.getAttribute?.("class") ?? "");

/** v3.22: the words of a text as shown (for matching it to a field): links' notes left out, a block or a <br> a line. */
export function visibleText(node: MarkupNode): string {
  if (node.nodeType === 3) return (node.nodeValue ?? "").replace(/\u00a0/g, " ");
  if (node.nodeType !== 1 || hiddenNote(node)) return "";
  if (node.nodeName === "BR") return "\n";
  const inner = Array.from(node.childNodes, visibleText).join("");
  return BLOCKS.has(node.nodeName) ? `\n${inner}\n` : inner;
}

/** The marks around the words, the spaces at their ends outside them ("** bold**" is no mark in richtext-lite). */
function wrapped(text: string, mark: string): string {
  const parts = /^(\s*)([\s\S]*?)(\s*)$/.exec(text);
  if (!parts?.[2]) return text;
  return `${parts[1]}${mark}${parts[2]}${mark}${parts[3]}`;
}

/**
 * v3.22: the richtext-lite of a text edited in place (renderRichTextLite's markup, and what the browser makes of it while
 * it is edited): <strong>/<b> **bold**, <em>/<i> *italic* (not inside bold: richtext-lite cannot nest it), links as
 * [words](their address), blocks as paragraphs, <br> as a line break; the source's white space as one space, links' notes
 * left out.
 */
export function richTextOf(root: MarkupNode, { links = true }: { links?: boolean } = {}): string {
  const inline = (node: MarkupNode, bold: boolean, italic: boolean): string => {
    if (node.nodeType === 3) return (node.nodeValue ?? "").replace(/[\s\u00a0]+/g, " ");
    if (node.nodeType !== 1 || hiddenNote(node)) return "";
    const name = node.nodeName;
    if (name === "BR") return "\n";
    const isBold = name === "STRONG" || name === "B";
    const isItalic = name === "EM" || name === "I";
    const inner = Array.from(node.childNodes, (child) => inline(child, bold || isBold, italic || isItalic)).join("");
    if (isBold && !bold) return wrapped(inner, "**");
    if (isItalic && !italic && !bold) return wrapped(inner, "*");
    if (name === "A") {
      // v3.24: a description keeps no links (renderMarks): their words only.
      if (!links) return inner;
      const href = node.getAttribute?.("href");
      return href && inner.trim() ? `[${inner.replace(/[[\]]/g, "").trim()}](${href})` : inner;
    }
    return BLOCKS.has(name) ? `\n\n${inner}\n\n` : inner;
  };
  return inline(root, false, false)
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** v3.26: a stretch of words with one look (bold or not, italic or not), as the editor's popup shows them. */
export type MarkRun = { text: string; bold: boolean; italic: boolean };

/**
 * v3.26: words by their look back to their marks (renderMarks reads them): bold words in **…**, italic ones in *…*, both
 * in ***…***; the marks hug the words (spaces outside them). `base`: the look the page gives the whole text. A text the
 * site shows bold keeps no bold marks while every word is bold; with some words un-bolded, the bold ones are marked (the
 * page shows them bold, the rest regular: .marks). A text the site shows italic keeps no italic marks. White space is one
 * space; `multiline` keeps line breaks (one blank line at most).
 */
export function runsToMarks(runs: MarkRun[], base: { bold: boolean; italic: boolean }, { multiline = false }: { multiline?: boolean } = {}): string {
  const spaced = runs.map((run) => ({ ...run, text: run.text.replace(/\u00a0/g, " ").replace(multiline ? /[^\S\n]+/g : /\s+/g, " ") }));
  const worded = spaced.filter((run) => run.text.trim());
  const markBold = !(base.bold && worded.length > 0 && worded.every((run) => run.bold));
  const merged: MarkRun[] = [];
  for (const run of spaced) {
    const bold = markBold && run.bold;
    const italic = !base.italic && run.italic;
    const last = merged.at(-1);
    if (last && (!run.text.trim() || (last.bold === bold && last.italic === italic))) last.text += run.text;
    else merged.push({ text: run.text, bold, italic });
  }
  const text = merged.map(({ text, bold, italic }) => {
    const mark = bold && italic ? "***" : bold ? "**" : italic ? "*" : "";
    const [, lead, core, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text) ?? ["", "", text, ""];
    return mark && core ? `${lead}${mark}${core}${mark}${trail}` : text;
  }).join("");
  return multiline ? text.split("\n").map((line) => line.trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim() : text.trim();
}

/** v3.24: a box on the screen (a DOMRect's sides). */
export type ScreenBox = { left: number; top: number; right: number; bottom: number };

/**
 * v3.24: where a text's popup goes: under the text (above it when there is no room under it), never over the editor's
 * panel (`avoid`: the popup keeps to the side of the window with more room next to it, narrower when it has to), always
 * inside the window. maxWidth only when the popup must be narrower than it is.
 */
export function popupPlace(text: ScreenBox, pop: { width: number; height: number }, view: { width: number; height: number }, avoid?: ScreenBox): { top: number; left: number; maxWidth?: number } {
  const gap = 10;
  const edge = 8;
  let minX = edge;
  let maxX = view.width - edge;
  // A panel over most of the window (a phone) leaves no side: the popup goes over the page as usual.
  if (avoid && avoid.right - avoid.left < view.width * 0.8) {
    const leftRoom = avoid.left - gap - minX;
    const rightRoom = maxX - (avoid.right + gap);
    if (leftRoom >= rightRoom) maxX = avoid.left - gap;
    else minX = avoid.right + gap;
  }
  const room = Math.max(0, maxX - minX);
  const width = Math.min(pop.width, room);
  const below = text.bottom + gap + pop.height <= view.height - edge || text.top - gap - pop.height < edge;
  const top = below ? Math.min(text.bottom + gap, view.height - pop.height - edge) : text.top - gap - pop.height;
  const left = Math.min(Math.max(minX, text.left), maxX - width);
  return { top: Math.round(Math.max(edge, top)), left: Math.round(Math.max(minX, left)), ...(width < pop.width ? { maxWidth: Math.floor(room) } : {}) };
}

/** v3.21: the editor's texts, checked field by field (anything else dropped). */
function editableTexts(value: unknown): Record<string, EditableText[]> | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  const sections: Record<string, EditableText[]> = {};
  for (const [id, list] of Object.entries(value as Record<string, unknown>).slice(0, 200)) {
    if (!Array.isArray(list) || !id || id.length > 200) continue;
    sections[id] = list.slice(0, 200).flatMap((entry): EditableText[] => {
      if (typeof entry !== "object" || entry === null) return [];
      const field = entry as Record<string, unknown>;
      if (typeof field.path !== "string" || !field.path || field.path.length > 200) return [];
      if (typeof field.value !== "string" || field.value.length > 5000) return [];
      if (!TEXT_KINDS.includes(field.kind as EditableText["kind"])) return [];
      const max = typeof field.max === "number" && Number.isInteger(field.max) && field.max > 0 ? field.max : undefined;
      return [{ path: field.path, kind: field.kind as EditableText["kind"], value: field.value, ...(max ? { max } : {}) }];
    });
  }
  return sections;
}

// v3.17: what may lie over a photo and keeps its own click: a form field, a site button, another picture.
const OWN_CLICK = "input, select, textarea, option, .button, img, svg, video, audio, iframe, canvas, object, embed";
// The controls of the page's widgets (menus, sliders, the before/after line, an FAQ question): they keep
// their clicks too, but their own text is still the section's text.
const CONTROLS = "button, summary, label, [role=button], [role=slider], [role=tab], [role=checkbox], [role=switch]";

const TEXT_NODE = 3;
const ownText = (element: Element) => [...element.childNodes].some((node) => node.nodeType === TEXT_NODE && /\S/.test(node.nodeValue ?? ""));
const covers = (element: Element, x: number, y: number) =>
  [...element.getClientRects()].some((box) => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom);

/**
 * v3.17: what the visitor points at in a section, from the elements under the pointer, the topmost first
 * (document.elementsFromPoint): a photo the bridge reports (img[data-asset]), also under an overlay or a
 * card's stretched link; text (an element with text of its own, where the point is on its own box, not on
 * a pseudo element such as a stretched link's); undefined for a field, a control, another picture or
 * anything outside the section.
 */
export function pointedAt(stack: Element[], section: Element, x: number, y: number): { photo: HTMLImageElement } | { text: Element } | undefined {
  for (const element of stack) {
    if (element === section || !section.contains(element)) return undefined;
    if (element.matches("img[data-asset]")) return { photo: element as HTMLImageElement };
    if (element.matches(OWN_CLICK)) return undefined;
    if (ownText(element) && covers(element, x, y)) return { text: element };
    if (element.matches(CONTROLS)) return undefined;
  }

  return undefined;
}

/** A message from the editor, or undefined when it is not one the bridge knows. */
export function parseEditorMessage(data: unknown): EditorMessage | undefined {
  if (typeof data !== "object" || data === null) return undefined;
  const message = data as Record<string, unknown>;

  if (message.type === "factory:layout") {
    return { type: "factory:layout", order: strings(message.order), hidden: strings(message.hidden) };
  }

  if (message.type === "factory:focus" && (typeof message.id === "string" || message.id === null)) {
    return { type: "factory:focus", id: message.id };
  }

  if (message.type === "factory:button-style") {
    const styles = message.styles === null ? null : parseButtonStyles(message.styles);
    return styles === undefined ? undefined : { type: "factory:button-style", styles };
  }

  if (message.type === "factory:focus-buttons" && (isKind(message.kind) || message.kind === null)) {
    return message.scroll === true ? { type: "factory:focus-buttons", kind: message.kind, scroll: true } : { type: "factory:focus-buttons", kind: message.kind };
  }

  if (message.type === "factory:custom-css" && CUSTOM_CSS_SCOPES.includes(message.scope as CustomCssScope) && (typeof message.css === "string" || message.css === null)) {
    return { type: "factory:custom-css", scope: message.scope as CustomCssScope, css: message.css ?? "" };
  }

  if (message.type === "factory:contact-form") {
    const form = parseContactForm(message.form);
    return form ? { type: "factory:contact-form", form } : undefined;
  }

  if (message.type === "factory:focus-form") return { type: "factory:focus-form" };

  if (message.type === "factory:place") {
    if (message.place === null) return { type: "factory:place", place: null };
    const place = parsePlaceTexts(message.place);
    return place ? { type: "factory:place", place } : undefined;
  }

  if (message.type === "factory:icon-set") {
    return partId(message.section) && typeof message.path === "string" && ICON_PATH.test(message.path) && (message.name === null || oneOf(message.name, ICON_NAMES))
      ? { type: "factory:icon-set", section: message.section, path: message.path, name: message.name as string | null }
      : undefined;
  }

  if (message.type === "factory:preloader") {
    if (message.preloader === null) return { type: "factory:preloader", preloader: null };
    const preloader = parsePreloaderPreview(message.preloader);
    return preloader ? { type: "factory:preloader", preloader, ...(message.replay === true ? { replay: true as const } : {}) } : undefined;
  }

  if (message.type === "factory:texts") {
    const sections = editableTexts(message.sections);
    return sections ? { type: "factory:texts", sections } : undefined;
  }

  if (["factory:hello", "factory:reload", "factory:close", "factory:detach", "factory:attach"].includes(message.type as string)) {
    return { type: message.type as "factory:hello" | "factory:reload" | "factory:close" | "factory:detach" | "factory:attach" };
  }

  return undefined;
}

/**
 * v3.27.1: what the bridge does with the site's own CSS from the editor: checked like the build checks it
 * (checkButtonsCss); `sheet` is what the page shows then ("" nothing: the CSS removed), null when it fails the check
 * (the page keeps what it shows); `reply` answers the editor.
 */
export function customCssUpdate(scope: CustomCssScope, css: string): { sheet: string | null; reply: CustomCssAppliedMessage } {
  const { ok, problems } = checkButtonsCss(css);
  return { sheet: ok ? buttonsCssSheet(css) : null, reply: { type: "factory:custom-css-applied", scope, ok, problems } };
}

/**
 * v3.27.1: where the preview's own window scrolls to show a box (its getBoundingClientRect()): "start", its top under
 * the sticky header (`paddingTop`: the page's scroll-padding-top, what scrollIntoView kept clear), or "center", its
 * middle in the middle of the window. Never above the page. The frame's own window only: scrollIntoView would also
 * scroll the editor's page around the frame.
 */
export function scrollTarget(box: { top: number; height: number }, view: { scrollY: number; height: number; paddingTop?: number }, block: "start" | "center"): number {
  const offset = block === "center" ? box.top + box.height / 2 - view.height / 2 : box.top - (view.paddingTop ?? 0);
  return Math.max(0, Math.round(view.scrollY + offset));
}

/**
 * v3.19.1: what a suggestion box's link asks for: its address carries ?dismiss=<slot> (the box away) or ?section=<slot>
 * (its form); undefined for any other link.
 */
export function suggestionAction(href: string): "add" | "dismiss" | undefined {
  const url = URL.canParse(href) ? new URL(href) : undefined;
  if (!url) return undefined;
  if (url.searchParams.has("dismiss")) return "dismiss";
  if (url.searchParams.has("section")) return "add";
  return undefined;
}

/**
 * v3.28.2: a link to another page of this site, which the editor's frame opens (the editor follows the page it shows):
 * the same origin, http(s), another path, no target and no download. Anything else (another site, tel:, mailto:, a new
 * tab, a file, an anchor of this page) is not.
 */
export function sitePageLink(link: { href: string; target?: string; download?: string }, here: string): boolean {
  if (link.target || link.download) return false;
  const url = URL.canParse(link.href) ? new URL(link.href) : undefined;
  const page = URL.canParse(here) ? new URL(here) : undefined;
  if (!url || !page || !/^https?:$/.test(url.protocol) || url.origin !== page.origin) return false;
  return url.pathname.replace(/\/+$/, "") !== page.pathname.replace(/\/+$/, "");
}

/** v3.19: the editor's factory:access answer, undefined for anything else. */
export function parseAccessMessage(data: unknown): AccessMessage | undefined {
  if (typeof data !== "object" || data === null) return undefined;
  const message = data as Record<string, unknown>;
  return message.type === "factory:access" && typeof message.edit === "boolean" ? { type: "factory:access", edit: message.edit } : undefined;
}

/**
 * v3.19: the preview's name in the editor's addresses, the first label of its host ("20261123-gogzfa-a" of
 * 20261123-gogzfa-a.preview.factory.mytko.dev); "" for a host without one (localhost, an IP address), which gets no
 * button.
 */
export function previewLabel(hostname: string): string {
  const [label = "", ...rest] = hostname.toLowerCase().split(".");
  if (rest.length < 2 || /^\d+$/.test(rest[rest.length - 1] ?? "")) return "";
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label) ? label : "";
}

/** v3.19: the editor's pages for a preview: its panel and the check whether the visitor may edit it. */
export function editorPanelUrls(origin: string, label: string): { panel: string; access: string } {
  return { panel: `${origin}/edycja/${label}`, access: `${origin}/edycja/${label}/dostep` };
}

/**
 * The panel beside a preview in its tab, moved by its handle: how far it stands from the edge it opens at (the inline
 * end, the right on a left-to-right site) as a share of the room beside it: 0 at that edge, 1 at the other one, 0.5 in
 * the middle. A share, not pixels, so the panel stays inside the window at any width. `offset` is its distance from
 * that edge in pixels, `room` the window's width less the panel's (none: the panel stays at its edge).
 */
export function panelShift(offset: number, room: number): number {
  if (!(room > 0)) return 0;
  return Math.min(1, Math.max(0, offset / room));
}

/** Let go within `distance` pixels of an edge or the middle of the window, the panel docks there. */
export function snapPanelShift(shift: number, room: number, distance: number): number {
  return [0, 0.5, 1].find((spot) => Math.abs(shift - spot) * Math.max(0, room) <= distance) ?? shift;
}

/**
 * An arrow key moves the panel to the next of `steps` even places on that side (1: away from its edge, -1: back), so a
 * panel let go anywhere comes back to the middle and the edges.
 */
export function stepPanelShift(shift: number, toward: 1 | -1, steps = 10): number {
  const at = shift * steps;
  // The tolerance: a shift saved as 0.3 is 2.9999… or 3.0000…1 steps.
  const next = toward > 0 ? Math.floor(at + 1e-6) + 1 : Math.ceil(at - 1e-6) - 1;
  return Math.min(1, Math.max(0, next / steps));
}

/** The panel's place kept in the browser (localStorage): a share from 0 to 1, 0 (its edge) for anything else. */
export function parsePanelShift(value: string | null | undefined): number {
  const shift = Number(value);
  return value && Number.isFinite(shift) ? Math.min(1, Math.max(0, shift)) : 0;
}
