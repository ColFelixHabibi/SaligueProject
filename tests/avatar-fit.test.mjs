// A logo uploaded badly is made whole inside the round profile photo; photos of people are never touched.
import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { fitAvatar, fitAvatarUrl } from '../server/avatar-fit.mjs';

const draw = (w, h, body) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`)).flatten({ background: '#fff' }).jpeg({ quality: 88 }).toBuffer();
/** How far the furthest non-background point is from the middle, as a share of the circle's radius. */
async function reach(bytes, bg) {
  const { data, info } = await sharp(bytes).raw().toBuffer({ resolveWithObject: true });
  let far = 0;
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
    const i = (y * info.width + x) * info.channels;
    if (bg.some((c, k) => Math.abs(data[i + k] - c) > 60)) far = Math.max(far, Math.hypot(x + 0.5 - info.width / 2, y + 0.5 - info.height / 2));
  }
  return far / (info.width / 2);
}

test('a wide logo whose ends touch the circle becomes whole and centred, and is then left alone', async () => {
  const logo = await draw(512, 512, '<rect x="12" y="165" width="488" height="115" fill="#e40063"/>');
  const fitted = await fitAvatar(logo);
  assert.ok(fitted);
  const { width, height } = await sharp(fitted).metadata();
  assert.deepEqual([width, height], [512, 512]);
  const r = await reach(fitted, [255, 255, 255]);
  assert.ok(r > 0.8 && r < 0.9, `fills the circle without touching it (${r})`);
  assert.equal(await fitAvatar(fitted), null, 'fitted once, not smaller each time');
});

test('a logo in a corner is centred, on its own background colour', async () => {
  const fitted = await fitAvatar(await draw(600, 600, '<rect width="600" height="600" fill="#102040"/><rect x="20" y="20" width="200" height="120" fill="#ffffff"/>'));
  assert.ok(fitted);
  assert.ok((await reach(fitted, [16, 32, 64])) < 0.9);
});

test('a photo of a person, a logo that already fits, and an unreadable file are saved as they came', async () => {
  const person = await draw(512, 512, '<rect width="512" height="512" fill="#eee"/><circle cx="256" cy="180" r="90" fill="#8a5a3c"/><rect x="90" y="290" width="332" height="222" fill="#226"/>');
  assert.equal(await fitAvatar(person), null);
  assert.equal(await fitAvatar(await draw(512, 512, '<circle cx="256" cy="256" r="150" fill="#e40063"/>')), null);
  const broken = 'data:image/jpeg;base64,AAAA';
  assert.equal(await fitAvatarUrl(broken), broken);
});
