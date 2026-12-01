/**
 * Resolves "asset:<id>" references to images of the site being built.
 * Files come from SITE_DIR/assets (alias @site), metadata from assets.json.
 */
import type { ImageMetadata } from "astro";
import { assets } from "virtual:site";
import { assetIdsByFile } from "./editor-bridge";

const files = import.meta.glob<ImageMetadata>("@site/assets/*.{jpg,jpeg,png,webp,avif,svg}", {
  eager: true,
  import: "default",
});

const imagesByFile = new Map(
  Object.entries(files).map(([filePath, image]) => [filePath.split("/").pop() ?? filePath, image]),
);

export type ResolvedAsset = {
  image: ImageMetadata;
  alt: string;
  focal?: { x: number; y: number };
};

/** Image + alt for "asset:<id>". The loader has already checked that it exists. */
export function getAsset(ref: string): ResolvedAsset {
  const id = ref.replace(/^asset:/, "");
  const entry = assets[id];
  const image = entry ? imagesByFile.get(entry.file) : undefined;

  if (!entry || !image) {
    throw new Error(`[site] Unknown asset "${ref}".`);
  }

  return { image, alt: entry.alt, focal: entry.focal };
}

let assetIds: Map<string, string> | undefined;

/**
 * v3.17: the asset id of an image of the site (its file's id in assets.json; "" when two ids share the
 * file), undefined for any other image. Editor previews mark the site's photos with it (Img.astro), so
 * the call sites keep passing the image alone.
 */
export function assetIdOf(image: ImageMetadata): string | undefined {
  if (!assetIds) {
    const idsByFile = assetIdsByFile(assets);
    assetIds = new Map();
    for (const [file, metadata] of imagesByFile) {
      const id = idsByFile.get(file);
      if (id !== undefined) assetIds.set(metadata.src, id);
    }
  }

  return assetIds.get(image.src);
}
