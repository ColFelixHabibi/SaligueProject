// Profile photos are shown in a circle. A logo saved with its ends under the circle's edge is centred and made smaller
// until it is whole (src/lib/logo-fit.mjs finds it); everything else is saved as it came.
import sharp from 'sharp';
import { LOGO_FILL, findLogo } from '../src/lib/logo-fit.mjs';

const OUT = 512;

/** The picture fitted, as JPEG bytes, or null when it is fine as it is (or is not a logo, or cannot be read). */
export async function fitAvatar(bytes) {
  try {
    const { data, info } = await sharp(bytes, { limitInputPixels: 40_000_000 }).rotate()
      .resize(1024, 1024, { fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const { width: w, height: h } = info;
    const logo = findLogo(data, w, h);
    if (!logo) return null;
    // Already whole: its box, seen from the photo's middle, is inside the circle with a little room.
    const dx = Math.max(Math.abs(logo.left - w / 2), Math.abs(logo.right + 1 - w / 2));
    const dy = Math.max(Math.abs(logo.top - h / 2), Math.abs(logo.bottom + 1 - h / 2));
    const radius = Math.min(w, h) / 2;
    if (Math.max(dx, dy) <= radius * 0.9 && logo.reach + Math.hypot(logo.cx - w / 2, logo.cy - h / 2) <= radius * 0.93) return null;
    const k = Math.min(1.5, (LOGO_FILL * OUT) / 2 / logo.reach);
    const left = Math.max(0, logo.left - 2), top = Math.max(0, logo.top - 2);
    const cw = Math.min(w, logo.right + 3) - left, ch = Math.min(h, logo.bottom + 3) - top;
    const rw = Math.max(1, Math.round(cw * k)), rh = Math.max(1, Math.round(ch * k));
    const mark = await sharp(data, { raw: { width: w, height: h, channels: 4 } }).extract({ left, top, width: cw, height: ch }).resize(rw, rh, { fit: 'fill' }).png().toBuffer();
    const [r, g, b] = logo.bg;
    return await sharp({ create: { width: OUT, height: OUT, channels: 3, background: { r, g, b } } })
      .composite([{ input: mark, left: Math.round((OUT - rw) / 2), top: Math.round((OUT - rh) / 2) }]).jpeg({ quality: 92 }).toBuffer();
  } catch {
    return null;
  }
}

/** The same for a data: URL from the app: the fitted photo, or the one given. */
export async function fitAvatarUrl(value) {
  const fitted = await fitAvatar(Buffer.from(String(value).split(',')[1] ?? '', 'base64'));
  return fitted ? `data:image/jpeg;base64,${fitted.toString('base64')}` : value;
}
