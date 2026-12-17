// Small admin tool for the Saligue database.
//   node server/admin.mjs official <email>      mark an account as INDECIANA (official)
//   node server/admin.mjs unofficial <email>    remove the official mark
//   node server/admin.mjs admin <email>         make an account a main admin (type 1: everything, manages sub-admins)
//   node server/admin.mjs noadmin <email>       take every admin right from an account (never the last main admin)
//   node server/admin.mjs purge <email>         remove a test or demo account completely, orders included (never an admin)
//   node server/admin.mjs indeciana [password]  INDECIANA's own account: indeciana@gmail.com, the official shop, main admin (password: 8+ chars; kept if left out)
//   node server/admin.mjs password <email> <new password>   set an account's password (signs it out everywhere)
//   node server/admin.mjs twofactor <email> off|on          two-step sign-in (a code emailed to the account): "off" for
//                                               an account whose code can no longer arrive, which would otherwise shut it
//   node server/admin.mjs users                 list accounts
//   node server/admin.mjs support               list support requests
//   node server/admin.mjs google <client id>    switch on Google sign-in (OAuth "Web application" client ID);
//                                               it prints the origins Google Cloud must also authorize
//   node server/admin.mjs mail <smtp url> [from] send real emails, e.g.
//                                               smtp://you%40gmail.com:APP_PASSWORD@smtp.gmail.com:587?requireTLS=true
//                                               (the login is checked before it is saved); "mail off" disconnects
//   node server/admin.mjs site <url>            the website's public address, used in links inside emails
//   node server/admin.mjs reports               reported items (hidden ones first)
//   node server/admin.mjs show <product id>     put a hidden item back after review (the AI learns look-alikes are fine)
//   node server/admin.mjs remove <product id>   remove a reported item as not fashion (the AI learns to refuse look-alikes)
//   node server/admin.mjs payments <secret key> <secret hash> [currency] [rate]
//                                               switch on online payments (Flutterwave), e.g. ... FLWSECK-xxx myhash RWF 1450
//   node server/admin.mjs payments off          switch online payments off
//   node server/admin.mjs testmail <email>      send a test email (shows whether the mail account works)
//   node server/admin.mjs fitphotos             refit saved profile photos whose logo is cut by the circle (safe to repeat)
//   node server/admin.mjs aiserver <url> <key>   use Saligue's own AI server (ai-server/install.sh) first; "off" to stop
//   node server/admin.mjs tryon <fal key>        unlimited realistic try-on with FASHN on fal.ai (pay per image); "off" to stop
import { randomBytes, randomUUID, scryptSync } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { db, json, makeUsername, transaction } from './db.mjs';
import { learn } from './learn.mjs';
import { sendEmail, verifyMailAccount } from './mail.mjs';
// The site's public address, read the way the builds read it (SITE_URL, /etc/saligue.env, then today's tunnel name).
import { HOME_ADDRESS, siteUrl, toOrigins } from '../scripts/site-url.mjs';

const [command, email] = process.argv.slice(2);

/** scrypt hash in the same format server/index.mjs checks: scrypt$<salt>$<hash>. */
function hashPassword(password) {
  const salt = randomBytes(16);
  return ['scrypt', salt.toString('hex'), scryptSync(password, salt, 64).toString('hex')].join(String.fromCharCode(36));
}

/**
 * Every address the site is opened on, as origins (scheme://host[:port]): today's public address, the fixed one the
 * installed apps fall back to, and the port `npm run dev` serves on. These are the entries Google Cloud needs.
 */
function signInOrigins() {
  return toOrigins([siteUrl(), HOME_ADDRESS, 'https://www.saligue.com', 'http://localhost:9002']);
}

if (command === 'official' || command === 'unofficial') {
  const flag = command === 'official' ? 1 : 0;
  const user = db.prepare('select id from users where email = ?').get(String(email ?? '').toLowerCase());
  if (!user) {
    console.error(`No account with the email ${email}.`);
    process.exit(1);
  }
  db.prepare('update users set official = ? where id = ?').run(flag, user.id);
  db.prepare('update products set official = ? where seller_id = ?').run(flag, user.id);
  console.log(`${email} is ${flag ? 'now' : 'no longer'} INDECIANA's official account.`);
} else if (command === 'password') {
  const password = process.argv[4] ?? '';
  if (password.length < 8) {
    console.error('Usage: node server/admin.mjs password <email> <new password (8+ characters)>');
    process.exit(1);
  }
  const user = db.prepare('select id, two_factor from users where lower(email) = ?').get(String(email ?? '').toLowerCase());
  if (!user) {
    console.error(`No account with the email ${email}.`);
    process.exit(1);
  }
  db.prepare('update users set password_hash = ? where id = ?').run(hashPassword(password), user.id);
  db.prepare('delete from sessions where user_id = ?').run(user.id);
  console.log(`Password changed for ${email}. Log in again with the new password.`);
  // A new password is not enough on its own when the account also asks for a code from its inbox.
  if (user.two_factor) console.log('Two-step sign-in is on for this account, so a code emailed to it is asked for too. If no code can arrive: node server/admin.mjs twofactor ' + email + ' off');
} else if (command === 'twofactor') {
  // Here the second argument is an email address and the third is off or on: the way into an account whose code cannot
  // be delivered (mailbox closed, the mail account's app password revoked, the address typed wrong). Turning it off
  // hands the account back to its password alone; the person is told by email, and `password` sets a new one.
  const action = String(process.argv[4] ?? '').toLowerCase();
  if (action !== 'off' && action !== 'on') {
    console.error('Usage: node server/admin.mjs twofactor <email> off | on');
    process.exit(1);
  }
  const person = db.prepare('select id, email, two_factor from users where lower(email) = ? and is_guest = 0').get(String(email ?? '').toLowerCase());
  if (!person) {
    console.error(`No account with the email ${email}.`);
    process.exit(1);
  }
  const on = action === 'on';
  db.prepare('update users set two_factor = ? where id = ?').run(on ? 1 : 0, person.id);
  // Codes already mailed die with the change, so a challenge open in a lost tab cannot still sign in.
  db.prepare('delete from login_codes where user_id = ?').run(person.id);
  console.log(`Two-step sign-in is now ${on ? 'on' : 'off'} for ${person.email}.`);
  if (!on) console.log(`They can sign in with their password alone again. Set a new one with: node server/admin.mjs password ${person.email} <new password>`);
} else if (command === 'admin') {
  const done = db.prepare('update users set admin = 1, admin_level = 1 where email = ?').run(String(email ?? '').toLowerCase());
  console.log(done.changes ? `${email} can now open Platform settings (Me → Platform settings).` : `No account with the email ${email}.`);
  if (!done.changes) process.exit(1);
} else if (command === 'fitphotos') {
  const { fitAvatar } = await import('./avatar-fit.mjs');
  const { MEDIA_DIR, releaseMedia, storeImage } = await import('./media.mjs');
  let fixed = 0;
  const people = db.prepare("select id, email, avatar from users where avatar is not null").all();
  for (const u of people) {
    const file = /^\/media\/([\w-]+\.\w+)$/.exec(u.avatar)?.[1];
    const bytes = file && existsSync(join(MEDIA_DIR, file)) ? readFileSync(join(MEDIA_DIR, file)) : Buffer.from(u.avatar.split(',')[1] ?? '', 'base64');
    const fitted = await fitAvatar(bytes);
    if (!fitted) continue;
    // Only if it is still the photo that was read: someone may have just chosen a new one.
    const { changes } = db.prepare('update users set avatar = ? where id = ? and avatar = ?').run(storeImage(`data:image/jpeg;base64,${fitted.toString('base64')}`), u.id, u.avatar);
    if (!changes) continue;
    releaseMedia(u.avatar);
    fixed += 1;
    console.log(`refitted: ${u.email}`);
  }
  console.log(`${people.length} profile photos checked, ${fixed} refitted.`);
} else if (command === 'purge') {
  // Removes a test or demo account completely, for a clean start: the account, its items, lessons and lives, its
  // orders on both sides, its money records, and every row that points at it. Unlike deleting an account in the app,
  // nothing is kept for the other side, so it is for accounts that never traded for real. Admins are refused.
  const target = db.prepare('select id, email, admin_level from users where email = ?').get(String(email ?? '').toLowerCase());
  if (!target) { console.error(`No account with the email ${email}.`); process.exit(1); }
  if (target.admin_level) { console.error(`${target.email} is an admin: take admin away first (noadmin <email>).`); process.exit(1); }
  const counts = {};
  transaction(() => {
    counts.orders = db.prepare('delete from orders where buyer_id = ? or seller_id = ?').run(target.id, target.id).changes;
    counts.items = db.prepare('delete from products where seller_id = ?').run(target.id).changes;
    db.prepare('delete from lessons where user_id = ?').run(target.id);
    db.prepare('delete from lives where seller_id = ?').run(target.id);
    for (const { name } of db.prepare("select name from sqlite_master where type = 'table' and name not like 'sqlite_%'").all()) {
      if (name === 'users') continue;
      for (const fk of db.prepare(`pragma foreign_key_list("${name}")`).all()) {
        if (fk.table === 'users') db.prepare(`delete from "${name}" where "${fk.from}" = ?`).run(target.id);
      }
    }
    db.prepare('delete from security_events where user_id = ?').run(target.id);
    db.prepare('delete from sign_ins where user_id = ?').run(target.id);
    db.prepare('delete from users where id = ?').run(target.id);
  });
  console.log(`${target.email} removed (${counts.items} outfits, ${counts.orders} orders). Restart saligue so the app forgets them at once.`);
} else if (command === 'noadmin') {
  // Takes every admin right from an account. Saligue always keeps one main admin, so the last one cannot be removed.
  const target = db.prepare('select id, email, admin_level from users where email = ?').get(String(email ?? '').toLowerCase());
  if (!target) { console.error(`No account with the email ${email}.`); process.exit(1); }
  if (target.admin_level === 1 && db.prepare('select count(*) as n from users where admin_level = 1').get().n < 2) {
    console.error('This is the only main admin: make another account main admin first (admin <email>).');
    process.exit(1);
  }
  db.prepare("update users set admin = 0, admin_level = 0, admin_perms = '[]' where id = ?").run(target.id);
  console.log(`${target.email} is no longer an admin.`);
  const left = db.prepare('select email, admin_level from users where admin = 1 or admin_level > 0').all();
  console.log(`Admins now: ${left.map((a) => `${a.email} (${a.admin_level === 1 ? 'main' : 'sub'})`).join(', ') || 'none'}`);
} else if (command === 'indeciana') {
  // INDECIANA's own account: the house shop's real login (email and password), a seller so it has a shop and a
  // Seller Center, official so its items are the house ones, and type 1 main admin beside Felix (everything).
  // Safe to run again: it repairs whatever is missing and takes the house items back.
  const HOUSE_EMAIL = 'indeciana@gmail.com';
  // The password is given on the command line (or SALIGUE_HOUSE_PASSWORD), never written in this file: the repository
  // is on GitHub. Left out, an existing account keeps its password and a new one gets a random one, printed once.
  const given = process.argv[3] ?? process.env.SALIGUE_HOUSE_PASSWORD ?? '';
  if (given && given.length < 8) {
    console.error('The password needs 8 or more characters.');
    process.exit(1);
  }
  const HOUSE_SHOP = { name: 'INDECIANA', phone: '+250 788 000 222', whatsapp: '+250 788 000 222', country: 'Rwanda', city: 'Kigali', district: 'Gasabo', street: 'KG 7 Ave', landmark: 'Kigali Heights', hours: 'Every day 9:00–21:00' };
  const existing = db.prepare('select id, password_hash from users where lower(email) = ? and is_guest = 0').get(HOUSE_EMAIL);
  const password = given || (existing?.password_hash ? null : randomBytes(9).toString('base64url'));
  const hash = password ? hashPassword(password) : existing.password_hash;
  const id = existing?.id ?? randomUUID();
  let items = 0;
  transaction(() => {
    if (existing) {
      db.prepare(`update users set display_name = 'INDECIANA', role = 'seller', official = 1, admin = 1, admin_level = 1, admin_perms = '[]',
        password_hash = ?, suspended = 0, suspend_reason = null, suspended_at = null, delete_after = null,
        shop = coalesce(nullif(shop, ''), ?), username = coalesce(username, ?) where id = ?`)
        .run(hash, json(HOUSE_SHOP), makeUsername('indeciana', id), id);
    } else {
      db.prepare(`insert into users (id, email, display_name, username, role, official, admin, admin_level, admin_perms, password_hash, shop, created_at)
        values (?, ?, 'INDECIANA', ?, 'seller', 1, 1, 1, '[]', ?, ?, ?)`)
        .run(id, HOUSE_EMAIL, makeUsername('indeciana', id), hash, json(HOUSE_SHOP), new Date().toISOString());
    }
    // The house items (everything marked as INDECIANA's) are sold by this account from now on, so they open on its
    // page and sit in its Seller Center instead of an account nobody can sign in to.
    items = db.prepare('update products set seller_id = ?, seller = ?, seller_email = ?, shop = coalesce(shop, ?) where official = 1 and seller_id != ?')
      .run(id, 'INDECIANA', HOUSE_EMAIL, json(HOUSE_SHOP), id).changes;
    // Only a new password signs it out everywhere.
    if (password) db.prepare('delete from sessions where user_id = ?').run(id);
  });
  const said = given ? 'the password you gave' : password ? `password ${password} — change it after signing in` : 'its password unchanged';
  console.log(`${HOUSE_EMAIL} is INDECIANA's own account (${said}, main admin type 1) and ${items} house outfit(s) belong to it.`);
} else if (command === 'users') {
  console.table(db.prepare('select email, display_name as name, role, official, created_at from users where is_guest = 0 order by created_at').all());
} else if (command === 'support') {
  console.table(db.prepare('select created_at, email, subject, message from support_requests order by created_at desc').all());
} else if (command === 'reports') {
  console.table(db.prepare(`select p.id, p.name, p.seller, p.hidden, count(r.user_id) as reports, group_concat(distinct r.reason) as reasons
    from reports r join products p on p.id = r.product_id group by p.id order by p.hidden desc, reports desc`).all());
} else if (command === 'takedowns') {
  // Notices sent from /takedown. Open ones first; `hidden` 1 means the notice took the item out of sight.
  console.table(db.prepare(`select t.id, t.created_at as sent, t.status, t.rights, t.claimant_name as sender, t.claimant_email as email,
      coalesce(p.name, t.url) as about, t.hidden
    from takedowns t left join products p on p.id = t.target_id
    order by (t.status = 'open') desc, t.created_at desc limit 50`).all());
  console.log('Decide with: node server/admin.mjs takedown <notice id> restore | keep | remove');
} else if (command === 'takedown') {
  // Here the second argument is a notice id, the third is restore (the notice was wrong), keep (it stays hidden)
  // or remove (delete the item).
  const decision = process.argv[4];
  const notice = db.prepare('select * from takedowns where id = ?').get(String(email ?? ''));
  if (!notice) {
    console.error('No notice with this id. See them with: node server/admin.mjs takedowns');
    process.exit(1);
  }
  if (!['restore', 'keep', 'remove'].includes(decision ?? '')) {
    console.error('Usage: node server/admin.mjs takedown <notice id> restore | keep | remove');
    process.exit(1);
  }
  const product = notice.target_id ? db.prepare('select id, name from products where id = ?').get(notice.target_id) : null;
  if (decision === 'restore' && product) db.prepare('update products set hidden = 0 where id = ?').run(product.id);
  if (decision === 'remove' && product) db.prepare('delete from products where id = ?').run(product.id);
  db.prepare('update takedowns set status = ?, decided_at = ? where id = ?')
    .run(decision === 'restore' ? 'rejected' : 'actioned', new Date().toISOString(), notice.id);
  console.log(`${product ? `"${product.name}"` : notice.url} → ${decision === 'restore' ? 'visible again' : decision === 'remove' ? 'removed' : 'stays hidden'}.`);
  console.log(`Answer the sender at ${notice.claimant_email} (the notice is kept in the takedowns table).`);
} else if (command === 'remove') {
  // Here the second argument is a product id.
  const product = db.prepare('select id, name, embedding from products where id = ?').get(String(email ?? ''));
  if (!product) {
    console.error('No outfit with this id.');
    process.exit(1);
  }
  if (product.embedding) learn(JSON.parse(product.embedding), 'not_fashion', product.id);
  db.prepare('delete from products where id = ?').run(product.id);
  console.log(`Removed "${product.name}". Photos that look like it will be refused from now on.`);
} else if (command === 'show') {
  // Here the second argument is a product id.
  const shown = db.prepare('select embedding from products where id = ?').get(String(email ?? ''));
  if (shown?.embedding) learn(JSON.parse(shown.embedding), 'fashion', String(email));
  db.prepare('update products set hidden = 0 where id = ?').run(String(email ?? ''));
  db.prepare('delete from reports where product_id = ?').run(String(email ?? ''));
  console.log('The outfit is visible again and its reports are cleared.');
} else if (command === 'google') {
  // Here the second argument is the Google OAuth client ID, not an email.
  const clientId = String(email ?? '').trim();
  if (!clientId) {
    console.error('Usage: node server/admin.mjs google <client id>   (the "Web application" OAuth client, ending in .apps.googleusercontent.com)');
    process.exit(1);
  }
  // A secret (GOCSPX-…) or the project number is stored just as happily and then fails at the button, so refuse it here.
  if (!clientId.endsWith('.apps.googleusercontent.com')) {
    console.error('That is not a client ID: it ends in .apps.googleusercontent.com (the "Client secret" starts with GOCSPX-). Nothing was changed.');
    process.exit(1);
  }
  db.prepare("insert into app_config (key, value) values ('google', ?) on conflict(key) do update set value = excluded.value")
    .run(JSON.stringify({ clientId }));
  console.log('Google sign-in is switched on. Restart is not needed.');
  // The other half lives in Google Cloud and nothing here can do it: Google compares the address the page was
  // loaded from (window.location.origin) with the client's "Authorized JavaScript origins" and answers
  // 400: origin_mismatch when it is missing. Scheme, host and port must match exactly — no path, no trailing
  // slash — one entry per address, and a bare IP address cannot be entered at all.
  const origins = signInOrigins();
  console.log('');
  console.log('Still to do in Google Cloud — Credentials → that client → Authorized JavaScript origins, one entry each:');
  for (const origin of origins) console.log(`  ${origin}`);
  if (origins.some((origin) => /\.trycloudflare\.com$/.test(origin))) {
    console.log('A Cloudflare quick tunnel gets a new name each time it restarts, and a new name is a new origin: add it');
    console.log('too, or point SITE_URL at a real domain (deploy/switch-domain.sh), which is only entered once.');
  }
} else if (command === 'mail' && String(email ?? '').trim() === 'off') {
  // Like `payments off`: leave nothing behind. A saved "off" would read as a connected mail account, so the two-step
  // card would stop warning while every code it mailed failed silently.
  db.prepare("delete from app_config where key = 'mail'").run();
  console.log('No mail account is connected. Emails are kept in data/outbox/ instead of being sent.');
} else if (command === 'mail' || command === 'site') {
  const value = String(email ?? '').trim();
  const from = process.argv[4];
  if (command === 'site') {
    // Links inside emails are built from this, so a typo here only shows up as a dead "Open Saligue" button.
    if (!/^https?:\/\//i.test(value)) {
      console.error('Give the website address with its scheme, e.g. https://78-47-151-100.sslip.io');
      process.exit(1);
    }
  }
  if (command === 'mail') {
    if (!/^smtps?:\/\//i.test(value)) {
      console.error('Give the mail server address with the account in it, e.g.\n'
        + '  node server/admin.mjs mail \'smtp://you%40gmail.com:APP_PASSWORD@smtp.gmail.com:587?requireTLS=true\' \'Saligue by INDECIANA\'');
      process.exit(1);
    }
    // Log in before saving, so a wrong app password is caught here once instead of every email failing quietly later.
    // Port 587 with STARTTLS on purpose: many hosts block outgoing 465 and 25.
    try {
      await verifyMailAccount(value);
    } catch (error) {
      const reason = String(error?.message ?? error);
      console.error(/535|Invalid login|Username and Password not accepted|auth/i.test(reason)
        ? 'The mail server refused the login. For Gmail: turn on 2-Step Verification, create an App Password (Google Account → Security → App passwords), use that instead of the normal password, and write @ in the address as %40.'
        : `Could not reach the mail server: ${reason}`);
      process.exit(1);
    }
  }
  const config = command === 'mail' ? { url: value, from } : { url: value };
  db.prepare('insert into app_config (key, value) values (?, ?) on conflict(key) do update set value = excluded.value').run(command, JSON.stringify(config));
  console.log(command === 'mail'
    ? 'Emails will now be sent with this mail account. Send one with: node server/admin.mjs testmail <address>'
    : `Links in emails will point to ${value}.`);
} else if (command === 'payments') {
  const [secretKey, secretHash, currency = 'RWF', rate] = process.argv.slice(3);
  if (secretKey === 'off') {
    db.prepare("delete from app_config where key = 'payments'").run();
    console.log('Online payments are off. Checkout offers Mobile Money to the shop, cash on delivery and pickup.');
  } else if (!secretKey || !secretHash) {
    console.error('Usage: node server/admin.mjs payments <secret key> <secret hash> [currency] [rate]');
    process.exit(1);
  } else {
    const upper = currency.toUpperCase();
    const value = Number(rate || (upper === 'USD' ? 1 : 0));
    if (!(value > 0)) {
      console.error(`Give the exchange rate: how many ${upper} one listed dollar is worth, e.g. 1450.`);
      process.exit(1);
    }
    db.prepare("insert into app_config (key, value) values ('payments', ?) on conflict(key) do update set value = excluded.value")
      .run(JSON.stringify({ secretKey, secretHash, currency: upper, rate: value }));
    console.log(`Online payments are on (${upper}, 1 USD = ${value} ${upper}). Set the Flutterwave webhook URL to <your site>/api/payments/webhook with the same secret hash.`);
  }
} else if (command === 'aiserver') {
  const key = process.argv[4];
  if (!email || email === 'off') {
    db.prepare("delete from app_config where key = 'aiserver'").run();
    console.log('Own AI server is disconnected.');
  } else if (!key) {
    console.error('Usage: node server/admin.mjs aiserver <https://address> <secret key>');
    process.exit(1);
  } else {
    db.prepare("insert into app_config (key, value) values ('aiserver', ?) on conflict(key) do update set value = excluded.value")
      .run(JSON.stringify({ url: String(email).replace(/\/+$/, ''), key }));
    console.log('Saligue now uses its own AI server first. No restart needed.');
  }
} else if (command === 'tryon') {
  if (!email || email === 'off') {
    db.prepare("delete from app_config where key = 'tryon'").run();
    console.log('Unlimited try-on is off; the free models are used (they have a daily limit).');
  } else {
    db.prepare("insert into app_config (key, value) values ('tryon', ?) on conflict(key) do update set value = excluded.value").run(JSON.stringify({ falKey: String(email).trim() }));
    console.log('Unlimited try-on is on (FASHN on fal.ai). No restart needed.');
  }
} else if (command === 'testmail') {
  sendEmail(String(email ?? ''), { subject: 'Saligue test email', lines: ['If you can read this, Saligue can send emails.'] });
  setTimeout(() => process.exit(0), 8000);
} else {
  console.log('Usage: node server/admin.mjs official <email> | unofficial <email> | users | support | google <client id> | mail <smtp url> [from] | site <url> | password <email> <new password> | twofactor <email> off|on | reports | takedowns | takedown <notice id> restore|keep|remove | show <product id> | remove <product id> | payments <key> <hash> [currency] [rate] | payments off | testmail <email>');
}
