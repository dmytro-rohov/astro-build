/**
 * v3.34: dark or light for the Factory's marks (src/site/branding.ts), in the browser, from what is behind them: the
 * first opaque background in a stack of elements, or, over a photo, a gradient or a video, the color of the text there
 * (light text means a dark background). Colors in any notation the browser gives (rgb, oklch, color-mix) are read
 * through one canvas pixel.
 */
export type Tone = "dark" | "light";

let pixel: CanvasRenderingContext2D | null | undefined;

/** [r, g, b, a] (0-255) of a CSS color. */
function rgba(color: string): number[] {
  pixel ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!pixel) return [255, 255, 255, 255];
  pixel.clearRect(0, 0, 1, 1);
  pixel.fillStyle = "#0000";
  pixel.fillStyle = color;
  pixel.fillRect(0, 0, 1, 1);
  return [...pixel.getImageData(0, 0, 1, 1).data];
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function luminance([r, g, b]: number[]): number {
  const linear = (value: number) => {
    const v = value / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** Below this white text has more contrast than black: the background is dark. */
export const DARK_BELOW = 0.179;

const MEDIA = /^(img|video|canvas|iframe)$/i;

/** The tone of a stack of elements, the topmost first (document.elementsFromPoint, or an element and its ancestors). */
export function toneOf(stack: Element[]): Tone {
  for (const element of [...stack, document.documentElement, document.body]) {
    const style = getComputedStyle(element);
    if (style.backgroundImage !== "none" || MEDIA.test(element.tagName)) {
      return luminance(rgba(getComputedStyle(stack[0] ?? document.body).color)) > 0.4 ? "dark" : "light";
    }
    const color = rgba(style.backgroundColor);
    if (color[3] > 127) return luminance(color) < DARK_BELOW ? "dark" : "light";
  }
  return "light";
}

/** An element and its ancestors, the element first. */
export function ancestors(element: Element): Element[] {
  const chain: Element[] = [];
  for (let current: Element | null = element; current; current = current.parentElement) chain.push(current);
  return chain;
}
