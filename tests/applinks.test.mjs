// Shared Saligue links open the app only when three things agree: the app's package name, the key it is signed
// with, and the address it claims. They live in three different files, so this keeps them from drifting apart —
// which would fail silently (links simply open a browser, with nothing broken enough to notice).
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import test from 'node:test';

import {
  ASSETLINKS,
  PACKAGE_NAME,
  mergePublished,
  normalizeFingerprint,
  playFingerprint,
  published,
  signingFingerprint,
} from '../scripts/assetlinks.mjs';
import { HOME_ADDRESS } from '../scripts/site-url.mjs';

const manifest = readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');
const gradle = readFileSync('android/app/build.gradle', 'utf8');
const host = new URL(HOME_ADDRESS).host;
// The in-app side of a link (where it lands) and the two places that can fetch the app itself.
const appLinks = readFileSync('src/components/app-links.tsx', 'utf8');
const appUpdate = readFileSync('src/components/app-update.tsx', 'utf8');
const native = readFileSync('src/lib/native.ts', 'utf8');
// The app this machine last built. scripts/build-app.mjs writes both files into data/downloads (or SALIGUE_DATA);
// neither is in the repository, so on CI and on a laptop there is simply nothing here to compare against.
const DATA = resolve(process.env.SALIGUE_DATA || 'data');
const builtApp = join(DATA, 'downloads', 'saligue.json');
const apkFile = join(DATA, 'downloads', 'saligue.apk');

test('the app is published as the app that owns Saligue links', () => {
  const list = JSON.parse(readFileSync(ASSETLINKS, 'utf8'));
  assert.equal(list.length, 1);
  assert.deepEqual(list[0].relation, ['delegate_permission/common.handle_all_urls']);
  assert.equal(list[0].target.namespace, 'android_app');
  assert.equal(list[0].target.package_name, PACKAGE_NAME);
  // The package named in the file must be the one the APK is built as, or Android matches nothing.
  assert.equal(PACKAGE_NAME, /applicationId\s+(?:testApp \? "[^"]+" : )?"([^"]+)"/.exec(gradle)?.[1]);
});

test('every published key is a SHA-256 Android can compare', () => {
  const keys = published();
  assert.ok(keys.length >= 1, `${ASSETLINKS} lists no signing key`);
  // Android ignores the whole file if one entry is malformed (lowercase, missing colons, a SHA-1).
  for (const key of keys) assert.match(key, /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
});

// Play App Signing re-signs the bundle with Google's certificate, so a phone that installed Saligue from Play only
// opens Saligue links while Google's fingerprint is published too. It is copied by hand out of the Play Console,
// which prints it in whatever shape it likes — so the shape is normalised here, once.
test('a fingerprint is only published when Android can compare it', () => {
  const canonical = 'E49BD9DE8A7C2B2A1C7951A9CAE54A7F022568EBEEFCBAE9C1BB49307F758A2F';
  const dotted = canonical.match(/.{2}/g).join(':');
  assert.equal(normalizeFingerprint(canonical), dotted);
  assert.equal(normalizeFingerprint(canonical.toLowerCase()), dotted);
  assert.equal(normalizeFingerprint(`  ${dotted}\r\n`), dotted);
  // A SHA-1 (40 hex), a half-copied line, a whole certificate block and an empty file publish nothing at all.
  assert.equal(normalizeFingerprint('E49BD9DE8A7C2B2A1C7951A9CAE54A7F022568EB'), null);
  assert.equal(normalizeFingerprint('-----BEGIN CERTIFICATE-----'), null);
  assert.equal(normalizeFingerprint(''), null);
  assert.equal(normalizeFingerprint(undefined), null);
});

test('a rebuild adds a key, never drops one', () => {
  // Android compares against the certificate of the *installed* app, and Saligue is installed from the site (our
  // key) and from Play (Google's). A refresh that replaced the list would break whichever channel it forgot, and
  // nothing would look broken until someone tapped a shared link.
  const ours = 'E4:9B:D9:DE:8A:7C:2B:2A:1C:79:51:A9:CA:E5:4A:7F:02:25:68:EB:EE:FC:BA:E9:C1:BB:49:30:7F:75:8A:2F';
  const google = 'AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99';
  assert.deepEqual(mergePublished([ours], [google]), [ours, google]);
  assert.deepEqual(mergePublished([ours], [ours]), [ours]);
  assert.deepEqual(mergePublished([ours, google], []), [ours, google]);
});

test("Play App Signing's key is published once it is pasted", { skip: playFingerprint() ? false : `no Play fingerprint yet (deploy/play-signing-sha256)` }, () => {
  const google = playFingerprint();
  assert.ok(
    published().includes(google),
    'deploy/play-signing-sha256 is filled in but the fingerprint is not in assetlinks.json: run node scripts/build-app.mjs --aab',
  );
});

test('the step that keeps Play installs working is written down where it is needed', () => {
  // Skipped or not, the paragraph that explains it has to name the paste target: it is the only thing left for a
  // human to do before uploading, and Play's own copy of the fingerprint is the only place it exists.
  const play = readFileSync('deploy/play-store.md', 'utf8');
  assert.match(play, /deploy\/play-signing-sha256/);
  assert.match(play, /SALIGUE_PLAY_SHA256/);
});

test('Android is asked to verify Saligue links, for the address the site is served on', () => {
  assert.match(manifest, /android:autoVerify="true"/);
  assert.match(manifest, /android\.intent\.action\.VIEW/);
  assert.match(manifest, /android\.intent\.category\.BROWSABLE/);
  assert.ok(manifest.includes(`android:scheme="https" android:host="${host}"`), `AndroidManifest.xml must own https://${host}/`);
});

test('the address matches the one the site is built for', () => {
  // saligue.com replaced 78-47-151-100.sslip.io rather than joining it: Android 11 and older verify every host of a
  // filter together, and the sslip.io name no longer reaches this server (its web ports are closed; visitors come in
  // over the Cloudflare tunnel), so keeping it would have turned off App Links for all of them.
  assert.equal(host, 'saligue.com');
});

// Only meaningful on the machine that holds the release key; anywhere else (CI, a laptop) there is nothing to compare.
test('the published key is the release signing key', { skip: signingFingerprint() ? false : 'no signing key on this machine' }, () => {
  assert.ok(published().includes(signingFingerprint()), 'the APK is signed with a key that is not published: links would open in a browser');
});

// A <data> element with no path claims every address on the host. That included /download, so tapping a download
// link on a phone that had Saligue installed opened the app — whose window cannot save a file — and nothing
// downloaded. App Links cannot say "everything except", so the shared pages are named and the download is left out.
test('the app claims pages, never the whole address', () => {
  // Web addresses only: the app's own scheme (com.indeciana.saligue://signin, Google sign-in coming back from the
  // browser) belongs to the app alone, so it has no website path to leave to the browser.
  const data = [...manifest.matchAll(/<data[^>]*>/g)].map((m) => m[0]).filter((tag) => tag.includes('android:scheme="https"'));
  assert.ok(data.length > 0, 'the app claims no path at all: shared links would never open it');
  for (const tag of data) assert.match(tag, /android:(path|pathPrefix)="/, `${tag} claims every path on the address`);
  assert.ok(!data.some((tag) => tag.includes('android:pathPrefix="/download')), '/download must be left to the browser');
  assert.ok(!data.some((tag) => tag.includes('android:pathPrefix="/"')), 'a "/" prefix claims every path again');
});

// A WebView cannot save a file. The manifest no longer hands /download to the app, but an older build still claims
// every path, so the links that do arrive are handed to the phone's browser instead of a page that cannot download.
test('Google sign-in can come back to the app from the browser, on both phones', () => {
  assert.match(manifest, /android:scheme="com\.indeciana\.saligue" android:host="signin"/);
  assert.match(readFileSync('ios/App/App/Info.plist', 'utf8'), /<string>com\.indeciana\.saligue<\/string>/);
  assert.match(appLinks, /finishAppGoogleSignIn/);
});

test('a link to the download goes to the phone\'s browser, not to a page the app cannot download from', () => {
  assert.match(appLinks, /\^\\\/download\(\\\/\|\$\)/); // the /download/ page and /download/saligue.apk
  assert.match(appLinks, /openInBrowser\(target\.toString\(\)\)/);
});

test('the in-app download and update both hand the file to the browser', () => {
  // Update opens the download page in the browser, which starts the file once and says how to install it.
  assert.match(appUpdate, /openInBrowser\(page\)/);
  assert.match(appUpdate, /openInBrowser\(href\)/);
  // The helper must really leave the WebView: a navigation to an address outside the app is what Capacitor opens in
  // the phone's browser (deploy/play-store.md says why, and why allowNavigation has to stay empty).
  assert.match(native, /export function openInBrowser/);
  assert.match(native, /window\.location\.href = url/);
});

// A phone decides an update exists by comparing the versionCode it was installed with against the one published here
// (`v.versionCode > MINE` in src/components/app-update.tsx). Raise the number in gradle and never rebuild, and this
// file still publishes the number the phones already carry: `52 > 52` is false, so the new app is offered to nobody
// and the store refuses a duplicate versionCode — while the release commit says it shipped. Nothing else notices,
// because the other version tests only compare written-down numbers with each other.
const STALE = 'is not the app this tree builds: run `node scripts/build-app.mjs --apk` before committing a release';

test('the app on offer is the app this tree builds', { skip: existsSync(builtApp) ? false : 'no app built on this machine' }, () => {
  const onOffer = JSON.parse(readFileSync(builtApp, 'utf8'));
  // The two numbers a phone and a store compare, read the same way scripts/build-app.mjs reads them.
  assert.equal(String(onOffer.versionCode), /versionCode\s+(\d+)/.exec(gradle)?.[1], `${builtApp} ${STALE}`);
  assert.equal(onOffer.versionName, /versionName\s+"([^"]+)"/.exec(gradle)?.[1], `${builtApp} ${STALE}`);
  // Written on the line after the APK is swapped in, never instead of it: a published number whose file is gone
  // leaves the update button pointing at nothing, which is the same dead end from the other side.
  assert.ok(existsSync(apkFile), `${apkFile} is missing though ${builtApp} offers it: rebuild the app`);
});

test('the WebView is not told to keep addresses that Capacitor would open in the browser', () => {
  // `server.allowNavigation` holds listed origins inside the WebView. The site's own address must never be listed:
  // it is where the APK is downloaded from, and this window cannot save a file.
  const config = readFileSync('capacitor.config.ts', 'utf8');
  assert.doesNotMatch(config, /allowNavigation/);
});
