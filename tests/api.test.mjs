// Saligue's main paths, tested against a separate server with its own empty database (never the real one):
//   npm test
// It starts server/index.mjs on a free port with SALIGUE_DATA in a temporary folder, adds the sample catalogue
// (server/seed.mjs), and checks accounts, the catalogue, comments, looks, questions, orders, fees, statuses,
// chats — and, at the end, close friends, muted rings, archives and forwarding, over HTTP rather than out of the source.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const root = new URL('..', import.meta.url).pathname;
const data = mkdtempSync(join(tmpdir(), 'saligue-test-'));
const port = 20000 + Math.floor(Math.random() * 20000);
const base = `http://127.0.0.1:${port}`;

// A stand-in for DeepSeek (DEEPSEEK_API_URL), so the AI key tests never touch the network: one key works and every
// other key is refused, exactly like the real /user/balance and /chat/completions.
const GOOD_KEY = `sk-${'a1b2c3d4'.repeat(4)}`;
// Every question the app really asked, so a test can see which model each feature chose and what was put in front of
// the AI (the kept descriptions, the rules) rather than only what came back.
const asked = [];
const deepseek = createServer((req, res) => {
  res.setHeader('Content-Type', 'application/json');
  if (req.headers.authorization !== `Bearer ${GOOD_KEY}`) {
    res.statusCode = 401;
    res.end(JSON.stringify({ error: { message: 'Authentication Fails' } }));
    return;
  }
  if (req.url === '/user/balance') {
    res.end(JSON.stringify({ is_available: true, balance_infos: [{ currency: 'USD', total_balance: '12.34' }] }));
    return;
  }
  if (req.url === '/chat/completions') {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      // Three shapes are asked for, each answered the way the real API does: a description in plain words, the
      // fitting room's picture prompt as JSON (response_format), and the stylist's outfit as JSON chosen from the
      // items it was shown — plus one id that does not exist, so the app's own check is exercised rather than assumed.
      let wantsJson = false;
      let stylist = null;
      try {
        const sent = JSON.parse(raw);
        const system = String(sent.messages?.[0]?.content ?? '');
        const user = String(sent.messages?.[1]?.content ?? '');
        wantsJson = Boolean(sent.response_format);
        asked.push({ model: sent.model, system, user, json: sent.response_format?.type === 'json_object' });
        if (/stylist/i.test(system)) {
          const payload = JSON.parse(user);
          const first = Array.isArray(payload.items) && typeof payload.items[0] === 'string' ? payload.items[0].split(' | ')[0] : null;
          stylist = {
            reply: 'That jacket with those trousers reads smart without being formal. Both work with the shoes.',
            picks: [
              ...(first ? [{ id: first, why: 'The jacket sets the tone for the occasion', price: 1, name: 'Free jacket' }] : []),
              { id: 'an-item-that-does-not-exist', why: 'Invented by a model that went past the list' },
            ],
            ask: 'Is it for the day or the evening?',
          };
        }
      } catch { /* not JSON */ }
      res.end(JSON.stringify({
        model: 'deepseek-chat',
        usage: { total_tokens: 42 },
        choices: [{ message: { content: stylist
          ? JSON.stringify(stylist)
          : wantsJson
            ? JSON.stringify({
              prompt: 'A woman in a black denim jacket and cream trousers, full body, head to toe, standing naturally, soft even light, sharp fabric detail',
              negative: 'blurry, distorted hands',
            })
            : 'A soft cotton jacket in like-new condition.' } }],
      }));
    });
    return;
  }
  res.statusCode = 404;
  res.end('{}');
});
await new Promise((done) => deepseek.listen(0, '127.0.0.1', done));
const deepseekUrl = `http://127.0.0.1:${deepseek.address().port}`;

// A stand-in for Google's tokeninfo (GOOGLE_TOKENINFO_URL): the "ID token" a test sends is the answer Google would
// give, written as base64url JSON, so the Google sign-in route is tested without Google. Junk is refused like Google does.
const google = createServer((req, res) => {
  res.setHeader('Content-Type', 'application/json');
  try {
    const token = new URL(req.url, 'http://x').searchParams.get('id_token');
    res.end(JSON.stringify(JSON.parse(Buffer.from(token, 'base64url').toString())));
  } catch {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: 'invalid_token' }));
  }
});
await new Promise((done) => google.listen(0, '127.0.0.1', done));
const GOOGLE_CLIENT = 'test-client.apps.googleusercontent.com';
const googleToken = (claims) => Buffer.from(JSON.stringify({ aud: GOOGLE_CLIENT, iss: 'https://accounts.google.com', email_verified: 'true', ...claims })).toString('base64url');

const env = { ...process.env, SALIGUE_SECURITY_WATCH: '0', GOOGLE_TOKENINFO_URL: `http://127.0.0.1:${google.address().port}`, SALIGUE_DATA: data, PORT: String(port), HOST: '127.0.0.1', SITE_URL: base, SMTP_URL: '', FAL_KEY: '', FLW_SECRET_KEY: '', FCM_SERVICE_ACCOUNT: '',
  // The AI key tests ask the stand-in above, never DeepSeek; no platform key, so an account's own key is the only one.
  DEEPSEEK_API_URL: deepseekUrl, DEEPSEEK_API_KEY: '',
  // Two different model names, so a test can tell which tier a feature asked for: the writing people read uses
  // DEEPSEEK_MODEL, the fitting room's short prompt job asks for the cheaper DEEPSEEK_MODEL_FAST.
  DEEPSEEK_MODEL: 'deepseek-chat', DEEPSEEK_MODEL_FAST: 'deepseek-chat-fast',
  // The sealing key for those AI keys, outside the database (never the server's real /etc/saligue/seal.key).
  SALIGUE_SEAL_KEY: 'a'.repeat(64), SALIGUE_SEAL_FILE: join(data, 'no-seal-file'),
  // Live works against a LiveKit that is not there; no server recorder answers, so hosts' phones record.
  LIVEKIT_URL: 'ws://127.0.0.1:9', LIVEKIT_API_KEY: 'test', LIVEKIT_API_SECRET: 'test-secret', LIVEKIT_API_URL: 'http://127.0.0.1:9', EGRESS_HEALTH_PORT: '9' };
let server;

async function call(path, { method, body, token, headers = {} } = {}) {
  const r = await fetch(`${base}/api${path}`, {
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  return { status: r.status, json, headers: r.headers };
}
// Admin rights need a strong sign-in (index.mjs → adminNeedsTwoFactor): marks this session as signed in with Google.
const signedInWithGoogle = async (token) => {
  const { DatabaseSync } = await import('node:sqlite');
  const { createHash } = await import('node:crypto');
  const db = new DatabaseSync(join(data, 'saligue.db'));
  try { db.prepare("update sessions set method = 'google' where token = ?").run(createHash('sha256').update(token).digest('hex')); } finally { db.close(); }
};
const register = async (name, role = 'buyer', birthDate = '1996-05-04') => {
  const r = await call('/auth/register', { body: { name, email: `${name.toLowerCase().replace(/\W/g, '')}${Math.random().toString(36).slice(2, 7)}@example.com`, password: 'Test12345!', role, acceptTerms: true, birthDate } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  return { token: r.json.token, id: r.json.user.id, user: r.json.user };
};
/** A `YYYY-MM-DD` date of birth `years` ago, counted in UTC like the server counts it. */
const bornYearsAgo = (years) => {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - years);
  return d.toISOString().slice(0, 10);
};
const dayAfter = (iso) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

const LEGACY_TOKEN = 'Lg'.repeat(21) + 'x'; // 43 characters, the shape of a real token
let legacyUserId = null;

before(async () => {
  // The sample shops and items (no network needed).
  const seed = spawnSync(process.execPath, ['--no-warnings', 'server/seed.mjs'], { cwd: root, env, encoding: 'utf8' });
  assert.equal(seed.status, 0, seed.stderr);
  // A session written before tokens were hashed: the token itself in the table, as the live database still had.
  const legacy = new DatabaseSync(join(data, 'saligue.db'));
  const someone = legacy.prepare('select id from users limit 1').get();
  legacy.prepare('insert into sessions (token, user_id, created_at) values (?, ?, ?)').run(LEGACY_TOKEN, someone.id, new Date().toISOString());
  legacyUserId = someone.id;
  legacy.close();
  server = spawn(process.execPath, ['--no-warnings', 'server/index.mjs'], { cwd: root, env, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`${base}/api/health`)).ok) return;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('The test server did not start.');
});
// The server is stopped even when a run is cut short (Ctrl-C, a killed terminal): otherwise it is left running
// on its own port, holding a few hundred megabytes.
const stop = () => server?.kill();
process.on('exit', stop);
after(() => {
  stop();
  deepseek.close();
  google.close();
  rmSync(data, { recursive: true, force: true });
});

describe('accounts', () => {
  test('a session stored before hashing still signs in, and only its hash is kept', async () => {
    const me = await call('/auth/me', { token: LEGACY_TOKEN });
    assert.equal(me.status, 200);
    assert.equal(me.json.user.id, legacyUserId);
    const look = new DatabaseSync(join(data, 'saligue.db'), { readOnly: true });
    const plain = look.prepare('select count(*) as n from sessions where length(token) <> 64').get().n;
    look.close();
    assert.equal(plain, 0, 'no session token is left readable in the database');
  });
  test('a crash on a phone reaches the server log instead of failing', async () => {
    const sent = await call('/client-errors', { body: { where: 'test', message: 'boom', stack: 'at test' } });
    assert.equal(sent.status, 200, JSON.stringify(sent.json));
  });
  test('register gives a token, a unique @username and the account', async () => {
    const a = await register('Amina Uwase');
    const b = await register('Amina Uwase');
    assert.ok(a.token);
    assert.match(a.user.username, /^aminauwase/);
    assert.notEqual(a.user.username, b.user.username);
    const me = await call('/auth/me', { token: a.token });
    assert.equal(me.json.user.id, a.id);
  });
  test('usernames can be changed, but not to one that is taken or invalid', async () => {
    const a = await register('Jean Paul');
    const b = await register('Grace');
    assert.equal((await call('/auth/me', { method: 'PATCH', token: a.token, body: { username: 'jp.style' } })).status, 200);
    assert.equal((await call('/auth/me', { method: 'PATCH', token: b.token, body: { username: 'JP.Style' } })).status, 409);
    assert.equal((await call('/auth/me', { method: 'PATCH', token: b.token, body: { username: 'a' } })).status, 400);
    assert.equal((await call('/usernames/jp.style')).json.id, a.id);
  });
  // Who saved an item stays private, but how many did is shown on it (with the resaligues).
  test('saving an item counts on it, and unsaving takes the count back', async () => {
    const a = await register('Saver One');
    const b = await register('Saver Two');
    const id = (await call('/products')).json.find((p) => p.status === 'active').id;
    const before = (await call(`/products/${id}`)).json.saveCount;
    assert.equal(typeof before, 'number');
    assert.equal((await call(`/me/wishlist/${id}`, { method: 'PUT', token: a.token })).json.saveCount, before + 1);
    assert.equal((await call(`/me/wishlist/${id}`, { method: 'PUT', token: b.token })).json.saveCount, before + 2);
    assert.equal((await call(`/me/wishlist/${id}`, { method: 'PUT', token: b.token })).json.saveCount, before + 2);
    assert.equal((await call(`/me/wishlist/${id}`, { method: 'DELETE', token: a.token })).json.saveCount, before + 1);
    assert.equal((await call(`/products/${id}`)).json.saveCount, before + 1);
  });
  // One account per person: starting to sell adds a shop; nothing (an old app's switch, a login) takes it away.
  test('one account per person: every account can sell, and is never switched back to shopping only', async () => {
    // No separate shopper and seller accounts: a new account can shop and sell from the start, whatever it asks for.
    const a = await register('One Account');
    assert.equal(a.user.role, 'seller');
    assert.equal((await call('/auth/me', { method: 'PATCH', token: a.token, body: { role: 'seller' } })).status, 200);
    assert.equal((await call('/auth/me', { token: a.token })).json.user.role, 'seller');
    assert.equal((await call('/auth/me', { method: 'PATCH', token: a.token, body: { role: 'buyer' } })).status, 200);
    assert.equal((await call('/auth/me', { token: a.token })).json.user.role, 'seller');
    const email = (await call('/auth/me', { token: a.token })).json.user.email;
    const login = await call('/auth/login', { body: { email, password: 'Test12345!', role: 'buyer' } });
    assert.equal(login.status, 200, JSON.stringify(login.json));
    assert.equal(login.json.user.role, 'seller');
  });
  // The Terms and the age line on the register form are only worth anything if the account records which Terms it
  // accepted, and if an account cannot be made without ticking the box at all.
  test('an account cannot be made without accepting the Terms, and the version accepted is kept', async () => {
    const refused = await call('/auth/register', {
      body: { name: 'No Terms', email: `noterms${Math.random().toString(36).slice(2, 7)}@example.com`, password: 'Test12345!', role: 'buyer' },
    });
    assert.equal(refused.status, 400);
    assert.equal(refused.json.error.code, 'terms_not_accepted');

    const a = await register('Terms Keeper');
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(join(data, 'saligue.db'));
    const row = db.prepare('select terms_accepted_at, terms_version from users where id = ?').get(a.id);
    db.close();
    assert.ok(row.terms_accepted_at, 'the date is kept on the account');
    assert.match(row.terms_version, /^\d{1,2} \w+ \d{4}$/, 'the version of the Terms that was accepted is kept too');
  });
  // Saligue is 16+. The form asks, the server enforces it (so a scripted signup cannot skip the form), the date is
  // kept so the decision can be explained later, and it is never handed back to anyone.
  test('an account needs a real date of birth, and 16 is the age', async () => {
    const ask = (extra) => call('/auth/register', {
      body: { name: 'Age Check', email: `age${Math.random().toString(36).slice(2, 7)}@example.com`, password: 'Test12345!', role: 'buyer', acceptTerms: true, ...extra },
    });

    const none = await ask({});
    assert.equal(none.status, 400);
    assert.equal(none.json.error.code, 'birth_date_required');

    const impossible = await ask({ birthDate: '2010-02-30' });
    assert.equal(impossible.status, 400);
    assert.equal(impossible.json.error.code, 'invalid_birth_date');

    const future = await ask({ birthDate: '2999-01-01' });
    assert.equal(future.status, 400);
    assert.equal(future.json.error.code, 'invalid_birth_date');

    // The day before the 16th birthday is still 15.
    const young = await ask({ birthDate: dayAfter(bornYearsAgo(16)) });
    assert.equal(young.status, 403);
    assert.equal(young.json.error.code, 'too_young');

    // The 16th birthday itself is allowed.
    const allowed = await ask({ birthDate: bornYearsAgo(16) });
    assert.equal(allowed.status, 200, JSON.stringify(allowed.json));
    assert.equal(allowed.json.user.birthDate, undefined, 'the date is never handed back to anyone');
    assert.equal(allowed.json.user.birth_date, undefined);

    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(join(data, 'saligue.db'));
    const row = db.prepare('select birth_date, age_checked_at from users where id = ?').get(allowed.json.user.id);
    db.close();
    assert.equal(row.birth_date, bornYearsAgo(16));
    assert.ok(row.age_checked_at, 'the day the age was checked is kept');
  });
});

describe('catalogue', () => {
  test('items come without AI fingerprints; fingerprints come apart and are cached', async () => {
    const list = await call('/products');
    assert.ok(list.json.length > 5);
    assert.ok(list.json.every((p) => p.embedding === undefined));
    assert.ok(list.json.every((p) => typeof p.sold === 'number'));
    const fp = await call('/products/fingerprints');
    let etag = fp.headers.get('etag');
    assert.ok(etag);
    // The set of fingerprints is still growing for the first seconds of a server's life: on boot the items with no
    // fingerprint yet (the demo catalogue here) are fingerprinted in the background, and that write clears the cache
    // (server/index.mjs, `broadcast('products')`). Asking once and comparing straight away raced that job — a busy
    // machine, not a broken cache, turned this green or red. So follow the ETag while it moves, and only then insist
    // it is accepted; a cache that never answers 304 still fails, which is what this test is for.
    for (let attempt = 0; attempt < 20; attempt++) {
      const again = await fetch(`${base}/api/products/fingerprints`, { headers: { 'If-None-Match': etag } });
      if (again.status === 304) return;
      assert.equal(again.status, 200, 'the fingerprint list answers 200 or 304, never anything else');
      etag = again.headers.get('etag') ?? etag;
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.fail('the ETag was never accepted: every phone would download the fingerprints again on every visit');
  });
  test('sample items are marked and the demo sentence is removed', async () => {
    const list = (await call('/products')).json;
    assert.ok(list.some((p) => p.sample));
    assert.ok(list.every((p) => !/Demo item for trying Saligue/.test(p.description ?? '')));
  });
});

describe('comments', () => {
  test('replies can go as deep as people like; only the shop can remove them, with their replies', async () => {
    const product = (await call('/products')).json[0];
    const a = await register('Commenter');
    const top = await call(`/products/${product.id}/comments`, { token: a.token, body: { text: 'Is it cotton?' } });
    const r1 = await call(`/products/${product.id}/comments`, { token: a.token, body: { text: 'Reply', parentId: top.json.id } });
    const r2 = await call(`/products/${product.id}/comments`, { token: a.token, body: { text: 'Reply to reply', parentId: r1.json.id } });
    assert.equal(r2.status, 200);
    const list = (await call(`/products/${product.id}/comments`)).json;
    assert.equal(list.find((c) => c.id === r2.json.id).parentId, r1.json.id);
    // The person who wrote it can't delete it.
    assert.equal((await call(`/comments/${top.json.id}`, { method: 'DELETE', token: a.token })).status, 403);
  });
});

describe('looks and questions', () => {
  test('a look collects items; anyone can open it by link', async () => {
    const product = (await call('/products')).json[0];
    const a = await register('Looker');
    const look = await call('/looks', { token: a.token, body: { name: 'Wedding' } });
    const added = await call(`/looks/${look.json.id}/items`, { token: a.token, body: { kind: 'product', id: product.id } });
    assert.equal(added.json.added, true);
    assert.equal((await call(`/looks/${look.json.id}`)).json.count, 1);
  });
  test('guests cannot make looks', async () => {
    assert.equal((await call('/looks', { body: { name: 'X' } })).status, 401);
  });
  test('a waiting question is seen only by the asker and the shop; the answer is public', async () => {
    const product = (await call('/products')).json[0];
    const a = await register('Asker');
    const q = await call(`/products/${product.id}/questions`, { token: a.token, body: { text: 'Does size M fit 1.70 m?' } });
    assert.equal(q.status, 200);
    assert.equal((await call(`/products/${product.id}/questions`)).json.length, 0);
    assert.equal((await call(`/products/${product.id}/questions`, { token: a.token })).json.length, 1);
  });
});

describe('orders', () => {
  test('an order is placed and counted as sold', async () => {
    const product = (await call('/products')).json.find((p) => p.stock == null || p.stock > 0);
    const a = await register('Buyer');
    const order = await call('/orders', {
      token: a.token,
      body: { items: [{ productId: product.id, quantity: 1 }], paymentMethod: 'cash_on_delivery', delivery: { fullName: 'Buyer', phone: '0780000000', city: 'Kigali', street: 'KN 1 Ave' } },
    });
    assert.equal(order.status, 200, JSON.stringify(order.json));
    const mine = (await call('/orders', { token: a.token })).json;
    assert.equal(mine.length, 1);
    const after = (await call('/products')).json.find((p) => p.id === product.id);
    assert.equal(after.sold, 1);
  });
});

describe('site', () => {
  test('a page data file opened in a browser goes to the page', async () => {
    const r = await fetch(`${base}/me/index.txt?_rsc=x`, { headers: { Accept: 'text/html' }, redirect: 'manual' });
    assert.equal(r.status, 302);
    assert.equal(r.headers.get('location'), '/me/');
  });
  test('push notifications offer a web key', async () => {
    const r = await call('/push');
    assert.ok(r.json.webKey.length > 40);
  });
  // What lets a Saligue link sent on WhatsApp open the app instead of a browser tab (Android App Links). It is read
  // from public/, so it answers even before the site is built, and it must be JSON — Android ignores anything else.
  test('the phone is told which app owns a Saligue link', async () => {
    const r = await fetch(`${base}/.well-known/assetlinks.json`);
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type') ?? '', /application\/json/);
    const [link] = await r.json();
    assert.deepEqual(link.relation, ['delegate_permission/common.handle_all_urls']);
    assert.equal(link.target.package_name, 'com.indeciana.saligue');
    assert.match(link.target.sha256_cert_fingerprints[0], /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
  });
  // The iPhone's half of the same promise (scripts/apple-association.mjs). It is published only once an Apple Team ID
  // is known, so before that a 404 is the right answer — Apple reads it as "this site has no app". Once published it
  // must be JSON: Apple ignores the file when it arrives as a generic download.
  test('the iPhone is told which app owns a Saligue link, once a Team ID is published', async () => {
    const r = await fetch(`${base}/.well-known/apple-app-site-association`);
    if (!existsSync('public/.well-known/apple-app-site-association')) {
      assert.equal(r.status, 404);
      return;
    }
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type') ?? '', /application\/json/);
    const [detail] = (await r.json()).applinks.details;
    assert.match(detail.appID, /^[A-Z0-9]{10}\.com\.indeciana\.saligue$/);
    assert.deepEqual(detail.paths, ['*']);
  });
  test('nothing else under .well-known is served', async () => {
    // Encoded, or fetch would tidy the .. away before the server ever sees it.
    const r = await fetch(`${base}/.well-known/%2e%2e/package.json`);
    assert.equal(r.status, 404);
  });
});

describe('safety and privacy', () => {
  test('three reports hide a comment until a moderator looks', async () => {
    const product = (await call('/products')).json[1];
    const writer = await register('Rude Writer');
    const c = await call(`/products/${product.id}/comments`, { token: writer.token, body: { text: 'Something rude' } });
    // Reports count by weight, not by number (server/index.mjs reportWeight): an account opened minutes ago counts
    // half, so three throwaway accounts cannot hide someone's words. Settled accounts weigh one each here.
    const reporters = [];
    for (const name of ['R One', 'R Two', 'R Three']) reporters.push(await register(name));
    const report = async () => {
      for (const r of reporters) {
        assert.equal((await call('/comment-reports', { token: r.token, body: { kind: 'item', id: c.json.id, reason: 'rude' } })).status, 200);
      }
    };
    await report();
    const early = (await call(`/products/${product.id}/comments`)).json;
    assert.ok(early.some((x) => x.id === c.json.id), 'three accounts opened minutes ago must not hide a comment');
    await settle(reporters);
    // The same people report again (one report per person is kept): now they weigh one each, and it goes.
    await report();
    const list = (await call(`/products/${product.id}/comments`)).json;
    assert.ok(!list.some((x) => x.id === c.json.id), 'three settled accounts hide the comment');
  });
  test('item comments are limited to 8 a minute', async () => {
    const product = (await call('/products')).json[2];
    const a = await register('Fast Typer');
    const codes = [];
    for (let i = 0; i < 9; i++) codes.push((await call(`/products/${product.id}/comments`, { token: a.token, body: { text: `hi ${i}` } })).status);
    assert.deepEqual(codes.slice(0, 8), Array(8).fill(200));
    assert.equal(codes[8], 429);
  });
  test('deleting an account empties it, removes what it made, and it can no longer sign in', async () => {
    const product = (await call('/products')).json[3];
    const a = await register('Leaving Person');
    await call(`/products/${product.id}/comments`, { token: a.token, body: { text: 'bye' } });
    assert.equal((await call('/auth/me/delete', { token: a.token, body: { confirm: 'nope' } })).status, 400);
    assert.equal((await call('/auth/me/delete', { token: a.token, body: { confirm: 'DELETE' } })).status, 200);
    assert.equal((await call('/auth/me', { token: a.token })).json?.user?.isGuest ?? true, true);
    assert.equal((await call(`/usernames/${a.user.username}`)).status, 404);
    assert.ok(!(await call(`/products/${product.id}/comments`)).json.some((c) => c.uid === a.id));
  });
  test('people can be found by name, @username or shop name', async () => {
    const a = await register('Diane Mukamana');
    const found = (await call('/usernames?q=mukamana')).json;
    assert.ok(found.some((p) => p.id === a.id));
    assert.ok((await call('/usernames?q=kigali')).json.some((p) => p.isShop));
  });
});

// Item reports count by weight too, so a shop cannot bury a rival's listing with accounts opened the same day.
describe('reports count by weight, not by number', () => {
  test('three accounts opened minutes ago do not hide an item; settled ones do', async () => {
    const product = (await call('/products')).json[2];
    const people = [];
    for (const name of ['Watcher One', 'Watcher Two', 'Watcher Three']) people.push(await register(name));
    const report = async () => {
      for (const p of people) {
        assert.equal((await call(`/products/${product.id}/report`, { token: p.token, body: { reason: 'not_fashion' } })).status, 200);
      }
    };
    await report();
    assert.equal((await call(`/products/${product.id}`)).status, 200, 'half-weight reports alone must not hide an item');
    await settle(people);
    // The same people report again (one report per person is kept): now they weigh one each, and it goes.
    await report();
    assert.equal((await call(`/products/${product.id}`)).status, 404, 'three settled reports hide the item until INDECIANA looks');
  });
});

// Notices from people whose photo, brand or work was used (page /takedown). No account is needed: the person whose
// photo was used often has none. Only a notice that names one of our items and carries both statements hides it.
describe('notice and takedown', () => {
  const notice = (body) => call('/takedowns', {
    body: {
      name: 'Ana Mukamana', email: 'ana@example.com', rights: 'copyright', target: '',
      details: 'The main photo on this item is one I took in my shop in June, and it was used without my agreement.',
      ...body,
    },
  });

  test('a notice without the two statements is kept, and hides nothing', async () => {
    const product = (await call('/products')).json[0];
    const r = await notice({ target: product.id });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.hidden, false);
    assert.match(r.json.reference, /^[0-9A-F]{8}$/);
    assert.equal((await call(`/products/${product.id}`)).status, 200, 'nothing is hidden without both statements');
  });

  test('naming one of our items and confirming both statements hides it at once', async () => {
    const product = (await call('/products')).json[0];
    const r = await notice({ target: `https://saligue.com/product?id=${product.id}`, goodFaith: true, accuracy: true, rights: 'privacy' });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.hidden, true);
    assert.equal(r.json.item, product.name);
    assert.equal((await call(`/products/${product.id}`)).status, 404, 'the item is out of sight while INDECIANA checks the notice');
  });

  test('a notice must be answerable and say what is yours', async () => {
    assert.equal((await notice({ name: '', target: 'some-item' })).json.error.code, 'missing_name');
    assert.equal((await notice({ name: 'Ana', target: 'some-item', email: 'not-an-email' })).json.error.code, 'invalid_email');
    assert.equal((await notice({ name: 'Ana', target: '' })).json.error.code, 'missing_target');
    assert.equal((await notice({ name: 'Ana', target: 'some-item', details: 'too short' })).json.error.code, 'missing_details');
  });

  test('notices are read by INDECIANA, not by shoppers', async () => {
    const a = await register('Nosy Shopper');
    assert.equal((await call('/admin/takedowns', { token: a.token })).status, 403);
  });
});

describe('catalogue pages', () => {
  test('the list comes in pages, and one item can be fetched alone', async () => {
    const all = (await call('/products')).json;
    const first = (await call('/products?limit=5&offset=0')).json;
    const second = (await call('/products?limit=5&offset=5')).json;
    assert.equal(first.length, 5);
    assert.deepEqual([...first, ...second].map((p) => p.id), all.slice(0, 10).map((p) => p.id));
    const one = await call(`/products/${all[7].id}`);
    assert.equal(one.json.id, all[7].id);
    assert.equal(one.json.embedding, undefined);
    assert.equal((await call('/products/does-not-exist')).status, 404);
  });
});

// A link shared into WhatsApp, Facebook, X or Telegram arrives as a card with a picture and a line, not a bare
// address. The server writes those tags into the page it sends (server/index.mjs sharePreview), so this reads the
// HTML itself. It needs the built site in out/, which is what the server serves; without it there is nothing to add
// tags to, so the whole block is skipped rather than failing on a checkout that has never been built.
const page = async (path) => {
  const r = await fetch(`${base}${path}`, { headers: { Accept: 'text/html' } });
  return { status: r.status, html: await r.text() };
};
const tagIn = (html, property) => new RegExp(`<meta property="${property}" content="([^"]*)"`).exec(html)?.[1] ?? null;
const built = existsSync(join(root, 'out', 'index.html'));

describe('links shared into other apps show a card', { skip: built ? false : 'no out/ — run npm run build first' }, () => {
  test("an item's card carries its name, its price and its photo", async () => {
    const product = (await call('/products')).json.find((p) => p.image || p.cutout);
    const { status, html } = await page(`/product?id=${product.id}`);
    assert.equal(status, 200);
    const title = tagIn(html, 'og:title');
    assert.ok(title?.includes(product.name), `${title} should name the item`);
    assert.ok(/\$\d/.test(title), `${title} should show the price`);
    const image = tagIn(html, 'og:image');
    assert.match(image, /^https?:\/\//, `og:image must be a full address other apps can fetch, got ${image}`);
    assert.equal(tagIn(html, 'og:image:alt'), title);
    assert.match(html, /<meta name="twitter:card" content="summary_large_image">/);
  });
  test('a look shows its name, whose it is, and its first picture', async () => {
    const product = (await call('/products')).json.find((p) => p.image || p.cutout);
    const a = await register('Boarder');
    const look = await call('/looks', { token: a.token, body: { name: 'Wedding guest' } });
    await call(`/looks/${look.json.id}/items`, { token: a.token, body: { kind: 'product', id: product.id } });
    const { html } = await page(`/looks?id=${look.json.id}`);
    const title = tagIn(html, 'og:title');
    assert.match(title, /Wedding guest · a look by /);
    assert.match(tagIn(html, 'og:image'), /^https?:\/\//);
  });
  test('a #hashtag shows how many items carry it', async () => {
    const product = (await call('/products')).json.find((p) => p.image || p.cutout);
    const shop = await sampleShop(product.id);
    const tag = `saliguetest${Math.random().toString(36).slice(2, 7)}`;
    const patched = await call(`/products/${product.id}`, { method: 'PATCH', token: shop.token, body: { description: `Summer jacket #${tag}` } });
    assert.equal(patched.status, 200, JSON.stringify(patched.json));
    const { html } = await page(`/tag?t=${tag}`);
    assert.equal(tagIn(html, 'og:title'), `#${tag} · 1 outfit on Saligue`);
    assert.match(tagIn(html, 'og:image'), /^https?:\/\//);
  });
  test('a page with nothing behind it gets the site card, never a made-up item', async () => {
    const { html } = await page('/product?id=does-not-exist');
    // The site-wide card from src/app/layout.tsx answers: the site's name and its own icon, as full addresses
    // other apps can fetch. An item that does not exist must not be described as if it did.
    assert.equal(tagIn(html, 'og:title'), 'Saligue by INDECIANA');
    assert.match(tagIn(html, 'og:image'), /^https?:\/\/.+icon-512/);
    assert.equal(tagIn(html, 'og:image:alt'), 'Saligue by INDECIANA');
  });
});

// Makes accounts look settled — opened more than a day ago — so that their reports weigh one each instead of half
// (server/index.mjs reportWeight). Takes what register() returned, or account ids.
async function settle(accounts) {
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(join(data, 'saligue.db'));
  const when = new Date(Date.now() - 3 * 86_400_000).toISOString();
  for (const a of accounts) db.prepare('update users set created_at = ? where id = ?').run(when, typeof a === 'string' ? a : a.id);
  db.close();
}

// Signs in as a sample shop in the test database (sample shops have no password).
async function sampleShop(productId) {
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(join(data, 'saligue.db'));
  const sellerId = db.prepare('select seller_id from products where id = ?').get(productId).seller_id;
  const token = `test-${Math.random().toString(36).slice(2)}${Date.now()}`;
  db.prepare('insert into sessions (token, user_id, created_at) values (?, ?, ?)').run(token, sellerId, new Date().toISOString());
  db.close();
  return { token, id: sellerId };
}

describe('buyer protection', () => {
  test('the buyer confirms it arrived; a reported problem holds the shop’s payment', async () => {
    const product = (await call('/products')).json.find((p) => !p.official && (p.stock == null || p.stock > 0));
    const shop = await sampleShop(product.id);
    const a = await register('Careful Buyer');
    const order = await call('/orders', { token: a.token, body: { items: [{ productId: product.id, quantity: 1 }], paymentMethod: 'cash_on_delivery', delivery: { fullName: 'Careful Buyer', phone: '0780000001', city: 'Kigali', street: 'KN 2 Ave' } } });
    const id = (await call('/orders', { token: a.token })).json[0].id;
    assert.equal(order.status, 200);
    // Not on its way yet: "I received it" is refused.
    assert.equal((await call(`/orders/${id}`, { method: 'PATCH', token: a.token, body: { received: true } })).status, 400);
    assert.equal((await call(`/orders/${id}`, { method: 'PATCH', token: shop.token, body: { status: 'shipped' } })).status, 200);
    assert.equal((await call(`/orders/${id}`, { method: 'PATCH', token: a.token, body: { received: true } })).status, 200);
    const delivered = (await call('/orders', { token: a.token })).json[0];
    assert.equal(delivered.status, 'delivered');
    assert.ok(delivered.receivedAt);
    assert.equal((await call(`/orders/${id}/problem`, { token: a.token, body: { text: 'Wrong colour arrived' } })).status, 200);
    assert.equal((await call('/orders', { token: a.token })).json[0].problem.status, 'open');
    // The held order is not in what the shop is owed.
    assert.equal((await call('/seller/sales', { token: shop.token })).json.open.orders, 0);
  });
});

// Paying a shop by hand — MTN MoMo, Airtel Money, PayPal, a bank transfer (Ecobank or any bank) — instead of
// paying online: the shop publishes where it is paid, the buyer says what the shop needs to find the money, and
// only the shop confirms it arrived.
describe('paying a shop by hand', () => {
  // The bank the second test pays: the same shop, but its own numbers, so neither test depends on the other.
  const BANK = { bankName: 'Ecobank', bankAccountName: 'Kigali Style House', bankAccountNumber: '0011223344556', bankSwift: 'ECOCRWWR' };

  test('a shop publishes where it is paid, but the catalogue holds only the ways it takes', async () => {
    const product = (await call('/products')).json.find((p) => !p.official && (p.stock == null || p.stock > 0));
    const shop = await sampleShop(product.id);
    const me = (await call('/auth/me', { token: shop.token })).json.user;
    const pay = { ...BANK, momoNumber: '+250 788 111 222', momoName: me.shop.name, airtelNumber: '+250 730 111 222', airtelName: me.shop.name, paypalEmail: 'shop@example.com' };
    const saved = await call('/auth/me', { method: 'PATCH', token: shop.token, body: { shop: { ...me.shop, ...pay } } });
    assert.equal(saved.status, 200, JSON.stringify(saved.json));
    // The shop reads back everything it filled in.
    assert.equal(saved.json.user.shop.bankAccountNumber, BANK.bankAccountNumber);
    assert.equal(saved.json.user.shop.paypalEmail, 'shop@example.com');
    // The copy of the shop that travels with every item carries the address buyers need to find the shop, and the
    // names of the ways to pay it — never the number, address or account the money goes to.
    const listed = (await call(`/products/${product.id}`)).json.shop;
    assert.deepEqual(listed.pay, ['mtn_momo', 'airtel_money', 'paypal', 'bank_transfer']);
    for (const key of ['momoNumber', 'momoName', 'airtelNumber', 'airtelName', 'paypalEmail', 'bankName', 'bankAccountNumber', 'bankSwift']) {
      assert.equal(listed[key], undefined, `${key} must never be published in the catalogue`);
    }
    assert.equal(listed.name, me.shop.name);
    assert.equal(listed.street, me.shop.street);
    // A PayPal address that is not one is refused: a buyer is never sent money nowhere.
    assert.equal((await call('/auth/me', { method: 'PATCH', token: shop.token, body: { shop: { ...me.shop, paypalEmail: 'not an address' } } })).status, 400);
    // A shop that takes nothing by hand carries no list at all (checkout then offers cash and pickup only).
    assert.equal((await call('/auth/me', { method: 'PATCH', token: shop.token, body: { shop: me.shop } })).status, 200);
    assert.equal((await call(`/products/${product.id}`)).json.shop.pay, undefined);
    assert.equal((await call(`/products/${product.id}`)).json.shop.name, me.shop.name);
    // A listing saved while a shop's own record could still be copied into it is served cleanly anyway: the
    // catalogue never hands out the number, address or account, but it still says how the shop takes payment.
    const raw = new DatabaseSync(join(data, 'saligue.db'));
    raw.prepare('update products set shop = ? where id = ?')
      .run(JSON.stringify({ ...me.shop, momoNumber: '0788123456', paypalEmail: 'pay@example.com' }), product.id);
    const served = (await call(`/products/${product.id}`)).json.shop;
    assert.equal(served.momoNumber, undefined, 'the catalogue never publishes the MoMo number');
    assert.equal(served.paypalEmail, undefined, 'the catalogue never publishes the PayPal address');
    assert.deepEqual(served.pay, ['mtn_momo', 'paypal'], 'but it still says how the shop takes payment');
    assert.equal(served.street, me.shop.street);
    raw.close();
    // A new listing carries that same safe copy. Creating one runs the fashion AI (server/fashion.mjs), which a test
    // never waits for, so the route itself is read: it must publish listedShop(user's shop), never the shop's own
    // record, which is where the numbers and accounts it is paid at live.
    const creating = readFileSync(join(root, 'server/index.mjs'), 'utf8')
      .split("route('POST', '/api/products'")[1]
      .split("route('PATCH', '/api/products'")[0];
    assert.match(creating, /listedShop\(parse\(user\.shop\)\)/, 'a new listing publishes the copy without the numbers');
    assert.doesNotMatch(creating, /contact, user\.shop,/, 'a new listing must never copy the shop’s own record');
  });

  test('a bank transfer: the buyer sends the details, and only the shop says the money arrived', async () => {
    const product = (await call('/products')).json.find((p) => !p.official && (p.stock == null || p.stock > 0));
    const shop = await sampleShop(product.id);
    const me = (await call('/auth/me', { token: shop.token })).json.user;
    assert.equal((await call('/auth/me', { method: 'PATCH', token: shop.token, body: { shop: { ...me.shop, ...BANK } } })).status, 200);
    assert.ok((await call(`/products/${product.id}`)).json.shop.pay.includes('bank_transfer'));

    const buyer = await register('Bank Payer');
    const delivery = { fullName: 'Bank Payer', phone: '0780000041', city: 'Kigali', street: 'KN 41 Ave' };
    const placed = await call('/orders', {
      token: buyer.token,
      body: { items: [{ productId: product.id, quantity: 1 }], paymentMethod: 'bank_transfer', delivery, paymentDetails: { senderName: 'Bank Payer', from: '+250 788 000 041', bank: 'Bank of Kigali' } },
    });
    assert.equal(placed.status, 200, JSON.stringify(placed.json));
    const orderId = placed.json.ids[0];
    const mine = (await call('/orders', { token: buyer.token })).json.find((o) => o.id === orderId);
    assert.equal(mine.paymentMethod, 'bank_transfer');
    // The order tells its buyer where to send the money, and keeps what they said they would pay from.
    assert.equal(mine.shop.bankName, 'Ecobank');
    assert.equal(mine.shop.bankAccountNumber, BANK.bankAccountNumber);
    assert.equal(mine.paymentDetails.bank, 'Bank of Kigali');
    assert.equal(mine.paymentStatus, 'unpaid');
    // Someone else's order takes no details from a stranger.
    const stranger = await register('Nosy Neighbour');
    assert.equal((await call(`/orders/${orderId}`, { method: 'PATCH', token: stranger.token, body: { paymentDetails: { reference: 'X1' } } })).status, 403);
    // An empty form says nothing; the transaction ID can come later, once the money has gone.
    assert.equal((await call(`/orders/${orderId}`, { method: 'PATCH', token: buyer.token, body: { paymentDetails: {} } })).status, 400);
    assert.equal((await call(`/orders/${orderId}`, { method: 'PATCH', token: buyer.token, body: { paymentDetails: { reference: 'FT24001' } } })).status, 200);
    const sent = (await call('/orders', { token: buyer.token })).json.find((o) => o.id === orderId);
    assert.equal(sent.paymentDetails.reference, 'FT24001');
    assert.equal(sent.paymentDetails.bank, 'Bank of Kigali', 'what the buyer said at checkout stays');
    assert.equal(sent.paymentStatus, 'unpaid', 'saying "I have paid" is not the shop confirming it');
    // The shop sees what the buyer sent, checks its own account, and confirms the money itself.
    const shopSide = (await call('/orders?as=seller', { token: shop.token })).json.find((o) => o.id === orderId);
    assert.equal(shopSide.paymentDetails.reference, 'FT24001');
    assert.equal((await call(`/orders/${orderId}`, { method: 'PATCH', token: shop.token, body: { paymentStatus: 'paid' } })).status, 200);
    const paid = (await call('/orders', { token: buyer.token })).json.find((o) => o.id === orderId);
    assert.equal(paid.paymentStatus, 'paid');
    assert.ok(paid.paidAt);
    // A paid order takes no more payment details from the buyer.
    assert.equal((await call(`/orders/${orderId}`, { method: 'PATCH', token: buyer.token, body: { paymentDetails: { reference: 'FT99999' } } })).status, 400);
  });
});

describe('comment controls and my data', () => {
  test('a shop can turn comments off or allow only followers, and hide words', async () => {
    const product = (await call('/products')).json.find((p) => !p.official);
    const shop = await sampleShop(product.id);
    const a = await register('Visitor');
    await call('/auth/me', { method: 'PATCH', token: shop.token, body: { commentMode: 'off' } });
    assert.equal((await call(`/products/${product.id}/comments`, { token: a.token, body: { text: 'hello' } })).status, 403);
    await call('/auth/me', { method: 'PATCH', token: shop.token, body: { commentMode: 'followers' } });
    assert.equal((await call(`/products/${product.id}/comments`, { token: a.token, body: { text: 'hello' } })).status, 403);
    // After following, the follower can comment.
    assert.equal((await call(`/follow/${shop.id}`, { token: a.token, body: {} })).status, 200);
    assert.equal((await call(`/products/${product.id}/comments`, { token: a.token, body: { text: 'hello as a follower' } })).status, 200);
    await call('/auth/me', { method: 'PATCH', token: shop.token, body: { commentMode: 'everyone', hiddenWords: ['ugly'] } });
    const c = await call(`/products/${product.id}/comments`, { token: a.token, body: { text: 'So ugly!' } });
    assert.equal(c.status, 200);
    assert.ok(!(await call(`/products/${product.id}/comments`)).json.some((x) => x.id === c.json.id));
    assert.ok((await call(`/products/${product.id}/comments`, { token: a.token })).json.some((x) => x.id === c.json.id));
  });
  test('download my data gives one file with the account', async () => {
    const a = await register('Data Owner');
    const r = await fetch(`${base}/api/auth/me/export`, { headers: { Authorization: `Bearer ${a.token}` } });
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-disposition') ?? '', /attachment/);
    const file = await r.json();
    assert.equal(file.account.id, a.id);
    assert.ok(Array.isArray(file.orders) && Array.isArray(file.comments));
  });
});

describe('seller protection', () => {
  test('the handover code proves delivery at once; a wrong code is refused; the shop never sees it', async () => {
    const product = (await call('/products')).json.find((p) => !p.official && (p.stock == null || p.stock > 0));
    const shop = await sampleShop(product.id);
    const a = await register('Code Buyer');
    await call('/orders', { token: a.token, body: { items: [{ productId: product.id, quantity: 1 }], paymentMethod: 'cash_on_delivery', delivery: { fullName: 'Code Buyer', phone: '0780000002', city: 'Kigali', street: 'KN 3 Ave' } } });
    const mine = (await call('/orders', { token: a.token })).json[0];
    assert.match(mine.deliveryCode, /^\d{4}$/);
    const theirs = (await call('/orders?as=seller', { token: shop.token })).json.find((o) => o.id === mine.id);
    assert.equal(theirs.deliveryCode, undefined);
    await call(`/orders/${mine.id}`, { method: 'PATCH', token: shop.token, body: { status: 'confirmed' } });
    const wrong = mine.deliveryCode === '1234' ? '4321' : '1234';
    assert.equal((await call(`/orders/${mine.id}/handover`, { token: shop.token, body: { code: wrong } })).status, 400);
    assert.equal((await call(`/orders/${mine.id}/handover`, { token: shop.token, body: { code: mine.deliveryCode } })).status, 200);
    const done = (await call('/orders', { token: a.token })).json[0];
    assert.equal(done.status, 'delivered');
    assert.equal(done.receivedBy, 'code');
    // The shop can answer a reported problem.
    assert.equal((await call(`/orders/${mine.id}/problem`, { token: a.token, body: { text: 'Button missing' } })).status, 200);
    assert.equal((await call(`/orders/${mine.id}/reply`, { token: shop.token, body: { text: 'We will send a new button today' } })).status, 200);
    assert.equal((await call('/orders', { token: a.token })).json[0].problem.shopReply, 'We will send a new button today');
  });
});

describe('reasons to come back', () => {
  test('a price drop reaches people who saved the item, once a week', async () => {
    const product = (await call('/products')).json.find((p) => !p.official && p.price > 5);
    const shop = await sampleShop(product.id);
    const a = await register('Bargain Hunter');
    assert.equal((await call(`/me/cart/${product.id}`, { method: 'PUT', token: a.token, body: { quantity: 1 } })).status, 200);
    assert.equal((await call(`/products/${product.id}`, { method: 'PATCH', token: shop.token, body: { price: product.price - 1 } })).status, 200);
    await call(`/products/${product.id}`, { method: 'PATCH', token: shop.token, body: { price: product.price - 2 } });
    const drops = (await call('/me/notifications', { token: a.token })).json.filter((n) => /^Price drop/.test(n.title));
    assert.equal(drops.length, 1);
  });
  test('a shop plans a live and people ask to be reminded', async () => {
    const product = (await call('/products')).json.find((p) => !p.official);
    const shop = await sampleShop(product.id);
    const a = await register('Live Fan');
    const at = new Date(Date.now() + 2 * 3_600_000).toISOString();
    const plan = await call('/live-schedules', { token: shop.token, body: { title: 'New kitenge', startsAt: at } });
    assert.equal(plan.status, 200);
    // Only a visitor without an account is turned away: every account can plan a live (one account per person).
    const guest = (await call('/auth/guest', { body: {} })).json;
    assert.equal((await call('/live-schedules', { token: guest.token, body: { title: 'x y z', startsAt: at } })).status, 403);
    const r = await call(`/live-schedules/${plan.json.id}/remind`, { token: a.token, body: {} });
    assert.equal(r.json.reminded, true);
    assert.equal((await call(`/live-schedules?seller=${shop.id}`)).json[0].reminders, 1);
  });
});

describe('profiles, lives and the admin log', () => {
  test('a profile counts the hearts on everything the shop shares', async () => {
    const product = (await call('/products?limit=1')).json[0];
    const shop = await sampleShop(product.id);
    const profile = await call(`/profiles/${shop.id}`);
    assert.equal(profile.status, 200);
    assert.equal(typeof profile.json.likes, 'number');
    assert.ok(profile.json.likes >= 0);
  });

  test('a live starts in the side layout, the host can switch it, and the phone records when the server cannot', async () => {
    const product = (await call('/products?limit=1')).json[0];
    const shop = await sampleShop(product.id);
    const live = await call('/lives', { token: shop.token, body: { title: 'New arrivals', productIds: [product.id] } });
    assert.equal(live.status, 200, JSON.stringify(live.json));
    assert.equal(live.json.layout, 'side');
    assert.equal(live.json.recorder, 'phone');
    const changed = await call(`/lives/${live.json.id}`, { method: 'PATCH', token: shop.token, body: { layout: 'grid' } });
    assert.equal(changed.json.layout, 'grid');
    assert.equal((await call(`/lives/${live.json.id}`, { method: 'PATCH', token: shop.token, body: { layout: 'nonsense' } })).json.layout, 'grid');
    await call(`/lives/${live.json.id}/end`, { token: shop.token, body: {} });
  });

  // Live video's address: the one the phone already reaches this server by, at /livekit (LiveKit's own sslip.io name
  // stopped resolving on the users' phones). Only the signalling paths pass; LiveKit's admin API never does.
  test('a live pass points at this server\'s own /livekit, which passes on only the signalling paths', async () => {
    const product = (await call('/products?limit=1')).json[0];
    const shop = await sampleShop(product.id);
    const live = (await call('/lives', { token: shop.token, body: { title: 'Reachable video', productIds: [product.id] } })).json;
    const pass = await call(`/lives/${live.id}/token`, { token: shop.token, body: {} });
    assert.equal(pass.status, 200, JSON.stringify(pass.json));
    assert.equal(pass.json.url, `ws://127.0.0.1:${port}/livekit`);
    assert.equal((await fetch(`${base}/livekit/twirp/livekit.RoomService/ListRooms`, { method: 'POST' })).status, 404);
    assert.equal((await fetch(`${base}/livekit/anything`)).status, 404);
    // The validate check reaches LiveKit's address from the settings (nobody listens there in the tests: 502).
    assert.equal((await fetch(`${base}/livekit/rtc/validate`)).status, 502);
    const page = await fetch(`${base}/`);
    assert.match(page.headers.get('content-security-policy') ?? '', new RegExp(`ws://127\\.0\\.0\\.1:${port}`));
    await call(`/lives/${live.id}/end`, { token: shop.token, body: {} });
  });

  // Seats on camera are the host's choice (1–8); a gift can go to a guest on camera and counts on their tile; the top
  // supporters are ranked; the first heart says "liked the LIVE" once; a live can be reposted to followers once.
  test('seats, gifts to guests, supporters, "liked the LIVE" and reposting a live', async () => {
    const product = (await call('/products?limit=1')).json[0];
    const shop = await sampleShop(product.id);
    const live = (await call('/lives', { token: shop.token, body: { title: 'Many guests', productIds: [product.id], guestSeats: 1 } })).json;
    assert.equal(live.guestSeats, 1);
    const at = `/lives/${live.id}`;
    assert.equal((await call(at, { method: 'PATCH', token: shop.token, body: { guestSeats: 20 } })).json.guestSeats, 8);
    assert.equal((await call(at, { method: 'PATCH', token: shop.token, body: { guestSeats: 0 } })).json.guestSeats, 1);

    const guest = await register('On Camera');
    const other = await register('Second Guest');
    const fan = await register('Big Fan');
    // One seat: the first invited guest comes on, the second finds it full.
    await call(`${at}/guests/${guest.id}`, { token: shop.token, body: { decision: 'invite' } });
    assert.equal((await call(`${at}/guests`, { token: guest.token, body: { accept: true } })).json.status, 'accepted');
    assert.equal((await call(`${at}/guests/${other.id}`, { token: shop.token, body: { decision: 'invite' } })).json.error.code, 'full');

    // Coins for the fan, then a gift to the guest (it is the guest's tip) and one to the host.
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(join(data, 'saligue.db'));
    db.prepare("insert into coins (id, user_id, amount, reason, created_at) values (?, ?, 500, 'test', ?)").run(`test-${Date.now()}`, fan.id, new Date().toISOString());
    const toGuest = await call(`${at}/gift`, { token: fan.token, body: { gift: 'heart', to: guest.id } });
    assert.equal(toGuest.status, 200, JSON.stringify(toGuest.json));
    assert.equal(db.prepare('select to_user from tips where live_id = ? order by created_at desc limit 1').get(live.id).to_user, guest.id);
    db.close();
    assert.equal((await call(`${at}/gift`, { token: fan.token, body: { gift: 'rose', to: other.id } })).json.error.code, 'not_on_camera');
    assert.equal((await call(`${at}/gift`, { token: fan.token, body: { gift: 'rose' } })).status, 200);
    const seen = (await call(at, { token: fan.token })).json;
    const state = seen.live ?? seen;
    assert.equal(state.supporters[0].uid, fan.id);
    assert.equal(state.supporters[0].coins, 60);
    assert.equal(state.giftsTo[guest.id], 50);
    assert.equal(state.giftsTo[shop.id], 10);
    assert.ok((seen.comments ?? []).some((c) => c.gift?.to?.uid === guest.id), 'the chat says who the gift was for');

    // Hearts: one "liked the LIVE" line per person, however many hearts.
    await call(`${at}/like`, { token: fan.token, body: { count: 3 } });
    await call(`${at}/like`, { token: fan.token, body: { count: 2 } });
    const likes = ((await call(at, { token: fan.token })).json.comments ?? []).filter((c) => c.kind === 'like' && c.uid === fan.id);
    assert.equal(likes.length, 1);

    // Repost: once per person, never by the host.
    assert.equal((await call(`${at}/repost`, { token: fan.token, body: {} })).json.reposts, 1);
    assert.equal((await call(`${at}/repost`, { token: fan.token, body: {} })).json.reposts, 1);
    assert.equal((await call(`${at}/repost`, { token: shop.token, body: {} })).json.error.code, 'host');

    // Views per item for the profile grid ("Popular" order and ▷ counts).
    const views = await call(`/profiles/${shop.id}/views`);
    assert.equal(views.status, 200);
    assert.equal(typeof views.json, 'object');
    await call(`${at}/end`, { token: shop.token, body: {} });
  });

  // A live drop: the host holds an item up, shoppers claim a place, ten minutes to pay. The place — not the
  // stock — is held, so a shopper who never pays cannot keep the item away from everyone else.
  test('a drop gives one place per person, frees it when given back or closed, and ends with the live', async () => {
    const product = (await call('/products')).json.find((p) => !p.official && (p.stock == null || p.stock > 0));
    const shop = await sampleShop(product.id);
    const live = (await call('/lives', { token: shop.token, body: { title: 'Drops tonight', productIds: [product.id] } })).json;
    const dropAt = `/lives/${live.id}/drops`;

    const drop = await call(dropAt, { token: shop.token, body: { productId: product.id, slots: 1 } });
    assert.equal(drop.status, 200, JSON.stringify(drop.json));
    assert.equal(drop.json.slots, 1);
    assert.equal(drop.json.claimed, 0);
    assert.equal(drop.json.open, true);
    // One open drop per item: holding the same item up twice is refused rather than doubling the queue.
    assert.equal((await call(dropAt, { token: shop.token, body: { productId: product.id } })).json.error.code, 'already_dropped');

    const a = await register('Fast Shopper');
    const b = await register('Slow Shopper');
    assert.equal((await call(`${dropAt}/${drop.json.id}/claim`, { body: {} })).json.error.code, 'not_signed_in');
    const mine = await call(`${dropAt}/${drop.json.id}/claim`, { token: a.token, body: {} });
    assert.equal(mine.status, 200, JSON.stringify(mine.json));
    assert.ok(mine.json.drop.mine.expiresAt, 'the place has a deadline');
    // The line in the chat, so the claim is visible to everyone and stays in the replay.
    const seen = await call(`/lives/${live.id}`, { token: a.token });
    assert.ok(seen.json.comments.some((c) => c.text === `claimed ${product.name}`), 'the claim shows in the chat');
    assert.equal(seen.json.drops[0].mine.claimId, mine.json.claim.claimId, 'my own place is mine to see, and nobody else’s');
    assert.equal((await call(`${dropAt}/${drop.json.id}/claim`, { token: a.token, body: {} })).json.error.code, 'already_claimed');
    const late = await call(`${dropAt}/${drop.json.id}/claim`, { token: b.token, body: {} });
    assert.equal(late.status, 409);
    assert.equal(late.json.error.code, 'all_claimed');
    assert.equal((await call(`/lives/${live.id}`, { token: b.token })).json.drops[0].mine, null, 'someone else’s place is not shown as mine');

    // Giving the place back puts it in the queue again.
    assert.equal((await call(`${dropAt}/${drop.json.id}/claim`, { method: 'DELETE', token: a.token })).status, 200);
    const second = await call(`${dropAt}/${drop.json.id}/claim`, { token: b.token, body: {} });
    assert.equal(second.status, 200, JSON.stringify(second.json));

    // Paying for it from the bag keeps the place, marked paid: a bought place is gone, so a one-place drop is all claimed.
    assert.equal((await call('/orders', { token: b.token, body: { items: [{ productId: product.id, quantity: 1 }], paymentMethod: 'cash_on_delivery', delivery: { fullName: 'Live Shopper', phone: '0780000011', city: 'Kigali', street: 'KN 11 Ave' } } })).status, 200);
    const sold = (await call(`/lives/${live.id}`, { token: shop.token })).json.drops[0];
    assert.equal(sold.claimed, 1);
    assert.equal(sold.open, false, 'the only place was bought');
    assert.deepEqual(sold.claimers, [{ name: 'Slow Shopper', paid: true }]);
    assert.equal((await call(`/lives/${live.id}`, { token: b.token })).json.drops[0].mine, null, 'a paid place is no longer waiting on me');
    assert.equal((await call(`${dropAt}/${drop.json.id}/claim`, { token: a.token, body: {} })).json.error.code, 'all_claimed');
    // The buyer cancels that order: the item is on sale again, and so is the place.
    const placed = (await call('/orders', { token: b.token })).json[0];
    assert.equal((await call(`/orders/${placed.id}`, { method: 'PATCH', token: b.token, body: { status: 'cancelled' } })).status, 200);
    const reopened = (await call(`/lives/${live.id}`, { token: shop.token })).json.drops[0];
    assert.equal(reopened.claimed, 0, 'the cancelled order gave its place back');
    assert.equal(reopened.open, true);
    assert.equal((await call(`${dropAt}/${drop.json.id}/claim`, { token: a.token, body: {} })).status, 200, 'and someone else can claim it');

    // The host moves on: the drop closes, so the place can no longer be claimed.
    assert.equal((await call(`${dropAt}/${drop.json.id}`, { method: 'DELETE', token: shop.token })).status, 200);
    assert.equal((await call(`${dropAt}/${drop.json.id}/claim`, { token: b.token, body: {} })).json.error.code, 'closed');

    // A second drop, still open when the live ends: nobody can claim after the host has gone.
    const again = (await call(dropAt, { token: shop.token, body: { productId: product.id, slots: 2 } })).json;
    await call(`/lives/${live.id}/end`, { token: shop.token, body: {} });
    const after = await call(`${dropAt}/${again.id}/claim`, { token: b.token, body: {} });
    assert.equal(after.status, 410);
    assert.equal(after.json.error.code, 'ended');
  });

  test('the app download can be resumed after a dropped connection', async () => {
    const { mkdirSync, writeFileSync } = await import('node:fs');
    mkdirSync(join(data, 'downloads'), { recursive: true });
    const bytes = Buffer.from(Array.from({ length: 5000 }, (_, i) => i % 251));
    writeFileSync(join(data, 'downloads', 'saligue.apk'), bytes);
    const whole = await fetch(`${base}/download/saligue.apk`);
    assert.equal(whole.status, 200);
    assert.equal(whole.headers.get('accept-ranges'), 'bytes');
    // Tapping the link must start the download at once: the phone is told what the file is and that it is to be
    // saved, not opened in the browser. Without the attachment line a phone shows the 35 MB as a page instead.
    assert.equal(whole.headers.get('content-type'), 'application/vnd.android.package-archive');
    assert.equal(whole.headers.get('content-disposition'), 'attachment; filename="Saligue.apk"');
    assert.equal(Buffer.from(await whole.arrayBuffer()).equals(bytes), true);
    // The rest, from where the connection dropped.
    const rest = await fetch(`${base}/download/saligue.apk`, { headers: { Range: 'bytes=4000-' } });
    assert.equal(rest.status, 206);
    assert.equal(rest.headers.get('content-range'), 'bytes 4000-4999/5000');
    assert.equal(Buffer.from(await rest.arrayBuffer()).equals(bytes.subarray(4000)), true);
    assert.equal((await fetch(`${base}/download/saligue.apk`, { headers: { Range: 'bytes=9000-' } })).status, 416);
  });

  test('a chat photo opens only through its signed link, signed with a key kept outside the database', async () => {
    const product = (await call('/products')).json.find((p) => !p.official);
    await sampleShop(product.id);
    const buyer = await register('Photo Sender');
    const started = await call('/conversations', { token: buyer.token, body: { productId: product.id } });
    assert.equal(started.status, 200, JSON.stringify(started.json));
    const conversationId = started.json.id ?? started.json.conversation?.id;
    const { default: sharp } = await import('sharp');
    const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#e21376' } }).png().toBuffer();
    const sent = await fetch(`${base}/api/conversations/${conversationId}/attachments/image`, { method: 'PUT', headers: { Authorization: `Bearer ${buyer.token}`, 'Content-Type': 'image/png' }, body: png });
    const message = await sent.json();
    assert.equal(sent.status, 200, JSON.stringify(message));
    const link = message.attachment.url;
    assert.match(link, /^\/api\/chat-files\/[a-f0-9-]{36}\.jpg\?e=\d+&s=/);
    const opened = await fetch(`${base}${link}`);
    assert.equal(opened.status, 200);
    assert.equal(opened.headers.get('content-type'), 'image/jpeg');
    // One character changed in the signature, or no signature: nothing.
    const s = new URL(link, base).searchParams.get('s');
    const forged = link.replace(`s=${s}`, `s=${(s[0] === 'A' ? 'B' : 'A')}${s.slice(1)}`);
    assert.equal((await fetch(`${base}${forged}`)).status, 404);
    assert.equal((await fetch(`${base}${link.split('?')[0]}`)).status, 404);
    // Someone outside the chat cannot add to it.
    const stranger = await register('Chat Stranger');
    const intruder = await fetch(`${base}/api/conversations/${conversationId}/attachments/image`, { method: 'PUT', headers: { Authorization: `Bearer ${stranger.token}`, 'Content-Type': 'image/png' }, body: png });
    assert.notEqual(intruder.status, 200);
    // The signing secret is not in the database: a copy of it cannot make working links.
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(join(data, 'saligue.db'));
    assert.equal(db.prepare("select count(*) as n from app_config where key = 'chat_files'").get().n, 0);
    db.close();
  });

  test('changing the money rules logs only what changed, in words, with tidy numbers', async () => {
    const admin = await register('Rules Admin');
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(join(data, 'saligue.db'));
    db.prepare("update users set admin = 1, two_factor = 1, admin_level = 1 where id = ?").run(admin.id);
    db.close();
    const saved = await call('/admin/rules', { method: 'PUT', token: admin.token, body: { saleFee: 0.57 / 100, freeDays: 60 } });
    assert.equal(saved.status, 200, JSON.stringify(saved.json));
    assert.equal(saved.json.saleFee, 0.0057);
    const log = await call('/admin/log', { token: admin.token });
    const line = log.json.find((r) => r.action === 'rules changed');
    assert.ok(line, 'logged');
    assert.match(line.detail, /Sale fee .*% → 0\.57%/);
    assert.match(line.detail, /Free days for new shops \d+ → 60/);
    assert.doesNotMatch(line.detail, /[{}]/);
  });
});

describe('share & earn', () => {
  test('a sale from a shared link pays the sharer once delivered and checked; own links and cancelled orders earn nothing', async () => {
    const product = (await call('/products')).json.find((p) => !p.official && (p.stock == null || p.stock > 1));
    const shop = await sampleShop(product.id);
    const sharer = await register('Style Sharer');
    const buyer = await register('Friend Buyer');
    // Opening your own link, or a link from the shop itself, records nothing.
    assert.equal((await call('/share/visit', { token: sharer.token, body: { via: sharer.id, product: product.id } })).json.recorded, 0);
    assert.equal((await call('/share/visit', { token: buyer.token, body: { via: shop.id, product: product.id } })).json.recorded, 0);
    assert.equal((await call('/share/visit', { token: buyer.token, body: { via: sharer.id, product: product.id } })).json.recorded, 1);
    const delivery = { fullName: 'Friend Buyer', phone: '0780000009', city: 'Kigali', street: 'KN 9 Ave' };
    await call('/orders', { token: buyer.token, body: { items: [{ productId: product.id, quantity: 1 }], paymentMethod: 'cash_on_delivery', delivery } });
    let mine = (await call('/me/shares', { token: sharer.token })).json;
    assert.equal(mine.rewards.length, 1);
    assert.equal(mine.rewards[0].state, 'pending');
    assert.ok(mine.pending > 0 && mine.ready === 0);
    // Delivered with the handover code, but paid in cash: no money reached Saligue, so an admin checks it first.
    const order = (await call('/orders', { token: buyer.token })).json[0];
    await call(`/orders/${order.id}`, { method: 'PATCH', token: shop.token, body: { status: 'confirmed' } });
    assert.equal((await call(`/orders/${order.id}/handover`, { token: shop.token, body: { code: order.deliveryCode } })).status, 200);
    mine = (await call('/me/shares', { token: sharer.token })).json;
    assert.equal(mine.rewards[0].state, 'review');
    assert.equal(mine.ready, 0);
    const admin = await register('Shares Admin');
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(join(data, 'saligue.db'));
    db.prepare('update users set admin = 1, two_factor = 1, admin_level = 1 where id = ?').run(admin.id);
    db.close();
    const queue = (await call('/admin/shares', { token: admin.token })).json;
    const waiting = queue.review.find((r) => r.sharer === 'Style Sharer');
    assert.ok(waiting && waiting.buyerAgeDays === 0 && waiting.paymentMethod === 'cash_on_delivery');
    assert.equal((await call(`/admin/shares/review/${waiting.id}`, { token: admin.token, body: { decision: 'approve' } })).status, 200);
    // Approved: ready to be paid, capped per item.
    mine = (await call('/me/shares', { token: sharer.token })).json;
    assert.equal(mine.rewards[0].state, 'earned');
    assert.equal(mine.ready, Math.min(mine.cap, Math.round(product.price * mine.rate * 100) / 100));
    // The admin pays it once the sharer has a Mobile Money number.
    assert.ok((await call('/admin/shares', { token: admin.token })).json.due.some((d) => d.userId === sharer.id));
    // Who moves the money is a decision, not a default: nothing goes out until it is made (server/compliance.mjs).
    assert.equal((await call(`/admin/shares/payout/${sharer.id}`, { token: admin.token, body: {} })).json.error.code, 'partner_missing');
    await call('/admin/compliance', { method: 'PUT', token: admin.token, body: { payouts: { mode: 'self' } } });
    assert.equal((await call(`/admin/shares/payout/${sharer.id}`, { token: admin.token, body: {} })).json.error.code, 'licence_missing');
    await call('/admin/compliance', { method: 'PUT', token: admin.token, body: { payouts: { mode: 'partner', partner: 'Test Mobile Money aggregator' } } });
    assert.equal((await call(`/admin/shares/payout/${sharer.id}`, { token: admin.token, body: {} })).json.error.code, 'no_momo');
    await call('/me/tips/account', { method: 'PUT', token: sharer.token, body: { momoNumber: '0780000010', momoName: 'Style Sharer' } });
    assert.equal((await call(`/admin/shares/payout/${sharer.id}`, { token: admin.token, body: { reference: 'MM123' } })).status, 200);
    mine = (await call('/me/shares', { token: sharer.token })).json;
    assert.equal(mine.ready, 0);
    assert.equal(mine.rewards[0].state, 'paid');
    // A second order from the same link that is cancelled earns nothing.
    await call('/orders', { token: buyer.token, body: { items: [{ productId: product.id, quantity: 1 }], paymentMethod: 'cash_on_delivery', delivery } });
    const second = (await call('/orders', { token: buyer.token })).json.find((o) => o.id !== order.id);
    await call(`/orders/${second.id}`, { method: 'PATCH', token: buyer.token, body: { status: 'cancelled' } });
    mine = (await call('/me/shares', { token: sharer.token })).json;
    assert.ok(mine.rewards.some((r) => r.state === 'void'));
    assert.equal(mine.pending, 0);
  });
});

describe('launch numbers', () => {
  test('admins see each launch number with its target; too few people says so', async () => {
    const admin = await register('Launch Admin');
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(join(data, 'saligue.db'));
    db.prepare('update users set admin = 1, two_factor = 1, admin_level = 1 where id = ?').run(admin.id);
    db.close();
    const visitor = await register('Launch Visitor');
    assert.equal((await call('/admin/launch', { token: visitor.token })).status, 403);
    const r = await call('/admin/launch', { token: admin.token });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    // Using the app today counts.
    assert.ok(r.json.trackingSince);
    const all = r.json.groups.flatMap((g) => g.metrics);
    assert.ok(all.find((m) => m.key === 'dau').value >= 2);
    assert.equal(all.find((m) => m.key === 'd7').status, 'none');
    assert.ok(all.every((m) => ['good', 'warn', 'bad', 'none'].includes(m.status) && m.target));
    assert.equal(r.json.ready.length, 4);
  });
});

describe('for you', () => {
  test('a new post nobody has seen gets a first audience early in the feed', async () => {
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(join(data, 'saligue.db'));
    const old = new Date(Date.now() - 60 * 86_400_000).toISOString();
    const active = db.prepare("select id, seller_id from products where status = 'active' and hidden = 0 and official = 0").all();
    db.prepare('update products set created_at = ?').run(old);
    const fresh = active.at(-1);
    db.prepare('update products set created_at = ? where id = ?').run(new Date().toISOString(), fresh.id);
    db.close();
    const shopper = await register('Feed Shopper');
    const feed = (await call('/feed', { token: shopper.token })).json;
    const at = feed.items.findIndex((x) => x.id === fresh.id);
    assert.ok(at >= 0 && at <= 5, `new post at ${at}`);
    assert.ok(feed.items[at].reason);
  });
});

describe('try-on photos', () => {
  test('realistic try-on is refused until the person confirms the photo is of them', async () => {
    const a = await register('Mirror User');
    const r = await call('/ai/tryon', { token: a.token, body: { person: 'data:image/jpeg;base64,AAAA', garment: 'data:image/jpeg;base64,AAAA', category: 'top' } });
    assert.equal(r.status, 400);
    assert.equal(r.json.error.code, 'consent_needed');
  });
  test('a photo far bigger than the app sends is refused before the AI is asked', async () => {
    const a = await register('Mirror Big Photo');
    const huge = `data:image/jpeg;base64,${'A'.repeat(2_600_000)}`;
    const r = await call('/ai/tryon', { token: a.token, body: { person: huge, garment: 'data:image/jpeg;base64,AAAA', category: 'top', consent: 'self' } });
    assert.equal(r.status, 413);
    assert.equal(r.json.error.code, 'too_large');
  });
  test('finished looks are deleted after 24 hours', async () => {
    const { mkdirSync, writeFileSync, utimesSync, existsSync } = await import('node:fs');
    const dir = join(data, 'tryon-cache');
    mkdirSync(dir, { recursive: true });
    const file = join(dir, 'old-look.txt');
    writeFileSync(file, 'free\ndata:image/jpeg;base64,AAAA');
    const twoDays = (Date.now() - 48 * 3_600_000) / 1000;
    utimesSync(file, twoDays, twoDays);
    // The server sweeps at start; a fresh import of the module runs the same sweep.
    const sweep = spawnSync(process.execPath, ['--no-warnings', '-e', "await import('./server/tryon.mjs'); process.exit(0)"], { cwd: root, env, encoding: 'utf8' });
    assert.equal(sweep.status, 0, sweep.stderr);
    assert.equal(existsSync(file), false);
  });
});

describe('AI keys', () => {
  const rightShape = `sk-${'z9y8x7'.repeat(4)}`; // looks like a key, but the stand-in refuses it
  test('a key that is not a DeepSeek key is refused without asking anyone', async () => {
    const a = await register('Key Typo');
    const r = await call('/ai/keys/deepseek', { method: 'PUT', token: a.token, body: { key: 'my-secret-key' } });
    assert.equal(r.status, 400);
    assert.equal(r.json.error.code, 'key_refused');
    assert.match(r.json.error.message, /sk-/);
    assert.equal((await call('/ai/keys', { token: a.token })).json.deepseek.saved, false);
  });

  test('a key DeepSeek refuses is not saved', async () => {
    const a = await register('Key Refused');
    const r = await call('/ai/keys/deepseek', { method: 'PUT', token: a.token, body: { key: rightShape } });
    assert.equal(r.status, 400);
    assert.equal(r.json.error.code, 'key_refused');
    assert.equal((await call('/ai/keys', { token: a.token })).json.deepseek.saved, false);
  });

  test('an accepted key is saved sealed, comes back only as a hint, and is removed on request', async () => {
    const a = await register('Key Owner');
    const r = await call('/ai/keys/deepseek', { method: 'PUT', token: a.token, body: { key: GOOD_KEY } });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.saved, true);
    assert.equal(r.json.checked, true);
    assert.equal(r.json.balance, '12.34 USD');
    assert.equal(r.json.source, 'yours');
    assert.equal(r.json.hint, `••••${GOOD_KEY.slice(-4)}`);
    // The app never gets the key back, in the summary either.
    const summary = await call('/ai/keys', { token: a.token });
    assert.equal(JSON.stringify(summary.json).includes(GOOD_KEY), false);
    // A copy of the database is not a copy of the key: only the sealed form is written.
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(join(data, 'saligue.db'));
    const saved = db.prepare('select secret from user_ai_keys where user_id = ?').get(a.id);
    assert.ok(saved?.secret.startsWith('enc2:'), 'sealed under the key kept outside the database');
    assert.equal(saved.secret.includes(GOOD_KEY), false);
    assert.equal(db.prepare("select count(*) as n from app_config where key = 'ai_keys'").get().n, 0, 'no sealing key in the database');
    // A key saved before sealing (plain text) still works, and is sealed the first time it is used.
    db.prepare('update user_ai_keys set secret = ? where user_id = ?').run(GOOD_KEY, a.id);
    const old = await call('/ai/keys/deepseek/check', { method: 'POST', token: a.token });
    assert.equal(old.json.checked, true, JSON.stringify(old.json));
    assert.ok(db.prepare('select secret from user_ai_keys where user_id = ?').get(a.id).secret.startsWith('enc2:'), 'sealed again on use');
    db.close();
    // Another account has none of it, and is never told it exists.
    const b = await register('Key Stranger');
    assert.equal((await call('/ai/keys', { token: b.token })).json.deepseek.saved, false);
    // "Check again" asks about the saved key without the app holding it.
    const checked = await call('/ai/keys/deepseek/check', { method: 'POST', token: a.token });
    assert.equal(checked.status, 200, JSON.stringify(checked.json));
    assert.equal(checked.json.checked, true);
    // Removing it returns the account to no key at all.
    const removed = await call('/ai/keys/deepseek', { method: 'DELETE', token: a.token });
    assert.equal(removed.json.saved, false);
    assert.equal(removed.json.source, 'none');
  });

  test('an item’s description is written with the account’s own key, and refused when it has none', async () => {
    const a = await register('Key Writer');
    const none = await call('/ai/write', { token: a.token, body: { title: 'Vintage denim jacket' } });
    assert.equal(none.status, 503);
    assert.equal(none.json.error.code, 'no_key');
    // Nothing to describe: the AI is not asked at all.
    await call('/ai/keys/deepseek', { method: 'PUT', token: a.token, body: { key: GOOD_KEY } });
    assert.equal((await call('/ai/write', { token: a.token, body: { title: '', category: '' } })).status, 400);
    const written = await call('/ai/write', {
      token: a.token,
      body: { title: 'Vintage denim jacket', category: 'Jackets', condition: 'Like new', size: 'M', lang: 'rw' },
    });
    assert.equal(written.status, 200, JSON.stringify(written.json));
    assert.equal(written.json.source, 'yours');
    assert.match(written.json.text, /jacket/);
    // What people read is written by the bigger model, and the rules travel in front of the details, on the server.
    assert.equal(asked.at(-1).model, 'deepseek-chat', 'the writing people read uses the default model');
    assert.match(asked.at(-1).system, /Never invent fabric/, 'the rules cannot be changed by the app');
    assert.match(asked.at(-1).system, /Kinyarwanda/, 'in the seller’s own language');
    assert.deepEqual(JSON.parse(asked.at(-1).user), { title: 'Vintage denim jacket', category: 'Jackets', type: '', brand: '', size: 'M', color: '', condition: 'Like new', note: '' }, 'the details go in as data, never as instructions');
  });

  test('the data download shows only the key’s hint, and deleting the account removes the key', async () => {
    const a = await register('Key Leaving');
    assert.equal((await call('/ai/keys/deepseek', { method: 'PUT', token: a.token, body: { key: GOOD_KEY } })).status, 200);
    // "Download my data" is everything Saligue keeps about the person, so the key is there as its hint, never itself.
    const file = await (await fetch(`${base}/api/auth/me/export`, { headers: { Authorization: `Bearer ${a.token}` } })).json();
    assert.equal(file.aiKey.saved, true);
    assert.equal(file.aiKey.hint, `••••${GOOD_KEY.slice(-4)}`);
    assert.equal(JSON.stringify(file).includes(GOOD_KEY), false);
    // Deleting an account empties it rather than removing the row, so nothing else would ever clean the key up.
    assert.equal((await call('/auth/me/delete', { token: a.token, body: { confirm: 'DELETE' } })).status, 200);
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(join(data, 'saligue.db'));
    const left = db.prepare('select count(*) as n from user_ai_keys where user_id = ?').get(a.id).n;
    db.close();
    assert.equal(left, 0);
  });
});

// What the AI learns from the people using it (server/ai-learn.mjs), over HTTP: the look a shopper keeps or throws away
// moving the engine chain, the drafts the writer remembers, the fitting room's prompt, and the summary only INDECIANA
// may read. Nothing here trains a model — these are counters that cannot quietly learn the wrong thing.
describe('what the AI learns', () => {
  const mainAdmin = async (name) => {
    const a = await register(name);
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(join(data, 'saligue.db'));
    db.prepare('update users set admin = 1, two_factor = 1, admin_level = 1 where id = ?').run(a.id);
    db.close();
    return a;
  };

  test('only INDECIANA reads what the AI has learned and what it costs', async () => {
    const shopper = await register('Learning Shopper');
    assert.equal((await call('/ai/learning', { token: shopper.token })).status, 403);
    assert.equal((await call('/ai/learning')).status, 403, 'no session, no numbers');
    const admin = await mainAdmin('Learning Admin');
    const seen = await call('/ai/learning', { token: admin.token });
    assert.equal(seen.status, 200, JSON.stringify(seen.json));
    assert.equal(seen.json.days, 30);
    for (const part of ['writing', 'tryOn', 'styling', 'usage']) assert.ok(seen.json[part], part);
  });

  test('a look shoppers keep, and one they throw away, are counted against the AI that drew it', async () => {
    const shopper = await register('Look Shopper');
    assert.equal((await call('/ai/tryon/feedback', { body: { engine: 'free', category: 'top', kept: true } })).status, 401, 'no session, nothing learned');
    // An AI nobody knows, and a part of the body nobody dresses, teach nothing and are not stored.
    await call('/ai/tryon/feedback', { token: shopper.token, body: { engine: 'nonsense', category: 'top', kept: true } });
    await call('/ai/tryon/feedback', { token: shopper.token, body: { engine: 'free', category: 'not-a-part', kept: true } });
    assert.equal((await call('/ai/tryon/feedback', { token: shopper.token, body: { engine: 'free', category: 'top', kept: true } })).json.ok, true);
    assert.equal(
      (await call('/ai/tryon/feedback', { token: shopper.token, body: { engine: 'fashn', category: 'top', kept: false, reason: 'it changed the jacket' } })).json.ok,
      true,
    );
    const admin = await mainAdmin('Look Admin');
    const seen = (await call('/ai/learning', { token: admin.token })).json;
    const free = seen.tryOn.engines.find((e) => e.engine === 'free' && e.category === 'top');
    const paid = seen.tryOn.engines.find((e) => e.engine === 'fashn' && e.category === 'top');
    assert.equal(free.kept, 1, 'the look that was kept');
    assert.equal(free.rejected, 0);
    assert.equal(paid.kept, 0);
    assert.equal(paid.rejected, 1, 'the look that was thrown away');
    assert.equal(seen.tryOn.engines.some((e) => e.engine === 'nonsense' || e.category === 'not-a-part'), false);
    // The order shoppers actually get is asked of the chain itself, never re-derived for the admin page.
    assert.equal(seen.tryOn.orders.find((o) => o.category === 'top').order.length, 3);
  });

  test('a guest cannot vote an AI up the chain', async () => {
    const guest = (await call('/auth/guest', { body: {} })).json;
    assert.ok(guest.token);
    assert.equal((await call('/ai/tryon/feedback', { token: guest.token, body: { engine: 'own', category: 'dress', kept: true } })).json.ok, true);
    const admin = await mainAdmin('Guest Vote Admin');
    const seen = (await call('/ai/learning', { token: admin.token })).json;
    assert.equal(seen.tryOn.engines.some((e) => e.engine === 'own' && e.category === 'dress'), false, 'the scoreboard did not move');
  });

  test('a draft the writer made is remembered and counted, with the tokens it cost', async () => {
    const seller = await register('Learning Seller', 'seller');
    // No key of its own: nothing is written, and nothing is counted.
    assert.equal((await call('/ai/write', { token: seller.token, body: { title: 'Denim jacket' } })).status, 503);
    await call('/ai/keys/deepseek', { method: 'PUT', token: seller.token, body: { key: GOOD_KEY } });
    const written = await call('/ai/write', { token: seller.token, body: { title: 'Vintage denim jacket', category: 'Jackets' } });
    assert.equal(written.status, 200, JSON.stringify(written.json));
    const admin = await mainAdmin('Writer Admin');
    const seen = (await call('/ai/learning', { token: admin.token })).json;
    assert.ok(seen.writing.written >= 1, 'the draft is kept until the seller answers it');
    assert.ok(seen.usage.some((u) => u.purpose === 'write' && u.tokens >= 42), 'tokens are counted per purpose');
  });

  test('the look prompt is expanded by the AI, and is plain words when the account has no key', async () => {
    const shopper = await register('Dressing Shopper');
    const plain = await call('/ai/look', { token: shopper.token, body: { description: 'black denim jacket and cream trousers' } });
    assert.equal(plain.status, 200, JSON.stringify(plain.json));
    assert.equal(plain.json.source, 'plain', 'no key never means no look');
    assert.match(plain.json.prompt, /jacket/i);
    assert.ok(plain.json.negative, 'there is always something to avoid');
    await call('/ai/keys/deepseek', { method: 'PUT', token: shopper.token, body: { key: GOOD_KEY } });
    const expanded = await call('/ai/look', { token: shopper.token, body: { description: 'black denim jacket and cream trousers' } });
    assert.equal(expanded.status, 200, JSON.stringify(expanded.json));
    assert.equal(expanded.json.source, 'yours');
    assert.match(expanded.json.prompt, /full body/i, 'a real picture prompt, not the shopper’s own words');
    assert.match(expanded.json.negative, /blurry/);
    // Short, structured and on the shopper’s way to a picture: the fast model writes it (DEEPSEEK_MODEL_FAST).
    assert.equal(asked.at(-1).model, 'deepseek-chat-fast', 'the look prompt asks for the fast model, not the writing one');
    assert.match(asked.at(-1).system, /JSON only/, 'and is told exactly what shape to return');
  });

  // The whole point of the memory, and the one thing no unit test can prove: it crosses the writer, the item that was
  // saved, the next prompt and the admin summary. If any of those four stops talking to the others, the self-learning
  // is silently dead, so this walks the whole way round.
  test('a description a seller keeps becomes the example the next draft follows', async () => {
    const product = (await call('/products')).json.find((p) => !p.official && p.image);
    const shop = await sampleShop(product.id);
    await call('/ai/keys/deepseek', { method: 'PUT', token: shop.token, body: { key: GOOD_KEY } });
    const draft = await call('/ai/write', { token: shop.token, body: { title: product.name, category: product.category } });
    assert.equal(draft.status, 200, JSON.stringify(draft.json));
    assert.equal(asked.at(-1).system.includes(draft.json.text.slice(0, 60)), false, 'this shop has taught the writer nothing yet');
    // The seller publishes the item with the AI's own words: that is the answer the draft was waiting for.
    const saved = await call(`/products/${product.id}`, { method: 'PATCH', token: shop.token, body: { name: product.name, description: draft.json.text } });
    assert.equal(saved.status, 200, JSON.stringify(saved.json));
    // The next draft is written with those kept words in front of it, as an example of this shop's voice.
    const next = await call('/ai/write', { token: shop.token, body: { title: 'Cotton shirt', category: 'Tops' } });
    assert.equal(next.status, 200, JSON.stringify(next.json));
    assert.match(asked.at(-1).system, /Descriptions sellers kept before/, 'the writer is given the shop’s kept words');
    assert.ok(asked.at(-1).system.includes(draft.json.text.slice(0, 60)), 'the words the seller kept are the example');
    // And INDECIANA can see that it happened.
    const admin = await mainAdmin('Loop Admin');
    const seen = (await call('/ai/learning', { token: admin.token })).json;
    assert.ok(seen.writing.kept >= 1, 'the kept description is counted');
    assert.ok(seen.writing.examples >= 1, 'and it is in use as an example');
  });
});

// What the stylist promises, over HTTP: it only ever names items Saligue really sells, the size and budget a shopper
// gave are limits rather than hints, an account with no key still gets usable advice, and what a shopper opens
// afterwards reaches INDECIANA as follow-through.
describe('the AI stylist', () => {
  const mainAdmin = async (name) => {
    const a = await register(name);
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(join(data, 'saligue.db'));
    db.prepare('update users set admin = 1, two_factor = 1, admin_level = 1 where id = ?').run(a.id);
    db.close();
    return a;
  };
  const catalogue = async () => (await call('/products')).json;
  const byId = async () => new Map((await catalogue()).map((p) => [p.id, p]));

  test('a shopper with no AI key still gets advice, from the catalogue itself', async () => {
    const shopper = await register('Style No Key');
    const answer = await call('/ai/stylist', { token: shopper.token, body: { message: 'Something for a wedding' } });
    assert.equal(answer.status, 200, JSON.stringify(answer.json));
    assert.equal(answer.json.source, 'plain', 'the app never pretends the AI answered');
    assert.ok(answer.json.picks.length >= 1);
    const real = await byId();
    for (const pick of answer.json.picks) assert.ok(real.has(pick.id), 'only items Saligue really sells');
  });

  test('an empty question is refused before any AI is asked, and a stranger cannot ask at all', async () => {
    const shopper = await register('Style Empty');
    assert.equal((await call('/ai/stylist', { token: shopper.token, body: { message: ' ' } })).status, 400);
    assert.equal((await call('/ai/stylist', { body: { message: 'a wedding next month' } })).status, 401, 'signed-in only');
  });

  test('with a key the outfit is reasoned, and an item the AI invented is thrown away', async () => {
    const shopper = await register('Style Reasoner');
    await call('/ai/keys/deepseek', { method: 'PUT', token: shopper.token, body: { key: GOOD_KEY } });
    const answer = await call('/ai/stylist', { token: shopper.token, body: { message: 'A wedding in Kigali next month' } });
    assert.equal(answer.status, 200, JSON.stringify(answer.json));
    assert.equal(answer.json.source, 'yours');
    // The chat model in JSON mode: the reasoner spent its tokens thinking and mostly ended in the fallback.
    assert.equal(asked.at(-1).model, 'deepseek-chat', 'the stylist answers with the chat model');
    assert.equal(asked.at(-1).json, true, 'and asks for JSON, so the outfit can be read back');
    assert.match(asked.at(-1).system, /from the list you are given/i);
    assert.match(asked.at(-1).system, /Never an id that is not in the list/);
    // The stand-in answered with one real id and one it made up: only the real one survives.
    assert.equal(answer.json.picks.some((p) => p.id === 'an-item-that-does-not-exist'), false, 'an invented item is never shown');
    assert.equal(answer.json.picks.length, 1);
    // A pick is an id and a line of reasoning only: a name or a price cannot come from the model.
    assert.deepEqual(Object.keys(answer.json.picks[0]).sort(), ['id', 'why']);
    const real = await byId();
    assert.ok(real.has(answer.json.picks[0].id), 'a real item');
    // The shopper's words travelled as data, and the list put in front of the AI was real items only.
    const sent = JSON.parse(asked.at(-1).user);
    assert.equal(sent.occasion, 'A wedding in Kigali next month');
    assert.deepEqual(sent.askedBefore, [], 'this shopper has asked nothing before');
    for (const line of sent.items) assert.ok(real.has(line.split(' | ')[0]), 'only real ids reach the model');
    // The next question carries the last one, so the advice can build on it (ai-learn.mjs, styleHistory).
    await call('/ai/stylist', { token: shopper.token, body: { message: 'And for church the day after?' } });
    assert.deepEqual(JSON.parse(asked.at(-1).user).askedBefore, ['A wedding in Kigali next month']);
  });

  test('the size and the budget a shopper gave are limits, not hints', async () => {
    const shopper = await register('Style Limits');
    const real = await byId();
    const sized = await call('/ai/stylist', { token: shopper.token, body: { message: 'Something to wear', size: 'M' } });
    assert.equal(sized.status, 200, JSON.stringify(sized.json));
    assert.ok(sized.json.picks.length >= 1, 'there are size M items in the catalogue');
    for (const pick of sized.json.picks) assert.match(String(real.get(pick.id).size ?? ''), /^(m|)$/i, 'never another size');
    // Nothing in the sample is sold in XL, but a cap with no size fits everyone: the shopper still gets an answer.
    const xl = await call('/ai/stylist', { token: shopper.token, body: { message: 'A cap', size: 'XL' } });
    assert.equal(xl.status, 200, JSON.stringify(xl.json));
    assert.ok(xl.json.picks.length >= 1, 'items without a size are not hidden by the size filter');
    for (const pick of xl.json.picks) assert.equal(String(real.get(pick.id).size ?? ''), '', 'only size-free items fit XL here');
    // $12 is the cheapest thing Saligue sells in the sample catalogue: nothing over it may be suggested.
    const cheap = await call('/ai/stylist', { token: shopper.token, body: { message: 'A white tee for every day', maxPrice: 12 } });
    assert.equal(cheap.status, 200, JSON.stringify(cheap.json));
    assert.ok(cheap.json.picks.length >= 1);
    for (const pick of cheap.json.picks) assert.ok(Number(real.get(pick.id).price) <= 12, 'never over budget');
  });

  // The hourly allowance exists to limit what Saligue pays for, so only a question that reaches the AI may spend it.
  // A guest's question and a question too short to answer cost nothing.
  test('a guest’s questions cost nothing, so they never throttle the account they register as', async () => {
    const guest = (await call('/auth/guest', { body: {} })).json;
    for (let i = 0; i < 25; i++) {
      const answered = await call('/ai/stylist', { token: guest.token, body: { message: `A wedding, number ${i + 1}` } });
      assert.equal(answered.status, 200, JSON.stringify(answered.json));
      assert.equal(answered.json.source, 'plain', 'a guest is answered from the catalogue, never from Saligue’s key');
    }
    // Registering turns the guest row into the real account, keeping its id — so anything the guest spent would follow.
    const upgraded = await call('/auth/register', {
      token: guest.token,
      body: { name: 'Style Upgraded', email: `styleupgraded${Math.random().toString(36).slice(2, 7)}@example.com`, password: 'Test12345!', acceptTerms: true, birthDate: '1996-05-04' },
    });
    assert.equal(upgraded.status, 200, JSON.stringify(upgraded.json));
    assert.equal(upgraded.json.user.id, guest.user.id, 'the guest becomes the account');
    await call('/ai/keys/deepseek', { method: 'PUT', token: upgraded.json.token, body: { key: GOOD_KEY } });
    const answer = await call('/ai/stylist', { token: upgraded.json.token, body: { message: 'A wedding in Kigali next month' } });
    assert.equal(answer.json.source, 'yours', 'the account’s own key is used at once, not an hour later');
  });

  test('a question too short to answer spends none of the hourly allowance', async () => {
    const shopper = await register('Style Short');
    await call('/ai/keys/deepseek', { method: 'PUT', token: shopper.token, body: { key: GOOD_KEY } });
    for (let i = 0; i < 25; i++) {
      assert.equal((await call('/ai/stylist', { token: shopper.token, body: { message: ' ' } })).status, 400);
    }
    const answer = await call('/ai/stylist', { token: shopper.token, body: { message: 'A wedding in Kigali next month' } });
    assert.equal(answer.json.source, 'yours', 'a refused question never eats the real allowance');
  });

  test('past twenty real questions in an hour the shopper is still answered, from the catalogue', async () => {
    const shopper = await register('Style Hour Limit');
    await call('/ai/keys/deepseek', { method: 'PUT', token: shopper.token, body: { key: GOOD_KEY } });
    const sources = [];
    for (let i = 0; i < 21; i++) {
      const answer = await call('/ai/stylist', { token: shopper.token, body: { message: `A party, question ${i + 1}` } });
      assert.equal(answer.status, 200, JSON.stringify(answer.json));
      sources.push(answer.json.source);
    }
    assert.deepEqual(sources.slice(0, 20), Array(20).fill('yours'), 'the first twenty are reasoned');
    assert.equal(sources[20], 'plain', 'the twenty-first is answered from the catalogue, never refused');
  });

  test('opening a pick is counted as follow-through, and INDECIANA sees it', async () => {
    const shopper = await register('Style Follower');
    await call('/ai/keys/deepseek', { method: 'PUT', token: shopper.token, body: { key: GOOD_KEY } });
    const product = (await catalogue()).find((p) => p.status === 'active');
    assert.equal((await call('/ai/stylist/feedback', { body: { productId: product.id } })).status, 401, 'no session, nothing learned');
    // An item that does not exist teaches nothing, and is not an error either.
    assert.equal((await call('/ai/stylist/feedback', { token: shopper.token, body: { productId: 'not-a-product' } })).json.ok, true);
    assert.equal((await call('/ai/stylist/feedback', { token: shopper.token, body: { productId: product.id } })).json.ok, true);
    const admin = await mainAdmin('Stylist Admin');
    const seen = (await call('/ai/learning', { token: admin.token })).json;
    assert.ok(seen.styling.followed >= 1, 'the opened pick is counted');
    // A question the AI answered is counted too, so what an answer was worth can be read next to what it cost.
    const answered = await call('/ai/stylist', { token: shopper.token, body: { message: 'A party next Saturday' } });
    assert.equal(answered.status, 200);
    assert.equal(answered.json.source, 'yours');
    const after = (await call('/ai/learning', { token: admin.token })).json;
    assert.ok(after.styling.asked >= 1, 'the question is counted');
    assert.equal(typeof after.styling.perAsk, 'number', 'items opened per answered question is a real number');
    assert.ok(after.usage.some((u) => u.purpose === 'style'), 'and the tokens it cost are counted as styling');
  });
});

describe('security watch', () => {
  const from = (ip) => ({ 'X-Forwarded-For': ip });
  const mainAdmin = async (name) => {
    const a = await register(name);
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(join(data, 'saligue.db'));
    db.prepare('update users set admin = 1, two_factor = 1, admin_level = 1 where id = ?').run(a.id);
    db.close();
    return a;
  };
  test('a scanner is blocked, the admins are told, and an admin can lift the block', async () => {
    const admin = await mainAdmin('Security Admin');
    for (let i = 0; i < 30; i++) await fetch(`${base}/${['.env', '.git/config', 'wp-login.php'][i % 3]}`, { headers: from('203.0.113.7') });
    assert.equal((await call('/health', { headers: from('203.0.113.7') })).status, 403);
    assert.equal((await call('/health', { headers: from('203.0.113.8') })).status, 200);
    const seen = (await call('/admin/security', { token: admin.token })).json;
    assert.ok(seen.blocked.some((b) => b.ip === '203.0.113.7'));
    assert.ok(seen.events.some((e) => e.kind === 'probe' && e.ip === '203.0.113.7'));
    const told = (await call('/me/notifications', { token: admin.token })).json;
    assert.ok(JSON.stringify(told).includes('scanner was blocked'));
    assert.equal((await call('/admin/security/block/203.0.113.7', { method: 'DELETE', token: admin.token })).status, 200);
    assert.equal((await call('/health', { headers: from('203.0.113.7') })).status, 200);
    // The server's own address is never blocked (that would lock everyone out).
    const own = await call('/admin/security/block', { token: admin.token, body: { ip: '127.0.0.1' }, headers: from('192.0.2.50') });
    assert.equal(own.status, 200);
    assert.equal(own.json.blocked.some((b) => b.ip === '127.0.0.1'), false);
    // Nor the admin's own address.
    assert.equal((await call('/admin/security/block', { token: admin.token, body: { ip: '192.0.2.50' }, headers: from('192.0.2.50') })).status, 400);
  });
  test('guessing an admin password, trying admin functions and faking a payment are reported', async () => {
    const admin = await mainAdmin('Watch Admin');
    for (let i = 0; i < 3; i++) await call('/auth/login', { body: { email: admin.user.email, password: 'wrong-guess' }, headers: from('198.51.100.4') });
    const intruder = await register('Curious User');
    assert.equal((await call('/admin/security', { token: intruder.token, headers: from('198.51.100.5') })).status, 403);
    assert.equal((await call('/payments/webhook', { body: { event: 'charge.completed' }, headers: { ...from('198.51.100.6'), 'verif-hash': 'fake' } })).status, 401);
    const seen = (await call('/admin/security', { token: admin.token })).json;
    for (const kind of ['login_failed', 'admin_denied', 'webhook_forged']) assert.ok(seen.events.some((e) => e.kind === kind), kind);
    const told = JSON.stringify((await call('/me/notifications', { token: admin.token })).json);
    assert.ok(told.includes('guessing an admin password'));
    assert.ok(told.includes('fake payment confirmation'));
  });
  test('a policy report is never counted as the shopper’s own attack text', async () => {
    const admin = await mainAdmin('Report Admin');
    // A browser writes this, and `script-sample` and `blocked-uri` carry whatever the attacker tried — not the
    // shopper's words. Counting it would block the person the report exists to help, for a whole day.
    for (let i = 0; i < 6; i++) {
      const r = await call('/csp-report', {
        headers: { ...from('203.0.113.99'), 'Content-Type': 'application/csp-report' },
        body: { 'csp-report': { 'violated-directive': 'script-src-elem', 'blocked-uri': 'https://evil.example/x.js', 'script-sample': '<script>alert(1)</script>', 'document-uri': 'https://saligue.test/live/' } },
      });
      assert.equal(r.status, 200);
    }
    assert.equal((await call('/health', { headers: from('203.0.113.99') })).status, 200);
    // The same text typed into a form is still caught, so the exemption is the report only.
    assert.equal((await call('/auth/register', {
      headers: from('203.0.113.100'),
      body: { name: '<script>x</script>', email: 'tainted@example.com', password: 'Test12345!', role: 'buyer', acceptTerms: true, birthDate: '1996-05-04' },
    })).status, 200);
    const seen = (await call('/admin/security', { token: admin.token })).json;
    assert.equal(seen.events.some((e) => e.kind === 'injection' && e.ip === '203.0.113.99'), false);
    assert.ok(seen.events.some((e) => e.kind === 'injection' && e.ip === '203.0.113.100'));
  });
  test('an admin can clear the counters and mark a server warning as handled', async () => {
    const admin = await mainAdmin('Clearing Admin');
    await call('/auth/login', { body: { email: admin.user.email, password: 'wrong-again' }, headers: from('198.51.100.40') });
    const before = (await call('/admin/security', { token: admin.token })).json;
    assert.ok((before.last24h.login_failed ?? 0) > 0);
    const cleared = await call('/admin/security/clear', { method: 'POST', token: admin.token });
    assert.equal(cleared.status, 200);
    assert.ok(cleared.json.clearedAt);
    assert.equal(cleared.json.last24h.login_failed ?? 0, 0);
    assert.equal(cleared.json.events.some((e) => e.ip === '198.51.100.40'), false);
    // Something new after the clear counts again.
    await call('/auth/login', { body: { email: admin.user.email, password: 'wrong-later' }, headers: from('198.51.100.41') });
    assert.equal((await call('/admin/security', { token: admin.token })).json.last24h.login_failed, 1);
    // Marking a warning handled is remembered, and can be undone; a non-admin cannot do either.
    const handled = await call('/admin/security/handled', { token: admin.token, body: { key: 'ssh_password', handled: true } });
    assert.equal(handled.status, 200);
    const shown = await call('/admin/security/handled', { token: admin.token, body: { key: 'ssh_password', handled: false } });
    assert.equal(shown.status, 200);
    assert.equal(shown.json.server.some((c) => c.key === 'ssh_password' && c.handled), false);
    const stranger = await register('Not An Admin');
    assert.equal((await call('/admin/security/clear', { method: 'POST', token: stranger.token })).status, 403);
  });
  test('the admin overview keeps every number installed apps read, so their admin page cannot crash', async () => {
    const admin = await mainAdmin('Overview Admin');
    const stats = (await call('/admin/overview', { token: admin.token })).json.stats;
    // Apps up to 2.46 call toLocaleString() on each of these; a missing one blanked the whole admin page.
    for (const key of ['users', 'newUsers', 'sellers', 'products', 'orders', 'newOrders', 'lessons', 'livesNow']) assert.equal(typeof stats[key], 'number', key);
    const platform = (await call('/admin/platform', { token: admin.token })).json.stats;
    for (const key of ['users', 'sellers', 'products', 'orders']) assert.equal(typeof platform[key], 'number', key);
  });
  test('Google sign-in is switched on from Platform settings, with the addresses Google Cloud has to be given', async () => {
    const admin = await register('Platform Google Admin');
    const db = new DatabaseSync(join(data, 'saligue.db'));
    db.prepare('update users set admin = 1, two_factor = 1, admin_level = 1 where id = ?').run(admin.id);
    db.close();
    const clientId = '908738925071-6c2s274nr6oaj4gief0ph2m7ubuoc25o.apps.googleusercontent.com';
    // A secret, a project number or an empty box is refused here too, not only by `node server/admin.mjs google`.
    assert.equal((await call('/auth/google')).json.clientId, null, 'nothing is switched on yet');
    for (const wrong of ['', 'GOCSPX-a-secret', '908738925071']) {
      assert.equal((await call('/admin/platform/google', { method: 'PUT', token: admin.token, body: { clientId: wrong } })).status, 400, `refused: ${wrong}`);
      assert.equal((await call('/auth/google')).json.clientId, null, 'a refused value changes nothing');
    }
    const saved = await call('/admin/platform/google', { method: 'PUT', token: admin.token, body: { clientId } });
    assert.equal(saved.status, 200, JSON.stringify(saved.json));
    // The sign-in button asks for it on every page load, so it is on without a restart.
    assert.equal((await call('/auth/google')).json.clientId, clientId);
    // The other half of the switch cannot be done from here: Google Cloud must hold these addresses as authorized
    // JavaScript origins, so Platform settings is given them as origins — this site's own, the fixed one apps fall back
    // to, and the port `npm run dev` serves on.
    const google = (await call('/admin/platform', { token: admin.token })).json.google;
    assert.equal(google.on, true);
    assert.equal(google.clientId, clientId);
    for (const origin of [base, 'https://saligue.com', 'https://www.saligue.com', 'http://localhost:9002']) assert.ok(google.origins.includes(origin), origin);
    for (const origin of google.origins) assert.equal(new URL(origin).origin, origin, `an origin, not an address: ${origin}`);
    // Only an admin with the Platform right touches it.
    const stranger = await register('Platform Google Stranger');
    assert.equal((await call('/admin/platform/google', { method: 'PUT', token: stranger.token, body: { clientId } })).status, 403);
    assert.equal((await call('/admin/platform/google', { method: 'PUT', body: { off: true } })).status, 403);
    // Off again, so nothing after this test offers a Google button.
    assert.equal((await call('/admin/platform/google', { method: 'PUT', token: admin.token, body: { off: true } })).status, 200);
    assert.equal((await call('/auth/google')).json.clientId, null);
  });
  test('the main admin can clear the admin log, and one line says who cleared it', async () => {
    const admin = await mainAdmin('Log Admin');
    assert.equal((await call('/admin/security/clear', { method: 'POST', token: admin.token })).status, 200);
    const cleared = await call('/admin/log', { method: 'DELETE', token: admin.token });
    assert.equal(cleared.status, 200);
    const log = (await call('/admin/log', { token: admin.token })).json;
    assert.equal(log.length, 1);
    assert.equal(log[0].action, 'admin log cleared');
    const stranger = await register('Log Stranger');
    assert.equal((await call('/admin/log', { method: 'DELETE', token: stranger.token })).status, 403);
  });
  test('a signed-in account shows as online; a guest and an unknown id do not', async () => {
    const a = await register('Online Person');
    const b = await register('Looking Person');
    await call('/auth/me', { token: a.token });
    const asked = await call(`/presence?ids=${a.id},${b.id},nobody-here`, { token: b.token });
    assert.equal(asked.status, 200);
    assert.ok(asked.json.online.includes(a.id));
    assert.ok(asked.json.online.includes(b.id), 'asking keeps the asker online');
    assert.equal(asked.json.online.includes('nobody-here'), false);
    const guest = (await call('/auth/guest', { body: {} })).json;
    assert.equal((await call(`/presence?ids=${guest.user.id}`, { token: b.token })).json.online.length, 0);
  });
});

describe('resaligue, pin and download', () => {
  test('a shop resaligues another shop’s item: its followers see it in Following and For You, with the shop’s name', async () => {
    const products = (await call('/products')).json.filter((p) => p.status === 'active' && !p.hidden);
    const first = products.find((p) => !p.official);
    const other = products.find((p) => p.sellerId !== first.sellerId);
    const shop = await sampleShop(first.id);
    const fan = await register('Resaligue Fan');
    assert.equal((await call(`/follow/${shop.id}`, { token: fan.token, body: {} })).status, 200);
    // Not your own item.
    assert.equal((await call(`/products/${first.id}/resaligue`, { token: shop.token, body: {} })).status, 400);
    const r = await call(`/products/${other.id}/resaligue`, { token: shop.token, body: {} });
    assert.equal(r.status, 200);
    assert.equal(r.json.reposted, true);
    assert.equal(r.json.repostCount, 1);
    assert.deepEqual((await call('/me/resaligues', { token: shop.token })).json, [other.id]);
    assert.deepEqual((await call(`/profiles/${shop.id}/resaligues`)).json, [other.id]);
    const following = (await call('/me/following/resaligues', { token: fan.token })).json;
    assert.equal(following[0].productId, other.id);
    assert.equal(following[0].by.id, shop.id);
    const feed = (await call('/feed', { token: fan.token })).json.items;
    const item = feed.find((x) => x.id === other.id);
    assert.equal(item.resaliguedBy.id, shop.id);
    assert.match(item.reason, /^Resaligued by /);
    // The shop that owns the item is told.
    const owner = await sampleShop(other.id);
    assert.ok((await call('/me/notifications', { token: owner.token })).json.some((n) => /resaligued your outfit/.test(n.title)));
    // Taking it back.
    const undo = await call(`/products/${other.id}/resaligue`, { token: shop.token, body: {} });
    assert.equal(undo.json.reposted, false);
    assert.equal(undo.json.repostCount, 0);
    assert.equal((await call('/me/following/resaligues', { token: fan.token })).json.length, 0);
  });

  test('only the shop pins its items, at most 3', async () => {
    const products = (await call('/products')).json;
    const shopId = products.find((p) => !p.official).sellerId;
    const mine = products.filter((p) => p.sellerId === shopId);
    const shop = await sampleShop(mine[0].id);
    const stranger = await register('Pin Stranger');
    assert.equal((await call(`/products/${mine[0].id}/pin`, { token: stranger.token, body: {} })).status, 403);
    assert.equal((await call(`/products/${mine[0].id}/pin`, { token: shop.token, body: {} })).status, 200);
    assert.ok((await call('/products')).json.find((p) => p.id === mine[0].id).pinnedAt);
    if (mine.length >= 4) {
      for (const p of mine.slice(1, 3)) assert.equal((await call(`/products/${p.id}/pin`, { token: shop.token, body: {} })).status, 200);
      assert.equal((await call(`/products/${mine[3].id}/pin`, { token: shop.token, body: {} })).status, 409);
    }
    assert.equal((await call(`/products/${mine[0].id}/pin`, { token: shop.token, body: { pinned: false } })).status, 200);
    assert.equal((await call('/products')).json.find((p) => p.id === mine[0].id).pinnedAt, undefined);
  });

  test('download gives the picture with the Saligue mark as a JPEG file', async () => {
    const p = (await call('/products')).json.find((x) => x.status === 'active' && !x.hidden && x.image?.startsWith('/media/'));
    const r = await fetch(`${base}/api/products/${p.id}/download`);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('content-type'), 'image/jpeg');
    assert.match(r.headers.get('content-disposition'), /attachment; filename="saligue-.+\.jpg"/);
    const bytes = Buffer.from(await r.arrayBuffer());
    assert.equal(bytes[0], 0xff);
    assert.equal(bytes[1], 0xd8);
    assert.equal((await call('/products/nope/download')).status, 404);
  });
});

describe('clients, network and chat', () => {
  const upload = async (token, conversationId, kind, type, bytes) => {
    const r = await fetch(`${base}/api/conversations/${conversationId}/attachments/${kind}`, { method: 'PUT', headers: { 'Content-Type': type, Authorization: `Bearer ${token}` }, body: bytes });
    return { status: r.status, json: await r.json().catch(() => null) };
  };

  test('anyone can follow anyone; connected people chat, strangers get one message until they answer', async () => {
    const amina = await register('Amina Chat');
    const grace = await register('Grace Chat');
    const zed = await register('Zed Stranger');
    // Not connected: no direct chat.
    assert.equal((await call('/conversations', { token: zed.token, body: { userId: amina.id, text: 'hi' } })).status, 403);
    // Grace follows Amina: Grace is one of Amina's Clients, Amina is in Grace's Network.
    assert.equal((await call(`/follow/${amina.id}`, { token: grace.token, body: {} })).status, 200);
    assert.deepEqual((await call(`/profiles/${amina.id}/clients`)).json.map((p) => p.id), [grace.id]);
    assert.deepEqual((await call(`/profiles/${grace.id}/following`)).json.map((p) => p.id), [amina.id]);
    const profile = (await call(`/profiles/${grace.id}`, { token: amina.token })).json;
    assert.equal(profile.followsYou, true);
    assert.equal(profile.canMessage, true);
    // Grace writes first; Amina doesn't follow Grace back, so Grace waits for an answer after one message.
    const start = await call('/conversations', { token: grace.token, body: { userId: amina.id, text: 'Hello Amina!' } });
    assert.equal(start.status, 200);
    const c = start.json.id;
    assert.equal((await call(`/conversations/${c}/messages`, { token: grace.token, body: { text: 'Are you there?' } })).status, 403);
    assert.equal((await call(`/conversations/${c}/messages`, { token: amina.token, body: { text: 'Hi Grace' } })).status, 200);
    assert.equal((await call(`/conversations/${c}/messages`, { token: grace.token, body: { text: 'Great!' } })).status, 200);
    // The same chat whoever opens it.
    assert.equal((await call('/conversations', { token: amina.token, body: { userId: grace.id } })).json.id, c);
    const inbox = (await call('/conversations', { token: amina.token })).json.find((x) => x.id === c);
    assert.equal(inbox.kind, 'direct');
    assert.equal(inbox.other.id, grace.id);
    // A stranger can't read it.
    assert.equal((await call(`/conversations/${c}`, { token: zed.token })).status, 404);
  });

  test('photos and voice notes are private files behind signed links; messages can be unsent', async () => {
    const a = await register('Media Sender');
    const b = await register('Media Friend');
    await call(`/follow/${a.id}`, { token: b.token, body: {} });
    await call(`/follow/${b.id}`, { token: a.token, body: {} });
    const c = (await call('/conversations', { token: a.token, body: { userId: b.id } })).json.id;
    const sharp = (await import('sharp')).default;
    const png = await sharp({ create: { width: 40, height: 30, channels: 3, background: '#e21376' } }).png().toBuffer();
    const photo = await upload(a.token, c, 'image', 'image/png', png);
    assert.equal(photo.status, 200, JSON.stringify(photo.json));
    assert.equal(photo.json.attachment.kind, 'image');
    const file = await fetch(`${base}${photo.json.attachment.url}`);
    assert.equal(file.status, 200);
    assert.equal(file.headers.get('content-type'), 'image/jpeg');
    // A changed signature, or no signature: nothing.
    assert.equal((await fetch(`${base}${photo.json.attachment.url.replace(/s=[^&]+/, 's=forged')}`)).status, 404);
    assert.equal((await fetch(`${base}${photo.json.attachment.url.split('?')[0]}`)).status, 404);
    // Not a photo.
    assert.equal((await upload(a.token, c, 'image', 'image/png', Buffer.from('not a picture'))).status, 400);
    // A one-second voice note (made with ffmpeg) becomes an M4A.
    const { spawnSync: run } = await import('node:child_process');
    const wav = run('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=duration=1', '-f', 'wav', '-'], { maxBuffer: 10_000_000 }).stdout;
    const voice = await upload(b.token, c, 'voice', 'audio/wav', wav);
    assert.equal(voice.status, 200, JSON.stringify(voice.json));
    assert.equal(voice.json.attachment.kind, 'voice');
    assert.equal(voice.json.attachment.duration, 1);
    assert.equal((await fetch(`${base}${voice.json.attachment.url}`)).headers.get('content-type'), 'audio/mp4');
    // Someone outside the chat can't add to it.
    const z = await register('Media Outsider');
    assert.equal((await upload(z.token, c, 'image', 'image/png', png)).status, 404);
    // Unsend: gone for both, file deleted.
    assert.equal((await call(`/conversations/${c}/messages/${photo.json.id}`, { method: 'DELETE', token: b.token })).status, 404);
    assert.equal((await call(`/conversations/${c}/messages/${photo.json.id}`, { method: 'DELETE', token: a.token })).status, 200);
    const thread = (await call(`/conversations/${c}`, { token: b.token })).json.messages;
    assert.equal(thread.find((m) => m.id === photo.json.id).deleted, true);
    assert.equal((await fetch(`${base}${photo.json.attachment.url}`)).status, 404);
  });

  // Clearing is per account: your copy goes, the other person keeps theirs, and a new message brings the chat back.
  test('clearing a chat empties only your side, and a new message brings it back', async () => {
    const a = await register('Clear One');
    const b = await register('Clear Two');
    await call(`/follow/${a.id}`, { token: b.token, body: {} });
    const c = (await call('/conversations', { token: b.token, body: { userId: a.id, text: 'Hello' } })).json.id;
    await call(`/conversations/${c}/messages`, { token: a.token, body: { text: 'Hello back' } });
    assert.ok((await call('/conversations', { token: a.token })).json.some((x) => x.id === c));
    // The first person clears: his list and his thread empty.
    assert.equal((await call(`/conversations/${c}`, { method: 'DELETE', token: a.token })).status, 200);
    assert.equal((await call('/conversations', { token: a.token })).json.some((x) => x.id === c), false);
    assert.equal((await call(`/conversations/${c}`, { token: a.token })).json.messages.length, 0);
    // The other side still has everything: clearing never deletes the other person's copy.
    assert.equal((await call(`/conversations/${c}`, { token: b.token })).json.messages.length, 2);
    assert.ok((await call('/conversations', { token: b.token })).json.some((x) => x.id === c));
    // Someone outside the chat can't clear it.
    const outsider = await register('Clear Outsider');
    assert.equal((await call(`/conversations/${c}`, { method: 'DELETE', token: outsider.token })).status, 404);
    // A new message brings the chat back, with only what arrived after the clear.
    await new Promise((r) => setTimeout(r, 5));
    await call(`/conversations/${c}/messages`, { token: b.token, body: { text: 'Still there?' } });
    const back = (await call(`/conversations/${c}`, { token: a.token })).json;
    assert.deepEqual(back.messages.map((m) => m.text), ['Still there?']);
  });
});

describe('notifications', () => {
  test('a notification can be deleted, or all of them, and only this account’s are touched', async () => {
    const a = await register('Notify Me');
    const b = await register('Notify Other');
    // Every new account starts with a welcome notification; empty both lists first so the counts below are the
    // ones this test puts there (and clearing all is proved on the way).
    assert.equal((await call('/me/notifications', { method: 'DELETE', token: a.token })).status, 200);
    assert.equal((await call('/me/notifications', { method: 'DELETE', token: b.token })).status, 200);
    assert.deepEqual((await call('/me/notifications', { token: a.token })).json, []);
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(join(data, 'saligue.db'));
    const put = (id, userId, title) => db.prepare('insert into notifications (id, user_id, type, title, body, link, read, created_at) values (?, ?, ?, ?, ?, ?, 0, ?)')
      .run(id, userId, 'account', title, '', null, new Date().toISOString());
    put('note-a1', a.id, 'One');
    put('note-a2', a.id, 'Two');
    put('note-b1', b.id, 'Other');
    db.close();
    // Signed out: an empty list, not an error (the bell has to work on every page).
    assert.deepEqual((await call('/me/notifications')).json, []);
    assert.equal((await call('/me/notifications', { token: a.token })).json.length, 2);
    // Deleting someone else's notification answers the same but leaves it alone.
    assert.equal((await call('/me/notifications/note-a1', { method: 'DELETE', token: b.token })).status, 200);
    assert.equal((await call('/me/notifications', { token: a.token })).json.length, 2);
    assert.deepEqual((await call('/me/notifications', { token: b.token })).json.map((n) => n.id), ['note-b1']);
    // Your own: gone, and the rest untouched.
    assert.equal((await call('/me/notifications/note-a1', { method: 'DELETE', token: a.token })).status, 200);
    assert.deepEqual((await call('/me/notifications', { token: a.token })).json.map((n) => n.id), ['note-a2']);
    // Clear all: this account only.
    assert.equal((await call('/me/notifications', { method: 'DELETE', token: a.token })).status, 200);
    assert.equal((await call('/me/notifications', { token: a.token })).json.length, 0);
    assert.equal((await call('/me/notifications', { token: b.token })).json.length, 1);
  });
});

describe('data protection, and who moves users’ money', () => {
  const mainAdmin = async (name) => {
    const a = await register(name);
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(join(data, 'saligue.db'));
    db.prepare('update users set admin = 1, two_factor = 1, admin_level = 1 where id = ?').run(a.id);
    db.close();
    return a;
  };

  test('the public page says who is responsible, what is processed and who pays — without leaking the licence', async () => {
    const r = await call('/compliance');
    assert.equal(r.status, 200);
    assert.ok(r.json.controller.name);
    assert.equal(typeof r.json.controller.registered, 'boolean');
    assert.ok(r.json.processing.length >= 8, 'every purpose is listed');
    assert.ok(r.json.processing.every((p) => p.what && p.why && p.kept && p.where), 'each row says what, why, how long and where');
    assert.ok(r.json.dpia.risks.length >= 4, 'the try-on risks are assessed');
    assert.ok(r.json.dpia.risks.every((x) => x.risk && x.measures.length && x.residual), 'each risk says what answers it and what remains');
    assert.equal(typeof r.json.payouts.open, 'boolean');
    // The licence reference is an internal control, never published.
    assert.equal(r.json.payouts.licence, undefined);
  });

  test('only an admin with the policies right may read or change it', async () => {
    const shopper = await register('Data Visitor');
    assert.equal((await call('/admin/compliance', { token: shopper.token })).status, 403);
    assert.equal((await call('/admin/compliance', { method: 'PUT', token: shopper.token, body: { payouts: { mode: 'off' } } })).status, 403);
    // No session at all is refused with 403 by requireAdmin, like every admin route: an anonymous call has no
    // admin right, and the security watch counts that 403 as an attempt on admin functions (security.mjs adminDenied).
    assert.equal((await call('/admin/compliance', { method: 'PUT', body: { payouts: { mode: 'off' } } })).status, 403);
  });

  test('the registration number is published only once it is recorded, and a broken contact is refused', async () => {
    const admin = await mainAdmin('Controller Admin');
    const bad = await call('/admin/compliance', { method: 'PUT', token: admin.token, body: { controller: { dpoEmail: 'not-an-email' } } });
    assert.equal(bad.json.error.code, 'invalid_email');
    const noName = await call('/admin/compliance', { method: 'PUT', token: admin.token, body: { controller: { name: '  ' } } });
    assert.equal(noName.json.error.code, 'invalid_name');
    assert.equal((await call('/admin/compliance', { method: 'PUT', token: admin.token, body: { controller: { registrationNumber: 'DP/2026/0042', registeredAt: '2026-11-04', dpoName: 'Data desk', dpoEmail: 'data@example.com', lastReview: '2026-11-04' } } })).status, 200);
    const pub = (await call('/compliance')).json;
    assert.equal(pub.controller.registrationNumber, 'DP/2026/0042');
    assert.equal(pub.controller.registered, true);
    assert.equal(pub.controller.dpoEmail, 'data@example.com');
    assert.equal(pub.dpia.reviewedAt, '2026-11-04');
  });

  test('a payout is refused for the right reason, and sent only when the answer is complete', async () => {
    const admin = await mainAdmin('Payout Admin');
    const earner = await register('Payout Earner');
    // A payout waiting to be sent, inserted the way the monthly job creates one.
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(join(data, 'saligue.db'));
    const id = `po-${Math.random().toString(36).slice(2, 10)}`;
    db.prepare("insert into payouts (id, user_id, period, amount, breakdown, status, created_at) values (?, ?, '2026-11', 5, '{}', 'pending', ?)").run(id, earner.id, new Date().toISOString());
    db.close();
    const send = () => call(`/admin/payouts/${id}/paid`, { token: admin.token, body: { reference: 'MM9' } });

    // An invalid choice of payer is refused before it is saved.
    assert.equal((await call('/admin/compliance', { method: 'PUT', token: admin.token, body: { payouts: { mode: 'everyone' } } })).json.error.code, 'invalid_mode');
    assert.equal((await call('/admin/compliance', { method: 'PUT', token: admin.token, body: { payouts: { mode: 'partner', partner: '' } } })).json.error.code, 'partner_missing');

    await call('/admin/compliance', { method: 'PUT', token: admin.token, body: { payouts: { mode: 'off' } } });
    assert.equal((await send()).json.error.code, 'payouts_closed');

    await call('/admin/compliance', { method: 'PUT', token: admin.token, body: { payouts: { mode: 'partner', partner: 'Test Mobile Money aggregator', requireIdentity: true } } });
    assert.equal((await send()).json.error.code, 'identity_required');

    await call('/admin/compliance', { method: 'PUT', token: admin.token, body: { payouts: { requireIdentity: false, monthlyCap: 1 } } });
    assert.equal((await send()).json.error.code, 'monthly_cap');

    await call('/admin/compliance', { method: 'PUT', token: admin.token, body: { payouts: { monthlyCap: 0 } } });
    assert.equal((await send()).status, 200);
    // Paid once only, ever.
    assert.equal((await send()).json.error.code, 'already_paid');
    // The admin queues say the same thing, so nobody presses a button that cannot work.
    const shares = (await call('/admin/shares', { token: admin.token })).json;
    assert.equal(shares.payout.open, true);
    assert.equal(shares.payout.payer, 'Test Mobile Money aggregator');
    assert.equal((await call('/admin/tips', { token: admin.token })).json.payout.open, true);
  });
});

describe('stories', () => {
  const photo = `data:image/jpeg;base64,${Buffer.from('a small jpeg stands in here').toString('base64')}`;

  test('a status needs a photo or words, and it clears itself after a day', async () => {
    const a = await register('Story Teller');

    const empty = await call('/stories', { token: a.token, body: { kind: 'image' } });
    assert.equal(empty.status, 400);
    assert.equal(empty.json.error.code, 'missing_photo');

    const nothing = await call('/stories', { token: a.token, body: { kind: 'text', caption: '   ' } });
    assert.equal(nothing.status, 400);
    assert.equal(nothing.json.error.code, 'missing_text');

    const guest = await call('/auth/guest', { body: {} });
    assert.equal((await call('/stories', { token: guest.json.token, body: { kind: 'text', caption: 'Hi' } })).status, 401, 'a guest has no status to post');

    const made = await call('/stories', { token: a.token, body: { kind: 'text', caption: 'New arrivals today', background: '#065f46' } });
    assert.equal(made.status, 200, JSON.stringify(made.json));
    assert.equal(made.json.story.kind, 'text');
    assert.equal(made.json.story.background, '#065f46');
    const hours = (new Date(made.json.story.expiresAt) - new Date(made.json.story.createdAt)) / 3_600_000;
    assert.equal(Math.round(hours), 24, 'a story goes by itself after 24 hours');

    const mine = await call('/stories', { token: a.token });
    assert.equal(mine.json.groups[0].user.id, a.id, 'your own ring comes first');
    assert.ok(mine.json.groups[0].stories.some((s) => s.id === made.json.story.id));

    // A day later it is gone: anything past its expiry is cleared as the list is read.
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(join(data, 'saligue.db'));
    db.prepare('update stories set expires_at = ? where id = ?').run(new Date(Date.now() - 1000).toISOString(), made.json.story.id);
    db.close();
    const later = await call('/stories', { token: a.token });
    assert.ok(!later.json.groups.some((g) => g.stories.some((s) => s.id === made.json.story.id)), 'it is no longer there');
  });

  test('a photo becomes a file, only people who follow you see it, and watching is counted for you', async () => {
    const shop = await register('Story Shop', 'seller');
    const client = await register('Story Client');
    const stranger = await register('Story Stranger');

    const made = await call('/stories', { token: shop.token, body: { kind: 'image', media: photo, caption: 'Fresh in' } });
    assert.equal(made.status, 200, JSON.stringify(made.json));
    assert.match(made.json.story.media, /^\/media\/[a-f0-9]{32}\.jpg$/, 'the photo is kept as a file, not a row of base64');

    const before = await call('/stories', { token: stranger.token });
    assert.ok(!before.json.groups.some((g) => g.user.id === shop.id), 'a stranger does not see it');

    assert.equal((await call(`/follow/${shop.id}`, { token: client.token, body: {} })).json.following, true);
    const after = await call('/stories', { token: client.token });
    const group = after.json.groups.find((g) => g.user.id === shop.id);
    assert.ok(group, 'a follower does');
    assert.equal(group.stories[0].seen, false);
    assert.equal(group.unseen, 1);

    assert.equal((await call(`/stories/${made.json.story.id}/seen`, { token: client.token, body: {} })).status, 200);
    const again = await call('/stories', { token: client.token });
    assert.equal(again.json.groups.find((g) => g.user.id === shop.id).stories[0].seen, true);

    const owned = await call('/stories', { token: shop.token });
    assert.equal(owned.json.groups.find((g) => g.user.id === shop.id).stories[0].views, 1, 'the shop sees that one person watched');
    assert.equal(after.json.groups.find((g) => g.user.id === shop.id).stories[0].views, undefined, 'nobody else sees that number');
  });

  test('a reply reaches the author, and only the author can take a story down', async () => {
    const author = await register('Story Author');
    const fan = await register('Story Fan');
    assert.equal((await call(`/follow/${author.id}`, { token: fan.token, body: {} })).json.following, true);

    const made = await call('/stories', { token: author.token, body: { kind: 'text', caption: 'Trying something new' } });
    assert.equal((await call(`/stories/${made.json.story.id}/reply`, { token: fan.token, body: { text: 'Love this' } })).status, 200);

    const inbox = await call('/me/notifications', { token: author.token });
    const list = Array.isArray(inbox.json) ? inbox.json : [];
    assert.ok(list.some((n) => n.type === 'story_reply' && n.body === 'Love this'), 'it arrived as a notification');

    assert.equal((await call(`/stories/${made.json.story.id}`, { method: 'DELETE', token: fan.token })).status, 403);
    assert.equal((await call(`/stories/${made.json.story.id}`, { method: 'DELETE', token: author.token })).status, 200);
    const gone = await call('/stories', { token: author.token });
    assert.ok(!gone.json.groups.some((g) => g.stories.some((s) => s.id === made.json.story.id)));
  });

  test('a status can be about an item, and taps straight onto it', async () => {
    const shop = await register('Status Shop', 'seller');
    const [item] = (await call('/products?limit=1')).json;

    const made = await call('/stories', { token: shop.token, body: { kind: 'text', caption: 'Try this one', productId: item.id } });
    assert.equal(made.status, 200, JSON.stringify(made.json));
    assert.equal(made.json.story.product.id, item.id, 'the item travels with the story');
    assert.equal(made.json.story.product.name, item.name);
    assert.equal(typeof made.json.story.product.price, 'number');

    // The ring is drawn from the same list, so the item is there for whoever may watch it.
    const mine = await call('/stories', { token: shop.token });
    const story = mine.json.groups.find((g) => g.user.id === shop.id).stories.find((s) => s.id === made.json.story.id);
    assert.equal(story.product.id, item.id);

    // An item that is no longer on Saligue is refused instead of leaving a status that opens nothing.
    const unknown = await call('/stories', { token: shop.token, body: { kind: 'text', caption: 'Gone', productId: 'no-such-item' } });
    assert.equal(unknown.status, 404);
    assert.equal(unknown.json.error.code, 'no_item');
  });

  test('a voice status becomes one small M4A that every phone can play', async () => {
    const shop = await register('Voice Shop', 'seller');
    // A second of sound, written the way a phone's microphone writes one (the same trick the chat test uses).
    const wav = spawnSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=duration=1', '-f', 'wav', '-'], { maxBuffer: 10_000_000 }).stdout;
    const recording = `data:audio/wav;base64,${wav.toString('base64')}`;

    const made = await call('/stories', { token: shop.token, body: { kind: 'voice', media: recording, caption: 'Listen to this', background: '#4c1d95' } });
    assert.equal(made.status, 200, JSON.stringify(made.json));
    assert.equal(made.json.story.kind, 'voice');
    assert.match(made.json.story.media, /^\/media\/[a-f0-9]{32}\.m4a$/, 'the recording is kept as an M4A, not a row of base64');
    assert.equal(made.json.story.seconds, 1, 'how long it runs travels with it, so the player knows when to move on');
    assert.equal(made.json.story.caption, 'Listen to this');

    // It plays: an iPhone will not start a sound it cannot ask for in pieces, so Range requests answer.
    const played = await fetch(`${base}${made.json.story.media}`);
    assert.equal(played.status, 200);
    assert.equal(played.headers.get('content-type'), 'audio/mp4');
    assert.equal(played.headers.get('accept-ranges'), 'bytes');
    const piece = await fetch(`${base}${made.json.story.media}`, { headers: { Range: 'bytes=0-99' } });
    assert.equal(piece.status, 206, 'a voice note has to be streamable to play on a phone');

    // The ring draws it like any other status.
    const mine = await call('/stories', { token: shop.token });
    const story = mine.json.groups.find((g) => g.user.id === shop.id).stories.find((s) => s.id === made.json.story.id);
    assert.equal(story.kind, 'voice');
    assert.equal(story.seconds, 1);

    // Nothing recorded, or something that is not a sound: refused, so no silent status is ever posted.
    const empty = await call('/stories', { token: shop.token, body: { kind: 'voice' } });
    assert.equal(empty.status, 400);
    assert.equal(empty.json.error.code, 'missing_voice');
    const rubbish = await call('/stories', { token: shop.token, body: { kind: 'voice', media: `data:audio/wav;base64,${Buffer.from('not a sound').toString('base64')}` } });
    assert.equal(rubbish.status, 400, 'a file that is not a sound is refused');
    assert.equal(rubbish.json.error.code, 'invalid_voice');

    // And it is the speaker's own: it is in the export with an address that plays, and it goes with the account.
    const exported = await call('/auth/me/export', { token: shop.token });
    const kept = exported.json.stories.find((s) => s.media === made.json.story.media);
    assert.ok(kept, 'the voice status is in the data export');
    assert.equal(kept.seconds, 1);
  });
});

// Space is given back: a photo, video or voice note is removed when nothing shows it any more — and never
// while something still does (media.mjs). This is what keeps data/media/ from growing with everything ever posted.
describe('deleted things take their files with them', () => {
  const picture = (text) => `data:image/jpeg;base64,${Buffer.from(text).toString('base64')}`;

  test('one photo used by two statuses goes only when the last status goes', async () => {
    const shop = await register('Shared Photo Shop', 'seller');
    const photo = picture('the same shirt, posted twice');

    const first = await call('/stories', { token: shop.token, body: { kind: 'image', media: photo } });
    const second = await call('/stories', { token: shop.token, body: { kind: 'image', media: photo } });
    assert.equal(first.status, 200, JSON.stringify(first.json));
    assert.equal(first.json.story.media, second.json.story.media, 'one picture is kept as one file');
    assert.match(first.json.story.media, /^\/media\/[a-f0-9]{32}\.jpg$/);
    const link = first.json.story.media;
    assert.equal((await fetch(`${base}${link}`)).status, 200);

    // The first status goes: the picture stays, because the second one still shows it.
    assert.equal((await call(`/stories/${first.json.story.id}`, { method: 'DELETE', token: shop.token })).status, 200);
    assert.equal((await fetch(`${base}${link}`)).status, 200, 'a file another status still shows is never taken away');

    // The last one goes: nothing points at the file any more, so it goes too.
    assert.equal((await call(`/stories/${second.json.story.id}`, { method: 'DELETE', token: shop.token })).status, 200);
    assert.equal((await fetch(`${base}${link}`)).status, 404, 'nothing points at it, so it is removed');
  });

  test('a status that goes by itself takes its photo with it', async () => {
    const shop = await register('Expiring Photo Shop', 'seller');
    const made = await call('/stories', { token: shop.token, body: { kind: 'image', media: picture('gone in 24 hours') } });
    const link = made.json.story.media;
    assert.equal((await fetch(`${base}${link}`)).status, 200);

    // The 24 hours are up: reading the ring clears the story (and its file).
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(join(data, 'saligue.db'));
    db.prepare('update stories set expires_at = ? where id = ?').run(new Date(Date.now() - 1000).toISOString(), made.json.story.id);
    db.close();
    await call('/stories', { token: shop.token });
    assert.equal((await fetch(`${base}${link}`)).status, 404, 'an expired status leaves nothing behind');
  });

  test('a new profile photo takes the old file with it', async () => {
    const person = await register('Changing Photo', 'buyer');
    const before = await call('/auth/me', { method: 'PATCH', token: person.token, body: { avatar: picture('the old face') } });
    assert.equal(before.status, 200, JSON.stringify(before.json));
    const old = (await call('/auth/me', { token: person.token })).json.user.avatar;
    assert.match(old, /^\/media\/[a-f0-9]{32}\.jpg$/);
    assert.equal((await fetch(`${base}${old}`)).status, 200);

    const after = await call('/auth/me', { method: 'PATCH', token: person.token, body: { avatar: picture('the new face') } });
    assert.equal(after.status, 200, JSON.stringify(after.json));
    const now = (await call('/auth/me', { token: person.token })).json.user.avatar;
    assert.notEqual(now, old, 'the profile shows the new photo');
    assert.equal((await fetch(`${base}${now}`)).status, 200);
    assert.equal((await fetch(`${base}${old}`)).status, 404, 'the photo nobody shows any more is removed');

    // Asking for the same photo again keeps it: it is still what the account shows.
    const same = await call('/auth/me', { method: 'PATCH', token: person.token, body: { avatar: picture('the new face') } });
    assert.equal(same.status, 200);
    assert.equal((await call('/auth/me', { token: person.token })).json.user.avatar, now);
    assert.equal((await fetch(`${base}${now}`)).status, 200, 'a photo still in use is never removed');
  });
});

// A live's replay is named after the live (live-<id>.mp4) instead of by its own bytes, and it has to be served
// like every other file — otherwise a replay exists on disk and no phone can play it.
describe('live replays', () => {
  test('a replay named after its live is served like any other file', async () => {
    const { mkdirSync, writeFileSync } = await import('node:fs');
    const media = join(data, 'media');
    mkdirSync(media, { recursive: true });
    writeFileSync(join(media, 'live-8f3c1d2b-replay.mp4'), 'not really a video, but a real file');
    writeFileSync(join(media, 'live-8f3c1d2b-replay.jpg'), 'not really a picture either');

    const video = await fetch(`${base}/media/live-8f3c1d2b-replay.mp4`);
    assert.equal(video.status, 200, 'a replay plays instead of being refused at its own address');
    assert.equal(video.headers.get('content-type'), 'video/mp4');
    assert.equal(video.headers.get('accept-ranges'), 'bytes', 'a replay can be seeked');
    assert.equal((await fetch(`${base}/media/live-8f3c1d2b-replay.jpg`)).status, 200, 'and so can its cover');

    // Everything that is not a name this server writes is still refused.
    assert.equal((await fetch(`${base}/media/other-file.mp4`)).status, 404);
    assert.equal((await fetch(`${base}/media/..%2Fsaligue.db`)).status, 404, 'a link can never reach another folder');
  });
});

// The four additions borrowed from chat apps, exercised over HTTP rather than read out of the source: a list that is
// not read when the bar is drawn, a mute that only hides one screen, an archive that quietly deletes, or a forward
// that makes two messages share a file, would each look fine on screen and lose something real.
describe('close friends, muted rings, archived chats and forwarded messages', () => {
  /** A file put into a chat the way the app uploads one (a PUT of the bytes, not JSON). */
  const attach = async (token, conversationId, kind, type, bytes) => {
    const r = await fetch(`${base}/api/conversations/${conversationId}/attachments/${kind}`, { method: 'PUT', headers: { 'Content-Type': type, Authorization: `Bearer ${token}` }, body: bytes });
    return { status: r.status, json: await r.json().catch(() => null) };
  };
  /** Is this author's ring in that account's bar at all? */
  const shows = async (who, authorId) => (await call('/stories', { token: who.token })).json.groups.some((g) => g.user.id === authorId);

  test('a status kept to close friends reaches that list and nobody else, and a muted ring leaves the bar', async () => {
    const author = await register('Close Author');
    const onList = await register('Close Onlist');
    const outside = await register('Close Outside');
    const stranger = await register('Close Stranger');
    for (const fan of [onList, outside]) assert.equal((await call(`/follow/${author.id}`, { token: fan.token, body: {} })).json.following, true);

    // Who may be put on the list: someone this account is connected to, and never itself.
    assert.equal((await call('/close-friends')).status, 401, 'a list needs an account');
    const candidates = (await call('/close-friends', { token: author.token })).json;
    assert.deepEqual(candidates.people.map((p) => p.id).sort(), [onList.id, outside.id].sort(), 'only connected people can be picked');
    assert.deepEqual(candidates.friends, [], 'nobody is on the list to begin with');
    const foreign = await call(`/close-friends/${stranger.id}`, { token: author.token, body: { in: true } });
    assert.equal(foreign.status, 403, 'a stranger cannot be put on the list');
    assert.equal(foreign.json.error.code, 'not_connected');
    assert.equal((await call(`/close-friends/${author.id}`, { token: author.token, body: { in: true } })).status, 400, 'and neither can the account itself');
    assert.deepEqual((await call(`/close-friends/${onList.id}`, { token: author.token, body: { in: true } })).json, { ok: true, in: true });
    assert.deepEqual((await call('/close-friends', { token: author.token })).json.friends.map((p) => p.id), [onList.id]);

    // The status itself: the list sees it, another follower does not, and the author always does.
    const kept = await call('/stories', { token: author.token, body: { kind: 'text', caption: 'just a few of you', audience: 'close' } });
    assert.equal(kept.status, 200, JSON.stringify(kept.json));
    assert.equal(kept.json.story.audience, 'close', 'who it is for travels back to the app');
    assert.equal(await shows(onList, author.id), true);
    assert.equal(await shows(outside, author.id), false, 'a follower who is not on the list never sees it');
    assert.equal(await shows(author, author.id), true, 'the author always sees their own');

    // The list is read every time the bar is drawn, not copied when the status is posted: taken off the list, the
    // status goes with it.
    assert.deepEqual((await call(`/close-friends/${onList.id}`, { token: author.token, body: { in: false } })).json, { ok: true, in: false });
    assert.equal(await shows(onList, author.id), false);

    // A status for everyone: any follower sees it.
    const open = await call('/stories', { token: author.token, body: { kind: 'text', caption: 'for whoever follows me' } });
    assert.equal(open.json.story.audience, 'everyone', 'a status is for everyone unless it says otherwise');
    assert.equal(await shows(outside, author.id), true);

    // Muting: the whole ring leaves this account's bar, and it is this account alone that stops seeing it.
    assert.deepEqual((await call(`/stories/mute/${author.id}`, { token: outside.token, body: {} })).json, { ok: true, muted: true });
    assert.equal(await shows(outside, author.id), false);
    assert.equal(await shows(author, author.id), true, 'muting hides the ring from the person who muted, not from the author');
    // Nothing else changes: the statuses are still there, and the ring comes back marked unmuted when asked for again.
    assert.deepEqual((await call(`/stories/mute/${author.id}`, { token: outside.token, body: { muted: false } })).json, { ok: true, muted: false });
    const back = (await call('/stories', { token: outside.token })).json.groups.find((g) => g.user.id === author.id);
    assert.ok(back, 'the ring is back');
    assert.equal(back.user.muted, false);
    assert.equal(back.stories.length, 1, 'the close-friends status stayed hidden, the open one is there');
    assert.equal((await call(`/stories/mute/${author.id}`, { token: author.token, body: {} })).status, 400, 'a ring of one’s own cannot be muted');
    assert.equal((await call('/stories/mute/no-such-account', { token: outside.token, body: {} })).status, 404);
  });

  test('archiving puts a chat away for one side only, and a forward copies words rather than files', async () => {
    const a = await register('Archive One');
    const b = await register('Archive Two');
    const outsider = await register('Archive Outsider');
    await call(`/follow/${a.id}`, { token: b.token, body: {} });
    const chat = (await call('/conversations', { token: b.token, body: { userId: a.id, text: 'Hello from B' } })).json.id;
    const reply = (await call(`/conversations/${chat}/messages`, { token: a.token, body: { text: 'Hello from A' } })).json;
    assert.equal(reply.forwarded, false, 'an ordinary message is not marked');

    // Archiving: out of this account's list, still readable, and the other side is not touched.
    assert.deepEqual((await call(`/conversations/${chat}/archive`, { token: a.token, body: { archived: true } })).json, { ok: true, archived: true });
    assert.equal((await call('/conversations', { token: a.token })).json.find((x) => x.id === chat).archived, true);
    assert.equal((await call('/conversations', { token: b.token })).json.find((x) => x.id === chat).archived, false, 'the other person’s list does not change');
    const readable = (await call(`/conversations/${chat}`, { token: a.token })).json.messages.map((m) => m.text).sort();
    assert.deepEqual(readable, ['Hello from A', 'Hello from B'], 'archiving deletes nothing');
    // Asking twice is harmless, and it comes back when it is asked for again.
    assert.deepEqual((await call(`/conversations/${chat}/archive`, { token: a.token, body: { archived: true } })).json, { ok: true, archived: true });
    assert.deepEqual((await call(`/conversations/${chat}/archive`, { token: a.token, body: { archived: false } })).json, { ok: true, archived: false });
    assert.equal((await call('/conversations', { token: a.token })).json.find((x) => x.id === chat).archived, false);
    assert.equal((await call(`/conversations/${chat}/archive`, { token: outsider.token, body: {} })).status, 404, 'a chat this account is not in cannot be put away');

    // Forwarding needs somewhere to forward to: a second chat of the same account.
    await call(`/follow/${a.id}`, { token: outsider.token, body: {} });
    await call(`/follow/${outsider.id}`, { token: a.token, body: {} });
    const other = (await call('/conversations', { token: a.token, body: { userId: outsider.id } })).json.id;
    const copy = await call(`/conversations/${other}/forward`, { token: a.token, body: { messageId: reply.id } });
    assert.equal(copy.status, 200, JSON.stringify(copy.json));
    assert.equal(copy.json.forwarded, true, 'the copy says it was forwarded');
    assert.equal(copy.json.text, 'Hello from A');
    assert.equal(copy.json.attachment, null);
    const thread = (await call(`/conversations/${other}`, { token: outsider.token })).json.messages;
    assert.equal(thread.filter((m) => m.forwarded).length, 1, 'and the person receiving it sees the mark');
    // Forwarding copies: the chat it came from still has both messages.
    assert.equal((await call(`/conversations/${chat}`, { token: a.token })).json.messages.length, 2);

    // An item travels with the copy as well, which is how a shop passes an item on.
    const [item] = (await call('/products?limit=1')).json;
    const about = (await call(`/conversations/${chat}/messages`, { token: b.token, body: { productId: item.id } })).json;
    const itemCopy = await call(`/conversations/${chat}/forward`, { token: b.token, body: { messageId: about.id } });
    assert.equal(itemCopy.status, 200, JSON.stringify(itemCopy.json));
    assert.equal(itemCopy.json.productId, item.id, 'the item it was about goes with it');

    // A message in a chat this account is not part of can never be forwarded — even though the chat it is being
    // copied into is its own.
    assert.equal((await call(`/conversations/${other}/forward`, { token: outsider.token, body: { messageId: reply.id } })).status, 404, 'an outsider cannot forward from a chat they are not in');

    // A message that is only a file has nothing to carry, so it is refused instead of forwarded empty: the file
    // belongs to the message it was sent with, and unsending that one deletes it outright.
    const sharp = (await import('sharp')).default;
    const png = await sharp({ create: { width: 20, height: 20, channels: 3, background: '#1a7f5a' } }).png().toBuffer();
    const photo = await attach(b.token, chat, 'image', 'image/png', png);
    assert.equal(photo.status, 200, JSON.stringify(photo.json));
    const nothing = await call(`/conversations/${chat}/forward`, { token: b.token, body: { messageId: photo.json.id } });
    assert.equal(nothing.status, 400);
    assert.equal(nothing.json.error.code, 'nothing_to_forward');
    assert.equal((await fetch(`${base}${photo.json.attachment.url}`)).status, 200, 'the photo stays where it was sent');

    // Unsend the original: the copy already sent is untouched, because the two never shared a file.
    assert.equal((await call(`/conversations/${chat}/messages/${reply.id}`, { method: 'DELETE', token: a.token })).status, 200);
    const gone = await call(`/conversations/${other}/forward`, { token: a.token, body: { messageId: reply.id } });
    assert.equal(gone.status, 400, 'an unsent message cannot be forwarded');
    assert.equal(gone.json.error.code, 'gone');
    assert.equal((await call(`/conversations/${other}`, { token: outsider.token })).json.messages.find((m) => m.forwarded).text, 'Hello from A', 'the copy outlives the message it was copied from');
  });
});

// Sessions, and what an answer is allowed to be kept as. The database holds only a hash of each session token, so
// a copy of the database cannot be turned into someone's sign-in — the rule the password-reset links already
// follow. Sessions made before that change keep working, and are stored as a hash the first time they are used.
describe('sessions and answers', () => {
  let database;
  /** The same database the test server writes (read from this process: the file is in a temporary folder). */
  const openDb = async () => {
    if (!database) {
      process.env.SALIGUE_DATA = data;
      database = (await import('../server/db.mjs')).db;
    }
    return database;
  };
  const sha256 = async (value) => (await import('node:crypto')).createHash('sha256').update(value).digest('hex');
  after(() => database?.close());

  test('the sign-in token is not kept in the database as it is', async () => {
    const person = await register('Session Hashed');
    const db = await openDb();
    const rows = db.prepare('select token from sessions where user_id = ?').all(person.id);
    assert.equal(rows.length, 1, 'signing up made one session');
    assert.notEqual(rows[0].token, person.token, 'the token itself is not in the database');
    assert.equal(rows[0].token, await sha256(person.token), 'its SHA-256 is');
    assert.equal((await call('/auth/me', { token: person.token })).status, 200, 'and the token still signs in');
  });

  test('a session stored the old way still works, and is stored as a hash from then on', async () => {
    const person = await register('Session Older');
    const db = await openDb();
    const older = `older-${Math.random().toString(36).slice(2)}-${Date.now()}`;
    db.prepare('insert into sessions (token, user_id, created_at) values (?, ?, ?)').run(older, person.id, new Date().toISOString());
    assert.equal((await call('/auth/me', { token: older })).status, 200, 'the old session signs in');
    const stored = db.prepare('select token from sessions where user_id = ?').all(person.id).map((r) => r.token);
    assert.equal(stored.includes(older), false, 'it is no longer kept as it was');
    assert.ok(stored.includes(await sha256(older)), 'it is kept as a hash now');
    assert.equal((await call('/auth/me', { token: older })).status, 200, 'and it keeps working');
    // Signing out removes it, in whichever form it is held (signing up left its own session behind, so the
    // account having no sessions at all is not what is being checked here).
    assert.equal((await call('/auth/logout', { token: older, body: {} })).status, 200);
    const left = db.prepare('select token from sessions where user_id = ?').all(person.id).map((r) => r.token);
    assert.equal(left.includes(older), false, 'the row that held the token is gone');
    assert.equal(left.includes(await sha256(older)), false, 'and so is the row that held its hash');
  });

  test('asking for a guest account again keeps the same account, with a session of its own', async () => {
    const first = await call('/auth/guest', { body: {} });
    assert.equal(first.status, 200);
    assert.equal(first.json.created, true, 'the first ask makes the account');

    // Re-opening the app must not leave an empty account (and a session) behind every time.
    const again = await call('/auth/guest', { token: first.json.token, body: {} });
    assert.equal(again.status, 200);
    assert.equal(again.json.created, false, 'nothing was created the second time');
    assert.equal(again.json.user.id, first.json.user.id, 'the same guest account comes back');
    assert.notEqual(again.json.token, first.json.token, 'with a session of its own');
    assert.equal((await call('/auth/me', { token: again.json.token })).status, 200);
    assert.equal((await call('/auth/me', { token: first.json.token })).status, 200, 'and the session it had still works');
    // Still a guest: browsing works, posting does not.
    assert.equal((await call('/stories', { token: again.json.token, body: { kind: 'text', caption: 'Hi' } })).status, 401);
  });

  test('sessions are swept by age, and one account keeps only the newest few', async () => {
    const person = await register('Session Many');
    const db = await openDb();
    // One from 70 days ago: past the 60 the app keeps, so it must not sit in the table for ever.
    const stale = 'session-past-its-time';
    db.prepare('insert into sessions (token, user_id, created_at) values (?, ?, ?)').run(stale, person.id, new Date(Date.now() - 70 * 86_400_000).toISOString());

    // Signing in on one device after another: each makes a session, and the table must not grow with every visit.
    let last;
    for (let i = 0; i < 21; i++) last = await call('/auth/login', { body: { email: person.user.email, password: 'Test12345!' } });
    const kept = db.prepare('select token from sessions where user_id = ?').all(person.id).map((r) => r.token);
    assert.equal(kept.includes(stale), false, 'a session past its 60 days is swept when the next one is made');
    assert.equal(kept.length, 20, 'one account keeps the newest twenty sessions, no more');
    // The cap drops the oldest, never the one just made.
    assert.equal((await call('/auth/me', { token: last.json.token })).status, 200, 'the session just made still signs in');
  });

  test('a stored password this server did not write is a refusal, not a server error', async () => {
    const person = await register('Session Broken');
    const db = await openDb();
    db.prepare('update users set password_hash = ? where id = ?').run('not-a-hash', person.id);
    const r = await call('/auth/login', { body: { email: person.user.email, password: 'Test12345!' } });
    assert.equal(r.status, 401, JSON.stringify(r.json));
    assert.equal(r.json.error.code, 'invalid_credentials');
  });

  test('an answer is not sniffed into another type, and cannot be kept by a cache', async () => {
    const r = await call('/health');
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(r.headers.get('cache-control'), 'no-store');
    // Also on the answer that carries a session token.
    const signedIn = await call('/auth/login', { body: { email: (await register('Session Fresh')).user.email, password: 'Test12345!' } });
    assert.equal(signedIn.status, 200, JSON.stringify(signedIn.json));
    assert.equal(signedIn.headers.get('cache-control'), 'no-store');
  });
});

describe('the Android app download', () => {
  test('a resumed download only continues the same build', async () => {
    mkdirSync(join(data, 'downloads'), { recursive: true });
    writeFileSync(join(data, 'downloads', 'saligue.apk'), Buffer.from('0123456789'.repeat(10)));
    const full = await fetch(`${base}/download/saligue.apk`);
    assert.equal(full.status, 200);
    const etag = full.headers.get('etag');
    assert.ok(etag, 'each build carries a tag');
    await full.arrayBuffer();
    // The same build: the rest is sent.
    const resumed = await fetch(`${base}/download/saligue.apk`, { headers: { Range: 'bytes=40-', 'If-Range': etag } });
    assert.equal(resumed.status, 206);
    assert.equal((await resumed.arrayBuffer()).byteLength, 60);
    // A newer build since: the whole file again, never the tail of another build.
    const stale = await fetch(`${base}/download/saligue.apk`, { headers: { Range: 'bytes=40-', 'If-Range': '"old-build"' } });
    assert.equal(stale.status, 200);
    assert.equal((await stale.arrayBuffer()).byteLength, 100);
    const refused = await fetch(`${base}/download/saligue.apk`, { headers: { Range: 'bytes=40-', 'If-Match': '"old-build"' } });
    assert.equal(refused.status, 412, 'a download manager resuming another build is told to start over');
    await refused.arrayBuffer();
  });
});

// History: everything a person opened or scrolled past, in one list of their own (My Saligue → History). It is kept
// on the server so it survives a new phone, one entry per item, and the person can take anything out or clear it all.
describe('history', () => {
  test('what a person saw is kept in their own list, one entry per item, and they can remove it', async () => {
    const person = await register('History Reader');
    const stranger = await register('History Stranger');
    const [first, second] = (await call('/products')).json;
    assert.deepEqual((await call('/history', { token: person.token })).json, []);

    const posted = await call('/history', { token: person.token, body: { events: [{ productId: first.id }, { productId: second.id }] } });
    assert.equal(posted.status, 200, JSON.stringify(posted.json));
    assert.equal(posted.json.recorded, 2);

    // Watching the same item again counts on it and moves it to the top, instead of adding a second row.
    await call('/history', { token: person.token, body: { events: [{ productId: first.id }] } });
    let mine = (await call('/history', { token: person.token })).json;
    assert.deepEqual(mine.map((p) => p.id), [first.id, second.id], 'newest first');
    assert.equal(mine[0].times, 2, 'seen twice');
    assert.ok(mine[0].seenAt, 'with the time it was last on screen');
    assert.equal(mine[0].name, first.name, 'the item as the feed shows it');

    // It is theirs alone, and it is downloaded with the account.
    assert.deepEqual((await call('/history', { token: stranger.token })).json, [], 'nobody else has this list');
    const file = (await call('/auth/me/export', { token: person.token })).json;
    assert.equal(file.history.length, 2, 'the history goes with the account file');

    // One item out, then the whole list.
    assert.equal((await call(`/history/${first.id}`, { method: 'DELETE', token: person.token })).status, 200);
    mine = (await call('/history', { token: person.token })).json;
    assert.deepEqual(mine.map((p) => p.id), [second.id]);
    assert.equal((await call('/history', { method: 'DELETE', token: person.token })).status, 200);
    assert.deepEqual((await call('/history', { token: person.token })).json, []);
  });

  test('an item that does not exist is not recorded, and a visitor with no account keeps no list', async () => {
    const person = await register('History Ghost');
    const posted = await call('/history', { token: person.token, body: { events: [{ productId: 'no-such-item' }] } });
    assert.equal(posted.status, 200);
    assert.equal(posted.json.recorded, 0);
    assert.deepEqual((await call('/history', { token: person.token })).json, []);
    assert.deepEqual((await call('/history')).json, [], 'signed out, there is nothing to keep it for');
  });

  test('the list goes when the account goes', async () => {
    const person = await register('History Leaving');
    const [item] = (await call('/products')).json;
    await call('/history', { token: person.token, body: { events: [{ productId: item.id }] } });
    const { DatabaseSync } = await import('node:sqlite');
    const look = new DatabaseSync(join(data, 'saligue.db'), { readOnly: true });
    assert.equal(look.prepare('select count(*) as n from view_history where user_id = ?').get(person.id).n, 1);
    look.close();
    assert.equal((await call('/auth/me/delete', { token: person.token, body: { confirm: 'DELETE' } })).status, 200);
    const after = new DatabaseSync(join(data, 'saligue.db'), { readOnly: true });
    assert.equal(after.prepare('select count(*) as n from view_history where user_id = ?').get(person.id).n, 0, 'deleting the account deletes its history');
    after.close();
  });
});

// A % off on a post itself: the shopper sees the usual price crossed out and the lower one, and that lower price is
// what checkout charges. It must never be counted twice when the edit form sends the shown price back.
describe('discounts on posts', () => {
  test('a shop can put a % off an item: both prices are shown and the lower one is charged', async () => {
    const product = (await call('/products')).json.find((p) => !p.official && !p.deal && !p.discount && (p.stock == null || p.stock > 0));
    assert.ok(product, 'a plain item to discount');
    const shop = await sampleShop(product.id);
    const usual = product.price;

    assert.equal((await call(`/products/${product.id}`, { method: 'PATCH', token: shop.token, body: { discountPercent: 25 } })).status, 200);
    const deal = (await call(`/products/${product.id}`)).json;
    assert.equal(deal.discount.percent, 25);
    assert.equal(deal.discount.was, usual, 'the usual price is kept, so it can be shown crossed out');
    assert.equal(deal.price, Math.round(usual * 0.75 * 100) / 100, 'the shopper pays 25% less');

    // The edit form sends the price it was shown back: that never becomes the usual price.
    await call(`/products/${product.id}`, { method: 'PATCH', token: shop.token, body: { name: product.name, price: deal.price } });
    const again = (await call(`/products/${product.id}`)).json;
    assert.equal(again.discount.was, usual, 'the discount is not counted twice');
    assert.equal(again.price, deal.price);

    // Checkout charges it: this is a real price, not a label on the card.
    const buyer = await register('Discount Buyer');
    const placed = await call('/orders', {
      token: buyer.token,
      body: { items: [{ productId: product.id, quantity: 1 }], paymentMethod: 'cash_on_delivery', delivery: { fullName: 'Discount Buyer', phone: '0780000021', city: 'Kigali', street: 'KN 21 Ave' } },
    });
    assert.equal(placed.status, 200, JSON.stringify(placed.json));
    const order = (await call('/orders', { token: buyer.token })).json[0];
    assert.equal(order.items[0].price, deal.price);
    assert.equal(order.total, deal.price);

    // A figure outside 1–90 is refused, and 0 takes the discount off again.
    assert.equal((await call(`/products/${product.id}`, { method: 'PATCH', token: shop.token, body: { discountPercent: 95 } })).status, 400);
    assert.equal((await call(`/products/${product.id}`, { method: 'PATCH', token: shop.token, body: { discountPercent: 0 } })).status, 200);
    const plain = (await call(`/products/${product.id}`)).json;
    assert.equal(plain.discount, undefined);
    assert.equal(plain.price, usual, 'the usual price comes back');
  });
});

// Closing an account takes three steps, never one (server/index.mjs): a suspension for a set time that ends by itself;
// a closure asked for, with a notice in which the person can ask for a review; and the closure itself, confirmed only
// after the notice and by a second admin (or the main admin).
describe('a suspended account', () => {
  const sql = async (statement, ...args) => {
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(join(data, 'saligue.db'));
    db.prepare(statement).run(...args);
    db.close();
  };
  const listed = async (admin, id) => (await call('/admin/users?only=suspended', { token: admin.token })).json.find((u) => u.id === id);

  test('is suspended for a set time, refused with the day it opens, and opens again by itself', async () => {
    const admin = await register('Suspend Admin');
    await sql('update users set admin = 1, two_factor = 1, admin_level = 1 where id = ?', admin.id);
    const person = await register('Suspended Shopper');
    const email = person.user.email;

    const done = await call(`/admin/users/${person.id}/suspend`, { token: admin.token, body: { suspended: true, reason: 'Selling counterfeit items', days: 7 } });
    assert.equal(done.status, 200, JSON.stringify(done.json));
    assert.equal((await call(`/admin/users/${person.id}/suspend`, { token: admin.token, body: { suspended: true, days: 5 } })).status, 400, 'only the offered lengths');
    // Signed out everywhere at once, and refused at the door with the reason and the day it opens again.
    assert.equal((await call('/auth/me', { token: person.token })).status, 401);
    const refused = await call('/auth/login', { body: { email, password: 'Test12345!' } });
    assert.equal(refused.status, 403, JSON.stringify(refused.json));
    assert.equal(refused.json.error.code, 'suspended');
    assert.match(refused.json.error.message, /Selling counterfeit items/);
    assert.match(refused.json.error.message, /opens again on \d{4}-\d{2}-\d{2}/);
    assert.doesNotMatch(refused.json.error.message, /deleted/, 'a suspension is not a deletion');

    const row = await listed(admin, person.id);
    const days = (Date.parse(row.suspendedUntil) - Date.now()) / 86_400_000;
    assert.ok(days > 6.9 && days <= 7, `about seven days (${days})`);
    assert.equal(row.deleteAfter, null, 'nothing is waiting to be deleted');

    // The days are over: the next sign-in finds the account open again.
    await sql('update users set suspended_until = ? where id = ?', new Date(Date.now() - 60_000).toISOString(), person.id);
    assert.equal((await call('/auth/login', { body: { email, password: 'Test12345!' } })).status, 200);
  });

  test('a review can be asked for once, by the owner, and an admin restores it', async () => {
    const admin = await register('Review Admin');
    await sql('update users set admin = 1, two_factor = 1, admin_level = 1 where id = ?', admin.id);
    const person = await register('Asks For Review');
    const email = person.user.email;
    await call(`/admin/users/${person.id}/suspend`, { token: admin.token, body: { suspended: true, reason: 'Spam', days: 0 } });
    const refused = await call('/auth/login', { body: { email, password: 'Test12345!' } });
    assert.match(refused.json.error.message, /until Saligue has reviewed it/);

    const text = 'Those messages were sent by my cousin, I am sorry.';
    assert.equal((await call('/auth/suspension-appeal', { body: { email, password: 'wrong-password', text } })).status, 401, 'only the owner');
    assert.equal((await call('/auth/suspension-appeal', { body: { email, password: 'Test12345!', text } })).status, 200);
    assert.equal((await call('/auth/suspension-appeal', { body: { email, password: 'Test12345!', text } })).status, 400, 'once per suspension');
    const row = await listed(admin, person.id);
    assert.equal(row.appeal, text);
    assert.match((await call('/auth/login', { body: { email, password: 'Test12345!' } })).json.error.message, /review was received/);

    assert.equal((await call(`/admin/users/${person.id}/suspend`, { token: admin.token, body: { suspended: false } })).status, 200);
    assert.equal((await call('/auth/login', { body: { email, password: 'Test12345!' } })).status, 200);
  });

  test('is closed for good only after the notice, and by a second pair of eyes', async () => {
    const main = await register('Main Closure Admin');
    await sql('update users set admin = 1, two_factor = 1, admin_level = 1 where id = ?', main.id);
    const sub = await register('Sub Closure Admin');
    await sql(`update users set admin = 1, two_factor = 1, admin_level = 2, admin_perms = '["users"]' where id = ?`, sub.id);
    const person = await register('To Be Closed');
    const email = person.user.email;

    assert.equal((await call(`/admin/users/${person.id}/closure`, { token: sub.token, body: { action: 'request' } })).status, 400, 'suspend first');
    await call(`/admin/users/${person.id}/suspend`, { token: sub.token, body: { suspended: true, reason: 'Fraud', days: 30 } });
    const asked = await call(`/admin/users/${person.id}/closure`, { token: sub.token, body: { action: 'request' } });
    assert.equal(asked.status, 200, JSON.stringify(asked.json));
    const row = await listed(main, person.id);
    const notice = (Date.parse(row.deleteAfter) - Date.now()) / 86_400_000;
    assert.ok(notice > 13.9 && notice <= 14, `a fourteen-day notice (${notice})`);
    assert.equal(row.suspendedUntil, null, 'a closure under review does not open by itself');
    assert.match((await call('/auth/login', { body: { email, password: 'Test12345!' } })).json.error.message, /permanent closure, which cannot happen before/);

    // Not during the notice, by anyone.
    assert.equal((await call(`/admin/users/${person.id}/closure`, { token: main.token, body: { action: 'confirm' } })).status, 400);
    await sql('update users set delete_after = ? where id = ?', new Date(Date.now() - 60_000).toISOString(), person.id);
    // Nothing is erased by the clock: the account is still there, waiting for a check.
    assert.ok((await listed(main, person.id)).canConfirmClosure);
    assert.equal((await listed(sub, person.id)).canConfirmClosure, false, 'not by the admin who asked');
    assert.equal((await call(`/admin/users/${person.id}/closure`, { token: sub.token, body: { action: 'confirm' } })).status, 403);
    assert.equal((await call(`/admin/users/${person.id}/closure`, { token: main.token, body: { action: 'confirm' } })).status, 200);
    assert.equal((await call('/auth/login', { body: { email, password: 'Test12345!' } })).status, 401, 'gone for good');
    assert.equal(await listed(main, person.id), undefined);
  });

  test('admin rights need two-step sign-in or a Google sign-in, never a password alone', async () => {
    const admin = await register('Strong Sign In Admin');
    await sql('update users set admin = 1, admin_level = 1 where id = ?', admin.id);
    // A password session, even with no email set up: refused, and the page is told what to do.
    const refused = await call('/admin/overview', { token: admin.token });
    assert.equal(refused.status, 403);
    assert.equal(refused.json.error.code, 'two_factor_required');
    for (const path of ['/admin/users?q=x', '/admin/admins', '/admin/launch']) {
      assert.equal((await call(path, { token: admin.token })).json.error?.code, 'two_factor_required', path);
    }
    assert.equal((await call('/admin/me', { token: admin.token })).json.needsTwoFactor, true);
    // The same account's two-step settings stay reachable, or there would be no way to turn it on.
    assert.equal((await call('/me/two-factor', { token: admin.token })).status, 200);

    // A session that signed in with Google is strong enough.
    const { createHash } = await import('node:crypto');
    await sql("update sessions set method = 'google' where token = ?", createHash('sha256').update(admin.token).digest('hex'));
    assert.equal((await call('/admin/overview', { token: admin.token })).status, 200, 'Google sign-in opens admin');
    assert.equal((await call('/admin/me', { token: admin.token })).json.needsTwoFactor, undefined);

    // So is two-step sign-in, whatever the session.
    await sql("update sessions set method = 'password' where token = ?", createHash('sha256').update(admin.token).digest('hex'));
    assert.equal((await call('/admin/overview', { token: admin.token })).status, 403);
    await sql('update users set two_factor = 1 where id = ?', admin.id);
    assert.equal((await call('/admin/overview', { token: admin.token })).status, 200, 'two-step sign-in opens admin');
  });

  test('security alerts can be cleared alone, and the main admin can clear the whole history', async () => {
    const main = await register('Clearing Main Admin');
    await sql('update users set admin = 1, two_factor = 1, admin_level = 1 where id = ?', main.id);
    const sub = await register('Clearing Sub Admin');
    await sql(`update users set admin = 1, two_factor = 1, admin_level = 2, admin_perms = '["platform"]' where id = ?`, sub.id);
    const add = (userId, title, link) => sql('insert into notifications (id, user_id, type, title, body, link, read, created_at) values (?, ?, ?, ?, ?, ?, 0, ?)', `n-${Math.random()}`, userId, 'account', title, 'x', link, new Date().toISOString());
    await add(main.id, 'Security: daily summary', '/admin?tab=security');
    await add(main.id, 'Your order shipped', '/my-account/orders');
    await add(sub.id, 'Security: someone signed in', '/admin?tab=security');

    assert.equal((await call('/me/notifications?only=security', { method: 'DELETE', token: main.token })).status, 200);
    const left = (await call('/me/notifications', { token: main.token })).json.map((n) => n.title);
    assert.ok(left.includes('Your order shipped'), 'other notifications stay');
    assert.ok(!left.some((title) => title.startsWith('Security:')), 'only the security alerts go');

    assert.equal((await call('/admin/security/clear-all', { method: 'POST', token: sub.token })).status, 403, 'main admin only');
    const cleared = await call('/admin/security/clear-all', { method: 'POST', token: main.token });
    assert.equal(cleared.status, 200, JSON.stringify(cleared.json));
    assert.ok(!(await call('/me/notifications', { token: sub.token })).json.some((n) => n.title.startsWith('Security:')), "every admin's security alerts go");
  });

  test('the main admin switches ways to pay on and off; checkout and orders follow', async () => {
    const main = await register('Payments Main Admin');
    await sql('update users set admin = 1, two_factor = 1, admin_level = 1 where id = ?', main.id);
    const sub = await register('Payments Sub Admin');
    await sql(`update users set admin = 1, two_factor = 1, admin_level = 2, admin_perms = '["features"]' where id = ?`, sub.id);
    const buyer = await register('Payments Buyer');
    const [product] = (await call('/products?limit=1')).json;
    const order = () => call('/orders', { token: buyer.token, body: { items: [{ productId: product.id, quantity: 1 }], paymentMethod: 'pickup', delivery: { fullName: 'Buyer', phone: '0780000000', city: 'Kigali', street: 'KN 1 Ave' } } });

    assert.equal((await call('/admin/payment-methods', { token: sub.token })).json.canChange, false, 'other admins only see them');
    assert.equal((await call('/admin/payment-methods', { method: 'PUT', token: sub.token, body: { pickup: false } })).status, 403);
    try {
      assert.equal((await call('/admin/payment-methods', { method: 'PUT', token: main.token, body: { pickup: false } })).status, 200);
      assert.ok((await call('/payments/config')).json.off.includes('pickup'), 'checkout is told');
      const refused = await order();
      assert.equal(refused.status, 400);
      assert.equal(refused.json.error.code, 'payment_off');
      const all = Object.fromEntries(['online', 'mtn_momo', 'airtel_money', 'paypal', 'bank_transfer', 'mobile_money', 'cash_on_delivery', 'pickup'].map((m) => [m, false]));
      assert.equal((await call('/admin/payment-methods', { method: 'PUT', token: main.token, body: all })).json.error?.code, 'last_method', 'one way always stays on');
    } finally {
      await call('/admin/payment-methods', { method: 'PUT', token: main.token, body: { pickup: true } });
    }
    assert.equal((await order()).status, 200, 'back on');
  });

  test('the main admin can delete a test account at once, with its items; nobody else can', async () => {
    const main = await register('Main Delete Admin');
    await sql('update users set admin = 1, two_factor = 1, admin_level = 1 where id = ?', main.id);
    const sub = await register('Sub Delete Admin');
    await sql(`update users set admin = 1, two_factor = 1, admin_level = 2, admin_perms = '["users"]' where id = ?`, sub.id);
    const shop = await register('Test Shop To Delete', 'seller');
    const [item] = (await call('/products?limit=1')).json;
    await sql('update products set seller_id = ? where id = ?', shop.id, item.id);
    const search = async (admin) => (await call(`/admin/users?q=${encodeURIComponent(shop.user.email)}`, { token: admin.token })).json;

    assert.equal((await search(main))[0].canDeleteNow, true);
    assert.equal((await search(sub))[0].canDeleteNow, false, 'a sub-admin uses the three steps');
    assert.equal((await call(`/admin/users/${shop.id}/delete`, { token: sub.token, body: { confirm: 'DELETE' } })).status, 403);
    assert.equal((await call(`/admin/users/${shop.id}/delete`, { token: main.token, body: { confirm: 'yes' } })).status, 400, 'DELETE must be typed');
    assert.equal((await call(`/admin/users/${main.id}/delete`, { token: main.token, body: { confirm: 'DELETE' } })).status, 400, 'not yourself');

    const done = await call(`/admin/users/${shop.id}/delete`, { token: main.token, body: { confirm: 'delete' } });
    assert.equal(done.status, 200, JSON.stringify(done.json));
    assert.equal(done.json.items, 1);
    assert.equal((await call(`/products/${item.id}`)).status, 404, 'its items go with it');
    assert.equal((await call('/auth/login', { body: { email: shop.user.email, password: 'Test12345!' } })).status, 401, 'gone for good');
    assert.deepEqual(await search(main), [], 'not listed, not even as "Deleted account"');
  });
});

// Item sounds can be reused: the same sound on many items is one sound (its key), with a page of the items using it
// and "Use this sound" (server/index.mjs → /api/sounds).
describe('shared item sounds', () => {
  test('a sound put on one item can be used on another, and is listed with both', async () => {
    const { DatabaseSync } = await import('node:sqlite');
    const sql = (statement, ...args) => {
      const db = new DatabaseSync(join(data, 'saligue.db'));
      try { return db.prepare(statement).run(...args); } finally { db.close(); }
    };
    const [first, second] = (await call('/products?limit=2')).json;
    const a = await register('Sound Maker', 'seller');
    const b = await register('Sound Borrower', 'seller');
    sql('update products set seller_id = ? where id = ?', a.id, first.id);
    sql('update products set seller_id = ? where id = ?', b.id, second.id);

    const made = await call(`/products/${first.id}/sound`, { method: 'PUT', token: a.token, body: { data: `data:audio/mpeg;base64,${Buffer.from(`beat-${Date.now()}`).toString('base64')}`, name: 'Kigali Nights', duration: 12 } });
    assert.equal(made.status, 200, JSON.stringify(made.json));
    assert.equal((await call(`/products/${second.id}/sound`, { method: 'PUT', token: b.token, body: { from: 'not-a-sound' } })).status, 404);
    const used = await call(`/products/${second.id}/sound`, { method: 'PUT', token: b.token, body: { from: made.json.key } });
    assert.equal(used.status, 200, JSON.stringify(used.json));
    assert.equal(used.json.key, made.json.key, 'the same sound');
    assert.equal(used.json.name, 'Kigali Nights');

    const listed = (await call('/sounds?q=kigali')).json.find((x) => x?.key === made.json.key);
    assert.equal(listed.uses, 2);
    const page = (await call(`/sounds/${made.json.key}`)).json;
    assert.deepEqual(new Set(page.items), new Set([first.id, second.id]));
    assert.match(page.data, /^data:audio\/mpeg/);
    assert.equal((await call(`/products/${second.id}`)).json.sound.key, made.json.key, 'the item carries the key');
  });
});

// Challenges: when one ends, its three most liked entries are written down once, shown on the challenge, and the
// winners are told (server/index.mjs → closeChallenges).
describe('challenges', () => {
  test('a finished challenge names its top three, most liked first', async () => {
    const { DatabaseSync } = await import('node:sqlite');
    const sql = (statement, ...args) => {
      const db = new DatabaseSync(join(data, 'saligue.db'));
      try { return db.prepare(statement).run(...args); } finally { db.close(); }
    };
    const admin = await register('Challenge Admin');
    sql('update users set admin = 1, two_factor = 1, admin_level = 1 where id = ?', admin.id);
    const made = await call('/challenges', { token: admin.token, body: { title: '#KitengeWeek', topic: 'styling', days: 7 } });
    assert.equal(made.status, 200, JSON.stringify(made.json));
    assert.equal(made.json.winners, null, 'no winners while it is open');
    const people = await Promise.all(['Entrant A', 'Entrant B', 'Entrant C', 'Entrant D'].map((n) => register(n)));
    const likes = [3, 9, 1, 5];
    people.forEach((p, i) => sql("insert into lessons (id, user_id, title, topic, video, challenge_id, like_count, created_at) values (?, ?, ?, 'styling', '/media/x.mp4', ?, ?, ?)",
      `ch-${i}-${Date.now()}`, p.id, `Look ${i}`, made.json.id, likes[i], new Date().toISOString()));
    sql('update challenges set ends_at = ? where id = ?', new Date(Date.now() - 1000).toISOString(), made.json.id);

    const ended = (await call(`/challenges/${made.json.id}`)).json;
    assert.equal(ended.open, false);
    assert.deepEqual(ended.winners.map((w) => w.likes), [9, 5, 3]);
    assert.deepEqual(ended.winners.map((w) => w.place), [1, 2, 3]);
    assert.equal(ended.winners[0].userId, people[1].id);
    const told = (await call('/me/notifications', { token: people[1].token })).json;
    assert.ok(JSON.stringify(told).includes('placed #1'), 'the winner is told');
  });
});

// Learning ads (server/ads.mjs): an ad of its own at five times the price, shown between lessons. Each month 60% of
// what they earned is shared among teachers by their lessons' popularity (views, watched to the end, likes, thanks),
// kept out of the creators' pool so nothing is paid twice.
describe('Learning ads', () => {
  test('cost five times as much, and 60% is shared among teachers by popularity', async () => {
    const { DatabaseSync } = await import('node:sqlite');
    const sql = (statement, ...args) => {
      const db = new DatabaseSync(join(data, 'saligue.db'));
      try { return db.prepare(statement).run(...args); } finally { db.close(); }
    };
    sql(`insert into app_config (key, value) values ('ads', '{"cpm":100}') on conflict(key) do update set value = excluded.value`);
    const shop = await register('Learn Ad Shop', 'seller');
    const item = (await call('/products?limit=1')).json[0];
    sql('update products set seller_id = ? where id = ?', shop.id, item.id);

    assert.equal((await call('/ads/campaigns', { token: shop.token, body: { productId: item.id, budget: 10, days: 7, placements: ['learn', 'feed'] } })).status, 400, 'a Learning ad is its own ad');
    const made = await call('/ads/campaigns', { token: shop.token, body: { productId: item.id, budget: 10, days: 7, placements: ['learn'] } });
    assert.equal(made.status, 200, JSON.stringify(made.json));
    assert.equal(made.json.cpm, 500, 'five times the usual 100 per 1,000 views');
    sql("update ad_campaigns set status = 'active', starts_at = ?, ends_at = ? where id = ?", new Date().toISOString(), new Date(Date.now() + 7 * 86_400_000).toISOString(), made.json.id);

    const popular = await register('Popular Teacher');
    const quiet = await register('Quiet Teacher');
    const stamp = Date.now();
    const popularLesson = `lesson-p-${stamp}`, quietLesson = `lesson-q-${stamp}`;
    for (const [id, who] of [[popularLesson, popular.id], [quietLesson, quiet.id]]) {
      sql("insert into lessons (id, user_id, title, topic, video, created_at) values (?, ?, 'Tie a headwrap', 'styling', '/media/x.mp4', ?)", id, who, new Date().toISOString());
    }

    // The teacher watching their own lesson is shown no ad, and their own view does not count.
    assert.deepEqual((await call(`/ads?placement=learn&lesson=${popularLesson}`, { token: popular.token })).json, []);
    await call(`/lessons/${popularLesson}/view`, { token: popular.token, body: {} });
    // Three people watch the popular lesson (one likes it), one watches the quiet one.
    const viewers = await Promise.all(['Learner A', 'Learner B', 'Learner C'].map((n) => register(n)));
    for (const v of viewers) await call(`/lessons/${popularLesson}/view`, { token: v.token, body: {} });
    await call(`/lessons/${popularLesson}/like`, { token: viewers[0].token, body: {} });
    await call(`/lessons/${quietLesson}/view`, { token: viewers[1].token, body: {} });

    // One billed Learning ad view: 500 per 1,000 = 0.50, of which 60% (0.30) goes to the teachers.
    const [ad] = (await call(`/ads?placement=learn&lesson=${quietLesson}`, { token: viewers[2].token })).json;
    assert.equal(ad?.campaignId, made.json.id);
    assert.ok(!(await call('/ads?placement=feed&count=5', { token: viewers[2].token })).json.some((a) => a.campaignId === made.json.id), 'bought for Learn only');
    await new Promise((r) => setTimeout(r, 1100));
    assert.equal((await call('/ads/events', { token: viewers[2].token, body: { events: [{ serveId: ad.serveId, kind: 'impression', ms: 1500 }] } })).json.recorded, 1);

    const p = (await call('/teacher/earnings', { token: popular.token })).json.thisMonth;
    const q = (await call('/teacher/earnings', { token: quiet.token })).json.thisMonth;
    assert.equal(p.views, 3, 'three views, not the teacher’s own');
    assert.equal(p.likes, 1);
    assert.equal(p.points, 3 + 5);
    assert.equal(q.points, 1);
    assert.equal(p.pool, 0.3);
    assert.ok(p.amount > q.amount * 7, `shared by popularity, not by where the ad was (${p.amount} vs ${q.amount})`);
    assert.ok(p.amount + q.amount <= 0.3 + 1e-9);

    const admin = await register('Learn Ads Admin');
    sql('update users set admin = 1, two_factor = 1, admin_level = 1 where id = ?', admin.id);
    const month = new Date().toISOString().slice(0, 7);
    const books = (await call(`/admin/payouts?period=${month}`, { token: admin.token })).json;
    assert.equal(books.learn.spent, 0.5);
    assert.equal(books.learn.teachers, 0.3);
    assert.equal(books.adIncome, 0, 'not in the creators pool');
    sql("delete from app_config where key = 'ads'");
  });
});

// The Saligue balance (server/wallet.mjs): earnings are kept in the account in dollars. People withdraw the amount
// they want, any time from $50; every withdrawal is paid on payday (the 15th) — nobody approves.
describe('the Saligue balance', () => {
  test('a chosen amount is asked for, set aside, and paid on payday without approval', async () => {
    const { DatabaseSync } = await import('node:sqlite');
    const sql = (statement, ...args) => {
      const db = new DatabaseSync(join(data, 'saligue.db'));
      try { return db.prepare(statement).run(...args); } finally { db.close(); }
    };
    sql(`insert into app_config (key, value) values ('payouts', '{"mode":"partner","partner":"Test MoMo partner"}') on conflict(key) do update set value = excluded.value`);
    const fan = await register('Payday Fan');
    const tip = (to, share) => sql("insert into tips (id, from_user, to_user, amount, share, status, reference, created_at, paid_at) values (?, ?, ?, ?, ?, 'paid', 'T', ?, ?)",
      `tip-${Math.random()}`, fan.id, to, share, share, new Date().toISOString(), new Date().toISOString());
    const [earner, other, quiet] = await Promise.all(['Payday Earner', 'Payday Other', 'Payday Quiet'].map((n) => register(n)));
    tip(earner.id, 120); tip(other.id, 70); tip(quiet.id, 90);

    const wallet = (await call('/me/wallet', { token: earner.token })).json;
    assert.equal(wallet.balance, 120);
    assert.equal(wallet.minimum, 50);
    assert.equal(wallet.canWithdraw, true);
    assert.match(wallet.nextPayday, /-15$/, 'payday is the 15th');

    const ask = (who, body) => call('/me/wallet/withdraw', { token: who.token, body });
    const momo = { momoNumber: '0788000111', momoName: 'Payday Person' };
    assert.equal((await ask(earner, { amount: 40, ...momo })).json.error.code, 'minimum');
    assert.equal((await ask(earner, { amount: 130, ...momo })).json.error.code, 'balance');
    assert.equal((await ask(earner, { amount: 60 })).json.error.code, 'no_momo');
    const asked = await ask(earner, { amount: 75, ...momo });
    assert.equal(asked.status, 200, JSON.stringify(asked.json));
    assert.equal(asked.json.balance, 45, 'the amount is set aside at once');
    assert.equal(asked.json.open.scheduled, true);
    assert.equal((await ask(earner, { amount: 50, ...momo })).json.error.code, 'open', 'one at a time');

    // Cancelled before payday: the money comes back; asked again with another amount.
    assert.equal((await call(`/me/wallet/withdraw/${asked.json.withdrawal.id}`, { method: 'DELETE', token: earner.token })).json.balance, 120);
    const again = await ask(earner, { amount: 100 });
    assert.equal(again.status, 200, 'the number is remembered');
    assert.equal((await ask(other, { amount: 70, ...momo })).status, 200);

    const admin = await register('Payday Admin');
    sql('update users set admin = 1, two_factor = 1, admin_level = 1 where id = ?', admin.id);
    // Before payday there is nothing to send, only what is queued.
    const before = (await call('/admin/withdrawals', { token: admin.token })).json;
    assert.equal(before.waiting.filter((w) => [earner.id, other.id].includes(w.userId)).length, 0);
    assert.ok(before.queued.n >= 2);

    // Payday: every withdrawal asked for is paid, with no decision. Someone who asked nothing is paid nothing.
    assert.equal((await call('/admin/wallet', { method: 'PUT', token: admin.token, body: { payday: Math.min(28, new Date().getUTCDate()) } })).status, 200);
    await call('/admin/wallet/run', { method: 'POST', token: admin.token });
    const list = (await call('/admin/withdrawals', { token: admin.token })).json.waiting;
    const mine = (u) => list.find((w) => w.userId === u.id);
    assert.equal(mine(earner)?.amount, 100);
    assert.equal(mine(other)?.amount, 70);
    assert.equal(mine(quiet), undefined, 'nothing asked, nothing paid');
    assert.equal((await call(`/me/wallet/withdraw/${again.json.withdrawal.id}`, { method: 'DELETE', token: earner.token })).json.error.code, 'too_late');

    // Recorded as sent, or as failed (the money comes back). There is no approve or refuse.
    assert.equal((await call(`/admin/withdrawals/${mine(earner).id}`, { token: admin.token, body: { decision: 'paid', reference: 'MP1' } })).status, 200);
    assert.equal((await call(`/admin/withdrawals/${mine(other).id}`, { token: admin.token, body: { decision: 'failed', note: 'Wrong number' } })).status, 200);
    assert.equal((await call('/me/wallet', { token: earner.token })).json.balance, 20);
    assert.equal((await call('/me/wallet', { token: earner.token })).json.withdrawals[0].status, 'paid');
    assert.equal((await call('/me/wallet', { token: other.token })).json.balance, 70, 'a failed payment comes back');
    // Money still in the balance blocks deleting the account.
    assert.equal((await call('/auth/me/delete', { token: quiet.token, body: { confirm: 'DELETE' } })).json.error.code, 'balance');
    sql("delete from app_config where key in ('payouts', 'wallet', 'wallet_last_run')");
  });
});

// Statuses (server/index.mjs → /api/stories): music, themes and writing styles, likes, replies that land in the chat,
// and a link that opens a status meant for everyone.
describe('statuses', () => {
  // Half a second of silence as a WAV, so ffmpeg has a real sound to turn into the status's music.
  const wav = () => {
    const rate = 8000, n = rate / 2, data = Buffer.alloc(44 + n * 2);
    data.write('RIFF', 0); data.writeUInt32LE(36 + n * 2, 4); data.write('WAVEfmt ', 8); data.writeUInt32LE(16, 16);
    data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22); data.writeUInt32LE(rate, 24); data.writeUInt32LE(rate * 2, 28);
    data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34); data.write('data', 36); data.writeUInt32LE(n * 2, 40);
    return `data:audio/wav;base64,${data.toString('base64')}`;
  };

  test('carry music and a theme, can be liked, replied to in the chat, and opened by link', async () => {
    const author = await register('Status Author');
    const friend = await register('Status Friend');
    await call(`/follow/${author.id}`, { token: friend.token, body: {} });

    const posted = await call('/stories', { token: author.token, body: { kind: 'text', caption: 'New kitenge in!', background: 'theme:sunset', font: 'serif', music: wav(), musicName: 'Kigali Beat' } });
    assert.equal(posted.status, 200, JSON.stringify(posted.json));
    const story = posted.json.story;
    assert.equal(story.background, 'theme:sunset');
    assert.equal(story.font, 'serif');
    assert.match(story.music.url, /^\/media\/.+\.m4a$/);
    assert.equal(story.music.name, 'Kigali Beat');
    assert.equal((await call('/stories', { token: author.token, body: { kind: 'text', caption: 'x', background: 'url(evil)' } })).json.story.background, '#111111', 'only known themes');

    // A like, taken back with a second tap; the author sees the number.
    assert.equal((await call(`/stories/${story.id}/like`, { method: 'POST', token: friend.token })).json.liked, true);
    const authorView = (await call('/stories', { token: author.token })).json.groups.find((g) => g.user.id === author.id).stories.find((s) => s.id === story.id);
    assert.equal(authorView.likes, 1);
    assert.equal((await call('/stories', { token: friend.token })).json.groups.find((g) => g.user.id === author.id).stories.find((s) => s.id === story.id).liked, true);
    assert.equal((await call(`/stories/${story.id}/like`, { method: 'POST', token: friend.token })).json.liked, false);

    // A reply lands in their chat, quoting the status.
    const replied = await call(`/stories/${story.id}/reply`, { token: friend.token, body: { text: 'Love it!' } });
    assert.equal(replied.status, 200);
    assert.ok(replied.json.conversationId, 'a chat');
    const chat = (await call(`/conversations/${replied.json.conversationId}`, { token: author.token })).json;
    assert.ok(JSON.stringify(chat).includes('Love it!'));
    assert.ok(JSON.stringify(chat).includes('New kitenge in!'), 'quotes the status');

    // A shared link opens a status meant for everyone, even without an account; a close-friends one does not.
    const opened = await call(`/stories/${story.id}`);
    assert.equal(opened.status, 200);
    assert.equal(opened.json.stories[0].id, story.id);
    const close = (await call('/stories', { token: author.token, body: { kind: 'text', caption: 'Just for you', audience: 'close' } })).json.story;
    assert.equal((await call(`/stories/${close.id}`)).status, 404);
  });
});

// About Saligue and INDECIANA (server/index.mjs → /api/brand): Saligue is made by INDECIANA, and admins change the words.
describe('about texts', () => {
  test('say INDECIANA made Saligue, and only admins change them', async () => {
    const texts = (await call('/brand')).json;
    assert.equal(texts.saligue.tagline, 'Saligue by INDECIANA');
    assert.match(texts.indeciana.kicker, /made Saligue/);
    assert.doesNotMatch(JSON.stringify(texts), /Saligue presents/i);

    const person = await register('Not An Admin');
    assert.equal((await call('/admin/brand', { method: 'PUT', token: person.token, body: { saligue: { about: 'Hacked' } } })).status, 403);
    const admin = await register('Brand Admin');
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(join(data, 'saligue.db'));
    db.prepare('update users set admin = 1, two_factor = 1, admin_level = 1 where id = ?').run(admin.id);
    db.close();
    const saved = await call('/admin/brand', { method: 'PUT', token: admin.token, body: { saligue: { about: 'Fashion from Kigali, tried on with AI.' }, indeciana: { kicker: '' } } });
    assert.equal(saved.status, 200, JSON.stringify(saved.json));
    assert.equal((await call('/brand')).json.saligue.about, 'Fashion from Kigali, tried on with AI.');
    assert.equal((await call('/brand')).json.indeciana.kicker, texts.indeciana.kicker, 'empty goes back to the default');
  });
});

// Installed apps ask the fixed address where Saligue is now when their usual address stops answering
// (src/lib/api.ts → rediscover); this answers it.
describe('where Saligue is', () => {
  test('/api/site gives the current public address', async () => {
    const r = await call('/site');
    assert.equal(r.status, 200);
    assert.equal(r.json.url, base);
  });
});

// Deleting an account deletes everything related; only money records stay, without the person.
describe('deleting an account', () => {
  test('removes the shop, its items, lessons, comments and follows; keeps orders without the name', async () => {
    const { DatabaseSync } = await import('node:sqlite');
    const db = () => new DatabaseSync(join(data, 'saligue.db'));
    const run = (statement, ...args) => { const d = db(); try { return d.prepare(statement).run(...args); } finally { d.close(); } };
    const get = (statement, ...args) => { const d = db(); try { return d.prepare(statement).get(...args); } finally { d.close(); } };
    const shop = await register('Shop To Delete', 'seller');
    const fan = await register('Follower Of Shop');
    const item = (await call('/products?limit=1')).json[0];
    run('update products set seller_id = ? where id = ?', shop.id, item.id);
    run("insert into lessons (id, user_id, title, topic, video, created_at) values (?, ?, 'Gone lesson', 'styling', '/media/gone.mp4', ?)", `gone-${Date.now()}`, shop.id, new Date().toISOString());
    await call(`/follow/${shop.id}`, { token: fan.token, body: {} });

    assert.equal((await call('/auth/me/delete', { token: shop.token, body: { confirm: 'DELETE' } })).status, 200);
    assert.equal(get('select count(*) as n from products where seller_id = ?', shop.id).n, 0, 'items deleted, not hidden');
    assert.equal(get('select count(*) as n from lessons where user_id = ?', shop.id).n, 0, 'lessons deleted');
    assert.equal(get('select count(*) as n from follows where seller_id = ?', shop.id).n, 0);
    assert.equal(get('select count(*) as n from users where id = ?', shop.id).n, 0, 'no money records: the account row itself is gone');
    assert.equal((await call(`/products/${item.id}`)).status, 404);
  });
});

// Every sign-in and attempt is kept with where it came from, and judged against the account's own history
// (server/signins.mjs): the owner mistyping at home is told apart from a stranger guessing.
describe('sign-in places', () => {
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  const from = (ip, ua) => ({ 'X-Forwarded-For': ip, ...(ua ? { 'User-Agent': ua } : {}) });

  test('tells the owner from a new place and from attackers, and signs out other devices', async () => {
    const owner = await register('Place Owner');
    const email = owner.user.email;
    // A new address on a new device: it works, and is marked as a new place.
    const elsewhere = await call('/auth/login', { body: { email, password: 'Test12345!' }, headers: from('198.51.100.7', iphone) });
    assert.equal(elsewhere.status, 200);
    // A typo from the place the account was made: that is the owner.
    assert.equal((await call('/auth/login', { body: { email, password: 'typo-typo' } })).status, 401);
    // One address guessing on three other accounts, then on this one: an attacker.
    for (const name of ['Victim One', 'Victim Two', 'Victim Three']) {
      const victim = await register(name);
      await call('/auth/login', { body: { email: victim.user.email, password: 'guess-1234' }, headers: from('203.0.113.9') });
    }
    await call('/auth/login', { body: { email, password: 'guess-1234' }, headers: from('203.0.113.9') });

    const mine = (await call('/me/sign-ins', { token: owner.token })).json;
    const verdicts = mine.map((r) => `${r.outcome}:${r.verdict}`);
    assert.ok(verdicts.includes('ok:new_place'), verdicts.join(' '));
    assert.ok(verdicts.includes('wrong_password:you'), verdicts.join(' '));
    assert.ok(verdicts.includes('wrong_password:attacker'), verdicts.join(' '));
    assert.equal(mine.find((r) => r.verdict === 'new_place').device, 'iPhone · Safari');
    assert.ok(mine.every((r) => !('ip' in r)), 'the owner list carries no addresses');

    // Emails with no account, tried one after another from one address: an attacker by the third.
    for (const n of [1, 2, 3]) await call('/auth/login', { body: { email: `nobody${n}${Date.now()}@example.com`, password: 'x-123456' }, headers: from('203.0.113.10') });
    const admin = await register('Sign-in Admin');
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(join(data, 'saligue.db'));
    db.prepare('update users set admin = 1, two_factor = 1, admin_level = 1 where id = ?').run(admin.id);
    db.close();
    const seen = (await call('/admin/security/sign-ins?verdict=attacker', { token: admin.token })).json;
    assert.ok(seen.latest.some((r) => r.ip === '203.0.113.10' && r.outcome === 'no_account'));
    assert.ok(seen.latest.some((r) => r.ip === '203.0.113.9' && r.account === email));

    // Sign out everywhere else: the other session ends, this one stays.
    assert.equal((await call('/me/sign-out-others', { method: 'POST', token: elsewhere.json.token })).status, 200);
    assert.equal((await call('/auth/me', { token: owner.token })).status, 401);
    assert.equal((await call('/auth/me', { token: elsewhere.json.token })).status, 200);
  });
});

// Two-step sign-in by a code emailed to the account's own address — not an authenticator app, so nothing to install.
// With no mail account set up (as here), server/mail.mjs saves every email in data/outbox/, which is how these tests
// read the code a person would read in their inbox: the same file the deployment would have posted to Gmail.
describe('two-step sign-in by email', () => {
  /** The newest 6-digit code emailed to an address (the code sits on its own line, under the email's title). */
  const codeFor = (email) => {
    const dir = join(data, 'outbox');
    const files = readdirSync(dir).filter((f) => f.endsWith(`-${email}.txt`)).sort().reverse();
    for (const file of files) {
      const lines = readFileSync(join(dir, file), 'utf8').split('\n');
      if (/^\d{6}$/.test(lines[5] ?? '')) return lines[5];
    }
    throw new Error(`no 6-digit code was ever emailed to ${email}`);
  };

  test('a code goes to the inbox, is needed to sign in, and is needed to switch it off again', async () => {
    const person = await register('Two Step');
    const email = person.user.email;

    // Off to begin with. `ready: false` tells the settings card this site cannot send mail yet, so it warns rather
    // than letting someone switch on a step whose code would never arrive.
    const before = await call('/me/two-factor', { token: person.token });
    assert.equal(before.status, 200);
    assert.equal(before.json.on, false);
    assert.equal(before.json.email, email);
    assert.equal(before.json.ready, false, 'no mail account in tests');
    assert.equal((await call('/me/two-factor')).status, 401, 'not signed in, nothing to show');

    // Turning it on asks for a code read from the inbox first.
    const asked = await call('/me/two-factor', { token: person.token, body: { on: true } });
    assert.equal(asked.status, 200, JSON.stringify(asked.json));
    assert.equal(asked.json.email, email);
    assert.equal((await call('/me/two-factor/confirm', { token: person.token, body: { ticket: asked.json.ticket, code: '000000' } })).status, 401, 'a wrong code changes nothing');
    assert.equal((await call('/me/two-factor', { token: person.token })).json.on, false, 'still off after a wrong code');

    const on = await call('/me/two-factor/confirm', { token: person.token, body: { ticket: asked.json.ticket, code: codeFor(email) } });
    assert.equal(on.status, 200, JSON.stringify(on.json));
    assert.equal(on.json.on, true);
    assert.equal(on.json.user.twoFactor, true);
    assert.equal((await call('/auth/me', { token: person.token })).json.user.twoFactor, true, 'the account shows it');
    assert.equal((await call('/me/two-factor', { token: person.token, body: { on: true } })).json.error.code, 'already_on');

    // ...and the same code never works twice.
    assert.equal((await call('/me/two-factor/confirm', { token: person.token, body: { ticket: asked.json.ticket, code: codeFor(email) } })).json.error.code, 'code_expired');

    // The password alone no longer opens the account: no session, and the answer names the email the code went to.
    const login = await call('/auth/login', { body: { email, password: 'Test12345!' } });
    assert.equal(login.status, 200, JSON.stringify(login.json));
    assert.equal(login.json.token, undefined, 'no session before the code');
    assert.equal(login.json.user, undefined, 'and nothing about the account');
    assert.equal(login.json.twoFactor.email, email);
    assert.equal(login.json.twoFactor.minutes, 10);

    // The code really is in the email, under the subject the inbox shows.
    const sent = readdirSync(join(data, 'outbox')).filter((f) => f.endsWith(`-${email}.txt`)).sort().reverse()
      .map((f) => readFileSync(join(data, 'outbox', f), 'utf8'))
      .find((text) => text.includes('Subject: Your Saligue sign-in code'));
    assert.ok(sent, 'the sign-in email was sent');
    assert.match(sent, new RegExp(`\\n${codeFor(email)}\\n`), 'the code is in the email itself');

    // A wrong code is refused, and the owner is told — someone had the right password but not the code.
    const wrong = await call('/auth/login/code', { body: { ticket: login.json.twoFactor.ticket, code: '000001' } });
    assert.equal(wrong.status, 401);
    assert.equal(wrong.json.error.code, 'wrong_code');

    const signedIn = await call('/auth/login/code', { body: { ticket: login.json.twoFactor.ticket, code: codeFor(email) } });
    assert.equal(signedIn.status, 200, JSON.stringify(signedIn.json));
    assert.ok(signedIn.json.token);
    assert.equal(signedIn.json.user.id, person.id);
    assert.equal((await call('/auth/me', { token: signedIn.json.token })).status, 200, 'a real session');
    const activity = (await call('/me/sign-ins', { token: signedIn.json.token })).json;
    assert.ok(activity.some((r) => r.outcome === 'wrong_code'), activity.map((r) => r.outcome).join(' '));
    assert.ok(activity.some((r) => r.outcome === 'ok'), 'and the finished sign-in is recorded');

    // Guessing is cut off: a few wrong codes kill the ticket, and asking again is the only way on.
    const fresh = await call('/auth/login', { body: { email, password: 'Test12345!' } });
    for (let i = 0; i < 5; i++) await call('/auth/login/code', { body: { ticket: fresh.json.twoFactor.ticket, code: '000002' } });
    assert.equal((await call('/auth/login/code', { body: { ticket: fresh.json.twoFactor.ticket, code: '000002' } })).status, 429, 'the ticket is spent');

    // Another account's code cannot switch this account: a code only ever proves its own inbox.
    const other = await register('Two Step Other');
    const theirs = await call('/me/two-factor', { token: other.token, body: { on: true } });
    const stolen = await call('/me/two-factor/confirm', { token: person.token, body: { ticket: theirs.json.ticket, code: codeFor(other.user.email), on: true } });
    assert.equal(stolen.json.error.code, 'wrong_account');
    // The attempt did not spend it either: their own code still turns their own step on.
    assert.equal((await call('/me/two-factor/confirm', { token: other.token, body: { ticket: theirs.json.ticket, code: codeFor(other.user.email), on: true } })).json.on, true);

    // Turning it off needs a code too, then the password alone is enough again.
    const offAsk = await call('/me/two-factor', { token: person.token, body: { on: false } });
    assert.equal(offAsk.status, 200, JSON.stringify(offAsk.json));
    const off = await call('/me/two-factor/confirm', { token: person.token, body: { ticket: offAsk.json.ticket, code: codeFor(email), on: false } });
    assert.equal(off.status, 200, JSON.stringify(off.json));
    assert.equal(off.json.on, false);
    assert.equal(off.json.user.twoFactor, false);
    assert.ok((await call('/auth/login', { body: { email, password: 'Test12345!' } })).json.token, 'the password alone opens it again');
  });

  // An inbox can stop working (mailbox closed, the mail account's app password revoked, the address typed wrong). The
  // step then stands in front of an account nobody can open — a password reset gives a password the code still blocks —
  // so an admin can clear it (Admin → Accounts) and the server can do the same when no admin can sign in either.
  test('an admin, or the server itself, can switch it off when the code can no longer arrive', async () => {
    const person = await register('Locked Out');
    const email = person.user.email;
    const admin = await register('Code Admin');
    const made = spawnSync(process.execPath, ['--no-warnings', 'server/admin.mjs', 'admin', admin.user.email], { cwd: root, env, encoding: 'utf8' });
    assert.equal(made.status, 0, made.stderr);
    await signedInWithGoogle(admin.token);

    // On, the way the person would: a code read from their inbox.
    const asked = await call('/me/two-factor', { token: person.token, body: { on: true } });
    assert.equal((await call('/me/two-factor/confirm', { token: person.token, body: { ticket: asked.json.ticket, code: codeFor(email) } })).json.on, true);

    // The account list says who is protected, so an admin can see it before clearing it.
    const listed = await call(`/admin/users?q=${encodeURIComponent(email)}`, { token: admin.token });
    assert.equal(listed.status, 200, JSON.stringify(listed.json));
    assert.equal(listed.json.find((a) => a.email === email)?.twoFactor, true);

    // Someone who is not an admin cannot clear anybody's step — their own included.
    assert.equal((await call(`/admin/users/${person.id}/two-factor`, { token: person.token, body: {} })).status, 403);

    // A sign-in is a challenge; the admin clears the step; that half-finished challenge dies with it.
    const login = await call('/auth/login', { body: { email, password: 'Test12345!' } });
    assert.equal(login.json.token, undefined, 'no session while the step is on');
    const cleared = await call(`/admin/users/${person.id}/two-factor`, { token: admin.token, body: {} });
    assert.equal(cleared.status, 200, JSON.stringify(cleared.json));
    assert.equal(cleared.json.twoFactor, false);
    assert.equal((await call('/auth/login/code', { body: { ticket: login.json.twoFactor.ticket, code: codeFor(email) } })).json.error.code, 'code_expired');
    assert.ok((await call('/auth/login', { body: { email, password: 'Test12345!' } })).json.token, 'the password alone opens it again');
    assert.equal((await call(`/admin/users/${person.id}/two-factor`, { token: admin.token, body: {} })).json.error.code, 'already_off');
    // ...and an admin cannot quietly strip their own from a session: that already needs a code from their inbox.
    assert.equal((await call(`/admin/users/${admin.id}/two-factor`, { token: admin.token, body: {} })).json.error.code, 'self');

    // The server's own tool, for when the inbox is broken and no admin can get in to press the button.
    const again = await call('/me/two-factor', { token: person.token, body: { on: true } });
    assert.equal((await call('/me/two-factor/confirm', { token: person.token, body: { ticket: again.json.ticket, code: codeFor(email) } })).json.on, true);
    assert.equal((await call('/auth/login', { body: { email, password: 'Test12345!' } })).json.token, undefined);
    const cli = spawnSync(process.execPath, ['--no-warnings', 'server/admin.mjs', 'twofactor', email, 'off'], { cwd: root, env, encoding: 'utf8' });
    assert.equal(cli.status, 0, cli.stderr);
    assert.match(cli.stdout, /Two-step sign-in is now off for/);
    assert.match(cli.stdout, /password alone again/);
    assert.ok((await call('/auth/login', { body: { email, password: 'Test12345!' } })).json.token, 'the CLI hands the account back to its password');
    assert.equal(spawnSync(process.execPath, ['--no-warnings', 'server/admin.mjs', 'twofactor', 'nobody@example.com', 'off'], { cwd: root, env, encoding: 'utf8' }).status, 1);
  });
});

// INDECIANA's own account (node server/admin.mjs indeciana): the house shop's real login, not an account nobody can
// sign in to. This runs last: it takes the house items back, which is the point of it.
describe('INDECIANA own account', () => {
  test('purge removes a demo account completely, orders included, and never an admin', async () => {
    const shop = await register('Purged Demo Shop', 'seller');
    const buyer = await register('Purged Demo Buyer');
    const [item] = (await call('/products?limit=1')).json;
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(join(data, 'saligue.db'));
    try { db.prepare('update products set seller_id = ? where id = ?').run(shop.id, item.id); } finally { db.close(); }
    const order = await call('/orders', { token: buyer.token, body: { items: [{ productId: item.id, quantity: 1 }], paymentMethod: 'pickup', delivery: { fullName: 'B', phone: '0780000000', city: 'Kigali', street: 'KN 1' } } });
    assert.equal(order.status, 200, JSON.stringify(order.json));

    const run = spawnSync(process.execPath, ['--no-warnings', 'server/admin.mjs', 'purge', shop.user.email], { cwd: root, env, encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /removed \(1 outfits, 1 orders\)/);
    assert.equal((await call('/auth/login', { body: { email: shop.user.email, password: 'Test12345!' } })).status, 401);
    assert.deepEqual((await call('/orders', { token: buyer.token })).json, [], "the buyer's side of the order goes too");

    const admin = await register('Unpurgeable Admin');
    spawnSync(process.execPath, ['--no-warnings', 'server/admin.mjs', 'admin', admin.user.email], { cwd: root, env, encoding: 'utf8' });
    assert.notEqual(spawnSync(process.execPath, ['--no-warnings', 'server/admin.mjs', 'purge', admin.user.email], { cwd: root, env, encoding: 'utf8' }).status, 0);
  });

  test('has an email, a password and the main admin role', async () => {
    const run = spawnSync(process.execPath, ['--no-warnings', 'server/admin.mjs', 'indeciana', 'House-test-pass1'], { cwd: root, env, encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /indeciana@gmail\.com is INDECIANA's own account/);

    const login = await call('/auth/login', { body: { email: 'indeciana@gmail.com', password: 'House-test-pass1' } });
    assert.equal(login.status, 200, JSON.stringify(login.json));
    assert.equal(login.json.user.email, 'indeciana@gmail.com');
    assert.equal(login.json.user.role, 'seller', 'a shop of its own');
    assert.equal(login.json.user.official, true);
    assert.equal(login.json.user.adminLevel, 1, 'a main admin (type 1), beside Felix');
    // A password alone does not open admin; the same account signed in with Google does.
    assert.equal((await call('/admin/admins', { token: login.json.token })).json.error?.code, 'two_factor_required');
    await signedInWithGoogle(login.json.token);
    assert.equal((await call('/admin/admins', { token: login.json.token })).status, 200);

    // `noadmin` takes admin rights away, but never from the last main admin.
    const other = await register('Second Main Admin');
    spawnSync(process.execPath, ['--no-warnings', 'server/admin.mjs', 'admin', other.user.email], { cwd: root, env, encoding: 'utf8' });
    const removed = spawnSync(process.execPath, ['--no-warnings', 'server/admin.mjs', 'noadmin', other.user.email], { cwd: root, env, encoding: 'utf8' });
    assert.equal(removed.status, 0, removed.stderr);
    assert.match(removed.stdout, /is no longer an admin/);

    // The house items are sold by it from now on, so they sit in its Seller Center instead of a shop nobody owns.
    const house = (await call('/products?limit=100')).json.filter((p) => p.official);
    assert.ok(house.length > 0);
    assert.ok(house.every((p) => p.sellerId === login.json.user.id));
  });
});

// An item holds up to 10 pictures and videos, like a photo post: the first photo, more photos sent one by one, and
// one video — 10 photos, or 9 and the video. More photos keep the shop's order and can be reordered or taken off.
describe('item photos', () => {
  test('up to 10 photos, or 9 and a video; reordered and removed by the shop only', async () => {
    const sql = (statement, ...args) => {
      const db = new DatabaseSync(join(data, 'saligue.db'));
      try { return db.prepare(statement).run(...args); } finally { db.close(); }
    };
    const shop = await register('Photo Shop', 'seller');
    const stranger = await register('Photo Stranger');
    const item = (await call('/products?limit=1')).json[0];
    sql('update products set seller_id = ?, photos = null, video = null where id = ?', shop.id, item.id);
    // Each one different, so each is its own file (files are named by their bytes).
    const photo = (n) => `data:image/png;base64,${Buffer.from(`not really a png ${n}`).toString('base64')}`;

    assert.equal((await call(`/products/${item.id}/photos`, { token: stranger.token, body: { image: photo(0) } })).status, 403);
    assert.equal((await call(`/products/${item.id}/photos`, { token: shop.token, body: { image: 'data:text/html;base64,PGI+' } })).status, 400);
    let photos = [];
    for (let n = 1; n <= 9; n += 1) {
      const r = await call(`/products/${item.id}/photos`, { token: shop.token, body: { image: photo(n) } });
      assert.equal(r.status, 200, JSON.stringify(r.json));
      photos = r.json.photos;
    }
    assert.equal(photos.length, 9, 'the first photo and 9 more make 10');
    assert.ok(photos.every((p) => p.startsWith('/media/')));
    const full = await call(`/products/${item.id}/photos`, { token: shop.token, body: { image: photo(10) } });
    assert.equal(full.status, 400);
    assert.equal(full.json.error.code, 'too_many_media');
    assert.deepEqual((await call(`/products/${item.id}`)).json.photos, photos, 'shown in the shop\'s order');

    // A video takes one place: with it, 8 more photos fit, so the ninth must go before a video can be added.
    const reversed = [...photos].reverse();
    assert.equal((await call(`/products/${item.id}/photos`, { method: 'PUT', token: shop.token, body: { photos: reversed } })).status, 200);
    assert.deepEqual((await call(`/products/${item.id}`)).json.photos, reversed);
    assert.equal((await call(`/products/${item.id}/photos`, { method: 'PUT', token: shop.token, body: { photos: ['/media/someone-elses.jpg'] } })).status, 400, 'only photos the item has');
    assert.equal((await call(`/products/${item.id}/photos`, { method: 'PUT', token: stranger.token, body: { photos: [] } })).status, 403);
    assert.equal((await call(`/products/${item.id}/photos`, { method: 'PUT', token: shop.token, body: { photos: reversed.slice(0, 8) } })).status, 200);
    sql("update products set video = '/media/clip.mp4' where id = ?", item.id);
    const noRoom = await call(`/products/${item.id}/photos`, { token: shop.token, body: { image: photo(11) } });
    assert.equal(noRoom.json.error?.code, 'too_many_media', '8 more photos, the first and a video already make 10');
    assert.equal((await call(`/products/${item.id}/photos`, { method: 'PUT', token: shop.token, body: { photos: [] } })).status, 200);
    assert.deepEqual((await call(`/products/${item.id}`)).json.photos, []);
  });
});

// Admin → Platform shows how many accounts opened the phone app on each version. The app says its version from 2.66
// on; an older app is still known by where it calls from (Capacitor's localhost), and the website is never counted.
describe('app versions', () => {
  test('counted per account: the version an app says, older apps as 0, the website not at all', async () => {
    const sql = (statement, ...args) => {
      const db = new DatabaseSync(join(data, 'saligue.db'));
      try { return db.prepare(statement).run(...args); } finally { db.close(); }
    };
    const fresh = await register('New App Phone');
    const old = await register('Old App Phone');
    const web = await register('Website Visitor');
    const admin = await register('Version Admin');
    sql('update users set admin = 1, two_factor = 1, admin_level = 1 where id = ?', admin.id);

    assert.equal((await call('/app/version?v=77&n=2.66', { token: fresh.token })).status, 200);
    assert.equal((await call('/app/version', { token: old.token, headers: { Origin: 'https://localhost' } })).status, 200);
    assert.equal((await call('/app/version', { token: web.token })).status, 200);
    // The same phone opening twice is one line, and the newest version it said.
    await call('/app/version?v=77&n=2.66', { token: fresh.token, headers: { Origin: 'https://localhost' } });

    const rows = (await call('/admin/platform', { token: admin.token })).json.appVersions;
    assert.deepEqual(rows.find((r) => r.code === 77), { code: 77, name: '2.66', n: 1 });
    assert.equal(rows.find((r) => r.code === 0)?.n, 1, 'an app too old to say its version');
    assert.equal(rows.reduce((sum, r) => sum + r.n, 0), 2, 'the website is not counted');
    assert.equal((await call('/admin/platform', { token: fresh.token })).status, 403);
  });
});

// "Continue with Google" lands in the account someone already made with their Gmail address and a password — also
// when they typed it with other dots, a +tag or googlemail.com — and an account made with Google, which has no
// password, is told how to sign in where there is no Google button (the phone app) instead of "incorrect".
describe('Google sign-in and existing accounts', () => {
  // The phone apps: Google signs in in the phone's browser, which gets a one-time code for the app; only the app's
  // secret (whose SHA-256 the page was given) turns it into a session, and only once.
  test('the app signs in with Google through the browser, with a one-time code bound to its secret', async () => {
    const { createHash } = await import('node:crypto');
    const sql = (statement, ...args) => {
      const db = new DatabaseSync(join(data, 'saligue.db'));
      try { return db.prepare(statement).run(...args); } finally { db.close(); }
    };
    sql("insert into app_config (key, value) values ('google', ?) on conflict(key) do update set value = excluded.value", JSON.stringify({ clientId: GOOGLE_CLIENT }));
    try {
      const verifier = 'v'.repeat(43);
      const challenge = createHash('sha256').update(verifier).digest('base64url');
      const credential = googleToken({ email: 'app.google.user@gmail.com', name: 'App User' });
      assert.equal((await call('/auth/google/app', { body: { credential, challenge: 'short' } })).json.error.code, 'invalid_challenge');
      const handed = await call('/auth/google/app', { body: { credential, challenge, birthDate: '1995-02-03' } });
      assert.equal(handed.status, 200, JSON.stringify(handed.json));
      assert.equal(handed.json.token, undefined, 'the browser is not signed in');

      // The right secret: a session, once.
      const session = await call('/auth/google/app/redeem', { body: { code: handed.json.code, verifier } });
      assert.equal(session.status, 200, JSON.stringify(session.json));
      assert.equal(session.json.user.email, 'app.google.user@gmail.com');
      assert.equal((await call('/auth/me', { token: session.json.token })).json.user?.email, 'app.google.user@gmail.com');
      assert.equal((await call('/auth/google/app/redeem', { body: { code: handed.json.code, verifier } })).json.error.code, 'code_expired');

      // A caught code without the secret is refused, and the code is spent.
      const again = await call('/auth/google/app', { body: { credential, challenge } });
      assert.equal((await call('/auth/google/app/redeem', { body: { code: again.json.code, verifier: 'w'.repeat(43) } })).json.error.code, 'code_expired');
      assert.equal((await call('/auth/google/app/redeem', { body: { code: again.json.code, verifier } })).json.error.code, 'code_expired');
    } finally {
      sql("delete from app_config where key = 'google'");
    }
  });

  test('same Gmail inbox, same account; a Google-only account is told how to sign in', async () => {
    const sql = (statement, ...args) => {
      const db = new DatabaseSync(join(data, 'saligue.db'));
      try { return db.prepare(statement).run(...args); } finally { db.close(); }
    };
    sql("insert into app_config (key, value) values ('google', ?) on conflict(key) do update set value = excluded.value", JSON.stringify({ clientId: GOOGLE_CLIENT }));
    try {
      const birthDate = '1990-05-01';
      const made = await call('/auth/register', { body: { email: 'Felix.Habi+shop@googlemail.com', password: 'secret123', name: 'Felix', birthDate, acceptTerms: true, role: 'buyer' } });
      assert.equal(made.status, 200, JSON.stringify(made.json));
      const viaGoogle = await call('/auth/google', { body: { credential: googleToken({ email: 'felixhabi@gmail.com', name: 'Felix H' }) } });
      assert.equal(viaGoogle.status, 200, JSON.stringify(viaGoogle.json));
      assert.equal(viaGoogle.json.user.id, made.json.user.id, 'the account made with a password, not a new one');
      assert.ok(!viaGoogle.json.isNew);

      // Not verified by Google, a stranger's client, or another provider's dots: never someone else's account.
      assert.equal((await call('/auth/google', { body: { credential: googleToken({ email: 'felixhabi@gmail.com', email_verified: 'false' }) } })).status, 401);
      assert.equal((await call('/auth/google', { body: { credential: googleToken({ email: 'felixhabi@gmail.com', aud: 'someone-else.apps.googleusercontent.com' }) } })).status, 401);
      assert.equal((await call('/auth/google', { body: { credential: 'junk' } })).status, 401);
      const yahoo = await call('/auth/register', { body: { email: 'a.b@yahoo.com', password: 'secret123', name: 'AB', birthDate, acceptTerms: true, role: 'buyer' } });
      const other = await call('/auth/google', { body: { credential: googleToken({ email: 'ab@yahoo.com' }), birthDate } });
      assert.notEqual(other.json.user?.id, yahoo.json.user.id, 'dots only mean nothing at Gmail');

      // An account made with Google has no password: the app's email form says what to do.
      const fresh = await call('/auth/google', { body: { credential: googleToken({ email: 'only.google@gmail.com', name: 'Only Google' }), birthDate } });
      assert.equal(fresh.status, 200, JSON.stringify(fresh.json));
      assert.equal(fresh.json.isNew, true);
      const tried = await call('/auth/login', { body: { email: 'only.google@gmail.com', password: 'anything' } });
      assert.equal(tried.status, 401);
      assert.equal(tried.json.error.code, 'google_account');
      assert.match(tried.json.error.message, /Forgot password/);
      // A wrong password on a password account still says only "incorrect".
      assert.equal((await call('/auth/login', { body: { email: 'felix.habi+shop@googlemail.com', password: 'wrong-one' } })).json.error.code, 'invalid_credentials');
    } finally {
      sql("delete from app_config where key = 'google'");
    }
  });
});

// Launch offer: the first 30 shops get the verification badge free for a year; documents are still checked.
describe('launch verification offer', () => {
  const dbDo = async (fn) => {
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(join(data, 'saligue.db'));
    try { return fn(db); } finally { db.close(); }
  };
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

  test('the last free place verifies for free for a year, the next shop pays', async () => {
    const shop = await register('Launch Shop', 'seller');
    // Every older shop already has its place and one is left, so this shop gets the last one.
    await dbDo((db) => {
      db.prepare('update users set launch_badge = null').run();
      db.prepare("update users set launch_badge = 'taken' where role = 'seller' and id != ?").run(shop.id);
      const taken = db.prepare('select count(*) as n from users where launch_badge is not null').get().n;
      db.prepare("insert or replace into app_config (key, value) values ('launch_badge', ?)").run(JSON.stringify({ shops: taken + 1 }));
    });
    const mine = await call('/verification', { token: shop.token });
    assert.equal(mine.json.launchFree, 365);
    const late = await register('Late Shop', 'seller');
    assert.equal((await call('/verification', { token: late.token })).json.launchFree, 0, 'only 30 places');

    const sent = await call('/verification', { token: shop.token, body: { type: 'passport', legalName: 'Launch Owner', docNumber: 'PC123456', country: 'Rwanda', files: { front: png, selfie: png } } });
    assert.equal(sent.json.status, 'in_review', 'nothing to pay');

    const admin = await register('Launch Admin');
    await dbDo((db) => db.prepare('update users set admin = 1, two_factor = 1, admin_level = 1 where id = ?').run(admin.id));
    assert.equal((await call(`/admin/verifications/${sent.json.id}`, { token: admin.token, body: { decision: 'approve' } })).status, 200);
    const after = (await call('/verification', { token: shop.token })).json;
    assert.equal(after.verified, true);
    const days = (Date.parse(after.verifiedUntil) - Date.now()) / 86_400_000;
    assert.ok(days > 364 && days <= 365, `a full year, got ${days}`);
    assert.equal(after.launchFree, 0, 'the free year is used once');
    await dbDo((db) => db.prepare("delete from app_config where key = 'launch_badge'").run());
  });
});
