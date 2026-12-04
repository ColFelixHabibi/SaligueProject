// Saligue's logo everywhere, from the designer's own image: assets/brand/saligue-logo-source.png.
//   node scripts/brand-icons.mjs
// The logo is an image and is never redrawn: its letter, line, colours and proportions stay exactly as designed. This
// only resizes it, and where a solid square is required (app icons, splash screens) places it on a background.
// The PNG is used and not the SVG beside it (saligue-logo-source.svg, kept as the designer made it): that SVG types
// its S in the "Wide Latin" font, so on a phone or computer without that font it would show a different letter.
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const SRC = 'assets/brand/saligue-logo-source.png';
const PINK = '#e40063';
const LIGHT = '#ffffff';
const DARK = '#120c0f';

// Only the empty transparent margin around the circle is left out, so the circle fills each icon.
const circle = await sharp(SRC).trim({ threshold: 1 }).png().toBuffer();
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

// Website: the logo (in the app's header, sidebar and opening screen) and the icons browsers and phones use.
write('public/brand/saligue-logo.png', await logo(512));
write('public/icons/icon-192.png', await logo(192));
write('public/icons/icon-512.png', await logo(512));
// The browser tab icon (16, 32 and 48 px in one file; an .ico may hold PNG pictures as they are): at /favicon.ico for
// browsers that ask there by themselves, and at /icons/favicon.ico, the address the pages name with ?v= (layout.tsx).
const icoSizes = [16, 32, 48];
const icoImages = await Promise.all(icoSizes.map((n) => logo(n)));
const icoHead = Buffer.alloc(6 + 16 * icoSizes.length);
icoHead.writeUInt16LE(0, 0); icoHead.writeUInt16LE(1, 2); icoHead.writeUInt16LE(icoSizes.length, 4);
let icoOffset = icoHead.length;
icoSizes.forEach((n, i) => {
  const at = 6 + 16 * i;
  icoHead.writeUInt8(n, at); icoHead.writeUInt8(n, at + 1); icoHead.writeUInt8(0, at + 2); icoHead.writeUInt8(0, at + 3);
  icoHead.writeUInt16LE(1, at + 4); icoHead.writeUInt16LE(32, at + 6);
  icoHead.writeUInt32LE(icoImages[i].length, at + 8); icoHead.writeUInt32LE(icoOffset, at + 12);
  icoOffset += icoImages[i].length;
});
write('public/favicon.ico', Buffer.concat([icoHead, ...icoImages]));
write('public/icons/favicon.ico', Buffer.concat([icoHead, ...icoImages]));
// "Maskable": Android crops it to its own shape, so the circle sits inside the safe zone on the same pink.
write('public/icons/icon-maskable-512.png', await onCanvas(512, 512, 0.8, PINK, { opaque: true }));
// iPhone home screen: no transparency allowed, the corners are rounded by iOS.
write('public/icons/apple-touch-icon.png', await onCanvas(180, 180, 0.9, PINK, { opaque: true }));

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
