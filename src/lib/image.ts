'use client';

import { encodeCanvas, fileToImage, loadImage, trimTransparent } from './ai/canvas';
import { removeBackground } from './ai/segment';
import { embedImage } from './ai/embed';
import type { Progress } from './ai/models';

// Sharp enough for zooming on phones, small enough for fast uploads (the server accepts up to 1.5 MB).
const PHOTO_MAX_LENGTH = 900_000;

/** Resizes and re-encodes an uploaded photo as a JPEG data URL. */
export async function compressImage(file: File): Promise<string> {
  const img = await fileToImage(file);
  return encodeCanvas(img, { transparent: false, maxLength: PHOTO_MAX_LENGTH, maxEdge: 1000 });
}

export type PreparedItemPhoto = { image: string; cutout?: string; embedding: number[] };

/**
 * Prepares a seller's item photo on the device: the photo is kept as taken (the item alone or someone wearing
 * it, background included), only resized, and its AI search fingerprint is computed.
 */
export async function prepareItemPhoto(file: File, onProgress?: Progress): Promise<PreparedItemPhoto> {
  const img = await fileToImage(file);
  const image = encodeCanvas(img, { transparent: false, maxLength: PHOTO_MAX_LENGTH, maxEdge: 1400 });
  const embedding = await embedImage(img, onProgress);
  return { image, embedding };
}

/**
 * The seller's choice on Sell and Edit: the same photo without its background, worked out on the device. The item
 * (or the person wearing it) stands on white for the feed, and its transparent cut-out is kept for try-on.
 */
export async function removePhotoBackground<T extends { image: string }>(photo: T, kind: 'item' | 'person', onProgress?: Progress): Promise<T & { cutout: string }> {
  const img = await loadImage(photo.image);
  const cut = trimTransparent(await removeBackground(img, kind, onProgress), 24);
  return {
    ...photo,
    image: encodeCanvas(cut, { transparent: false, maxLength: PHOTO_MAX_LENGTH, maxEdge: 1400 }),
    cutout: encodeCanvas(cut, { transparent: true, maxLength: PHOTO_MAX_LENGTH, maxEdge: 1400 }),
  };
}
