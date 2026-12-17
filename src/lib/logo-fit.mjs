// Finds a logo on its plain background, so it can be centred and sized to sit whole inside a round profile photo. Used by
// the app when a photo is chosen (components/photo-fit-dialog.tsx) and by the server for every photo saved
// (server/avatar-fit.mjs), so one uploaded badly, or from an older app, is put right too. A photo of a person or a
// place has no plain edge all the way round, and is never touched.

/** How much of the circle's radius a logo may fill: its furthest corner stays clear of the edge. */
export const LOGO_FILL = 0.86;

/**
 * @param {ArrayLike<number>} px RGBA pixels, already laid on white where they were transparent
 * @param {number} w
 * @param {number} h
 * @returns {{ bg: [number, number, number], cx: number, cy: number, reach: number, left: number, top: number, right: number, bottom: number } | null}
 *   the background colour, the logo's box and middle, and the distance from its middle to its furthest point, in pixels
 */
export function findLogo(px, w, h) {
  const edge = [];
  for (let x = 0; x < w; x++) edge.push(x * 4, ((h - 1) * w + x) * 4);
  for (let y = 0; y < h; y++) edge.push(y * w * 4, (y * w + w - 1) * 4);
  const middle = (c) => edge.map((i) => px[i + c]).sort((a, b) => a - b)[edge.length >> 1];
  /** @type {[number, number, number]} */
  const bg = [middle(0), middle(1), middle(2)];
  const off = (i) => Math.max(Math.abs(px[i] - bg[0]), Math.abs(px[i + 1] - bg[1]), Math.abs(px[i + 2] - bg[2]));
  if (edge.filter((i) => off(i) <= 20).length < edge.length * 0.97) return null;
  let left = w, top = h, right = -1, bottom = -1, count = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (off((y * w + x) * 4) <= 40) continue;
    count++;
    if (x < left) left = x;
    if (x > right) right = x;
    if (y < top) top = y;
    if (y > bottom) bottom = y;
  }
  if (count < w * h * 0.002) return null;
  const cx = (left + right + 1) / 2, cy = (top + bottom + 1) / 2;
  let reach = 0;
  for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
    if (off((y * w + x) * 4) > 40) reach = Math.max(reach, Math.hypot(x + 0.5 - cx, y + 0.5 - cy));
  }
  return { bg, cx, cy, reach, left, top, right, bottom };
}
