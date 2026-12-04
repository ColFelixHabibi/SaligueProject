// Saligue's logo everywhere, from one picture: assets/brand/saligue-logo-source.png (the pink circle with the S).
//   node scripts/brand-icons.mjs
// Writes the website's icons and in-app logo (public/), the Android launcher icons and splash screens, the iPhone app
// icon and splash screens, and the sources Capacitor keeps in assets/. Run it again after changing the picture.
// The PNG is the source and not the SVG: the SVG's S is typed text in the "Wide Latin" font, which phones and most
// computers do not have, so it would be drawn in another font. The PNG holds the real shape, at 1748 px.
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const SRC = 'assets/brand/saligue-logo-source.png';
const PINK = '#e40063';
const LIGHT = '#ffffff';
const DARK = '#120c0f';

// The circle alone, on a transparent square: the white around it is trimmed, and everything outside the circle cleared.
const trimmed = await sharp(SRC).trim({ background: '#ffffff', threshold: 10 }).png().toBuffer();
const { width: tw, height: th } = await sharp(trimmed).metadata();
const side = Math.max(tw, th);
const square = await sharp(trimmed).extend({ top: Math.floor((side - th) / 2), bottom: Math.ceil((side - th) / 2), left: Math.floor((side - tw) / 2), right: Math.ceil((side - tw) / 2), background: { r: 255, g: 255, b: 255, alpha: 0 } }).png().toBuffer();
const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}"><circle cx="${side / 2}" cy="${side / 2}" r="${side / 2}" fill="#fff"/></svg>`);
const circle = await sharp(square).ensureAlpha().composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();

const logo = (size) => sharp(circle).resize(size, size, { kernel: 'lanczos3' }).png().toBuffer();
/** The logo, `share` of the canvas wide, centred on a canvas of `w`×`h` filled with `bg` (null = transparent). */
async function onCanvas(w, h, share, bg, { opaque = false } = {}) {
  const size = Math.round(Math.min(w, h) * share);
  const base = sharp({ create: { width: w, height: h, channels: 4, background: bg ?? { r: 0, g: 0, b: 0, alpha: 0 } } });
  let out = base.composite([{ input: await logo(size), left: Math.round((w - size) / 2), top: Math.round((h - size) / 2) }]).png();
  if (opaque) out = sharp(await out.toBuffer()).flatten({ background: bg }).png();
  return out.toBuffer();
}
const write = (path, buffer) => { writeFileSync(path, buffer); console.log('  ', path); };

// Website: the logo itself (in the app's header, sidebar and opening screen) and the icons browsers and phones use.
write('public/brand/saligue-logo.png', await logo(512));
write('public/brand/saligue-logo-128.png', await logo(128));
write('public/icons/icon-192.png', await logo(192));
write('public/icons/icon-512.png', await logo(512));
// "Maskable": Android crops it to its own shape, so the circle sits inside the safe zone on the same pink.
write('public/icons/icon-maskable-512.png', await onCanvas(512, 512, 0.8, PINK, { opaque: true }));
// iPhone home screen: no transparency allowed, the corners are rounded by iOS.
write('public/icons/apple-touch-icon.png', await onCanvas(180, 180, 0.9, PINK, { opaque: true }));
const small = (await logo(256)).toString('base64');
write('public/icons/icon.svg', Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 256 256"><image width="256" height="256" xlink:href="data:image/png;base64,${small}"/></svg>\n`));

// Android launcher icons, at the sizes already there for each screen density. Adaptive icons stack the logo on the
// pink, so whatever shape the phone cuts (circle, squircle, square) shows the S on pink with no white edge.
const res = 'android/app/src/main/res';
for (const dir of readdirSync(res).filter((d) => d.startsWith('mipmap-') && !d.includes('anydpi'))) {
  const n = (await sharp(join(res, dir, 'ic_launcher.png')).metadata()).width;
  write(join(res, dir, 'ic_launcher.png'), await logo(n));
  write(join(res, dir, 'ic_launcher_round.png'), await logo(n));
  write(join(res, dir, 'ic_launcher_background.png'), await sharp({ create: { width: n, height: n, channels: 4, background: PINK } }).png().toBuffer());
  write(join(res, dir, 'ic_launcher_foreground.png'), await onCanvas(n, n, 0.72, null));
}
// Android opening screens: the logo in the middle, white by day and dark at night.
for (const dir of readdirSync(res).filter((d) => d.startsWith('drawable'))) {
  const file = join(res, dir, 'splash.png');
  try { statSync(file); } catch { continue; }
  const { width, height } = await sharp(file).metadata();
  write(file, await onCanvas(width, height, 0.28, dir.includes('night') ? DARK : LIGHT, { opaque: true }));
}

// iPhone: the App Store icon (1024, no transparency) and the opening screens.
write('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', await onCanvas(1024, 1024, 0.92, PINK, { opaque: true }));
const splashes = 'ios/App/App/Assets.xcassets/Splash.imageset';
for (const f of readdirSync(splashes).filter((f) => f.endsWith('.png'))) {
  const { width, height } = await sharp(join(splashes, f)).metadata();
  write(join(splashes, f), await onCanvas(width, height, 0.2, f.includes('dark') ? DARK : LIGHT, { opaque: true }));
}

// Capacitor's own sources (assets/), so a later `capacitor-assets generate` makes the same icons.
write('assets/icon-only.png', await onCanvas(1024, 1024, 0.92, PINK, { opaque: true }));
write('assets/icon-foreground.png', await onCanvas(1024, 1024, 0.72, null));
write('assets/icon-background.png', await sharp({ create: { width: 1024, height: 1024, channels: 4, background: PINK } }).png().toBuffer());
write('assets/splash.png', await onCanvas(2732, 2732, 0.2, LIGHT, { opaque: true }));
write('assets/splash-dark.png', await onCanvas(2732, 2732, 0.2, DARK, { opaque: true }));
