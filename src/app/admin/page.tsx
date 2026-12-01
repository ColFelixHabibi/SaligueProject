'use client';

import { CoinsAdmin, SharesAdmin, TipsAdmin } from '@/components/admin/tips-admin';
import { WithdrawalsAdmin } from '@/components/admin/withdrawals-admin';
import { BrandAdmin } from '@/components/admin/brand-admin';
import { LaunchAdmin } from '@/components/admin/launch-admin';
import { SecurityAdmin } from '@/components/admin/security-admin';

import { AppealsAdmin } from '@/components/admin/appeals-admin';
import { CommentReportsAdmin } from '@/components/admin/comment-reports-admin';

import { MonetizationAdmin } from '@/components/admin/monetization-admin';
import { OrderProblemsAdmin, SettlementsAdmin } from '@/components/admin/settlements-admin';
import { AccountsAdmin, AdminLog, AdminsAdmin, FeaturesAdmin, PaymentMethodsAdmin, PoliciesAdmin, RulesAdmin, VerificationsAdmin } from '@/components/admin/control-admin';
import { ComplianceAdmin } from '@/components/admin/compliance-admin';
import { AiLearningAdmin } from '@/components/admin/ai-learning-admin';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { BadgeCheck, Coins, CheckCircle2, ChevronRight, CircleDashed, Copy, Cpu, CreditCard, Download, EyeOff, Eye, GraduationCap, KeyRound, LayoutDashboard, Loader2, LogIn, Mail, Megaphone, Package, Radio, Rocket, Scale, ScrollText, Server, ShieldAlert, ShieldCheck, Shirt, ShoppingBag, SlidersHorizontal, UserCog, Users, Wallet, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/components/auth/auth-provider';
import { useUserRoleStore } from '@/hooks/use-user-role-store';
import { useToast } from '@/hooks/use-toast';
import { api, apiUrl, getToken } from '@/lib/api';
import { friendlyError } from '@/lib/errors';
import { cn } from '@/lib/utils';
import { Hub } from '@/components/layout/hub';

type Platform = {
  site: string;
  mail: { connected: boolean; from: string; outbox: number; fromEnv: boolean };
  payments: { enabled: boolean; currency: string; rate: number; key: string | null; webhook: string; fromEnv: boolean };
  // The addresses Google's sign-in has to accept (origins) are the other half of the switch, and only Google Cloud
  // holds them: the card shows them, so nobody has to guess which one is missing. Optional, like `hf`: this page also
  // ships inside the installed apps, which may be talking to a server older than this field.
  google?: { on: boolean; clientId: string | null; origins: string[]; fromEnv: boolean };
  tryon: { unlimited: boolean; key: string | null; fromEnv: boolean };
  hf?: { key: string | null; fromEnv: boolean };
  aiServer: { url: string; ok: boolean; reason?: string; gpu?: string | null; memoryGb?: number | null; ready?: boolean; busy?: boolean; fromEnv: boolean } | null;
  live: { enabled: boolean };
  appVersions?: { code: number; name: string | null; n: number }[];
  stats: { users: number; products: number; orders: number };
};

// These settings are checked with the outside services before they are saved here: a mail server login, Flutterwave,
// Hugging Face and the GPU server all take their own time to answer, so they are given longer than a usual call.
const SLOW = 60_000;

function Status({ on, label }: { on: boolean; label: [string, string] }) {
  return on ? (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-600"><CheckCircle2 className="h-3.5 w-3.5" /> {label[0]}</span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-600"><CircleDashed className="h-3.5 w-3.5" /> {label[1]}</span>
  );
}

function Steps({ items }: { items: React.ReactNode[] }) {
  return (
    <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
      {items.map((item, i) => <li key={i}>{item}</li>)}
    </ol>
  );
}

/** Platform settings (admins with the Platform right): connect email, online payments and the AI. */
function PlatformSettings() {
  const { toast } = useToast();
  const { user, isAuthLoading } = useAuth();
  const admin = useUserRoleStore((s) => s.admin);
  const [data, setData] = useState<Platform | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [mail, setMail] = useState({ email: '', password: '', host: '', name: 'Saligue by INDECIANA' });
  const [testTo, setTestTo] = useState('');
  const [pay, setPay] = useState({ secretKey: '', secretHash: '', currency: 'RWF', rate: '1450' });
  const [falKey, setFalKey] = useState('');
  const [hfToken, setHfToken] = useState('');
  const [aiServer, setAiServer] = useState({ url: '', key: '' });
  const [googleId, setGoogleId] = useState('');
  // The address this page was opened on. Google draws its button only where the OAuth client lists that address, so
  // the card names it when it is missing from the list. It is read after mounting: the site is built without a window.
  const [here, setHere] = useState('');
  const [signing, setSigning] = useState<{ available: boolean; alias?: string } | null>(null);
  const [signingPassword, setSigningPassword] = useState<string | null>(null);
  const [keySaved, setKeySaved] = useState(false);

  const load = useCallback(() => api<Platform>('/admin/platform').then(setData).catch(() => setData(null)), []);
  useEffect(() => {
    if (!admin) return;
    void load();
    api<{ available: boolean; alias?: string }>('/admin/signing-key').then(setSigning).catch(() => setSigning(null));
  }, [admin, load]);

  // The file needs the admin's session, so it is fetched and then saved from the page.
  const downloadKey = async () => {
    setBusy('key');
    try {
      const token = getToken();
      const response = await fetch(apiUrl('/admin/signing-key/file'), { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      if (!response.ok) throw new Error('The key file could not be downloaded.');
      const url = URL.createObjectURL(await response.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = 'saligue-android-signing-key.p12';
      a.click();
      URL.revokeObjectURL(url);
      setKeySaved(true);
    } catch (error) {
      toast({ variant: 'destructive', title: 'Not downloaded', description: friendlyError(error) });
    } finally {
      setBusy(null);
    }
  };
  useEffect(() => {
    if (user?.email) setTestTo((t) => t || user.email!);
  }, [user]);
  useEffect(() => setHere(window.location.origin), []);

  const act = async (name: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(name);
    try {
      await fn();
      toast({ title: done });
      await load();
      return true;
    } catch (error) {
      toast({ variant: 'destructive', title: 'Not saved', description: friendlyError(error) });
      return false;
    } finally {
      setBusy(null);
    }
  };

  if (isAuthLoading || !data) return <Skeleton className="h-96" />;

  // A server older than this page sends no `google` at all: the card then reads as off, with nothing to list.
  const google = data.google ?? { on: false, clientId: null, origins: [] as string[], fromEnv: false };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-muted-foreground">Connect the services Saligue needs. Keys are kept on your server and never shown again.</p>
        {/* One account per person: Accounts is the only count of people, never split into shoppers and shops. */}
        <div className="mt-4 grid grid-cols-3 gap-2">
          {[['Accounts', data.stats.users], ['Items on sale', data.stats.products], ['Orders', data.stats.orders]].map(([k, v]) => (
            <div key={k as string} className="rounded-xl border bg-card p-3"><p className="text-2xl font-bold">{v}</p><p className="text-xs text-muted-foreground">{k}</p></div>
          ))}
        </div>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2"><Mail className="h-5 w-5 text-primary" /> Email</CardTitle>
            <Status on={data.mail.connected} label={['Sending emails', 'Not connected']} />
          </div>
          <CardDescription>
            Welcome, order, message and password-reset emails.{' '}
            {data.mail.connected ? <>Sending as <b className="text-foreground">{data.mail.from}</b>.</> : <>Until connected, {data.mail.outbox} emails were kept on the server instead of sent.</>}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Steps items={[
            <>Use a Gmail account for Saligue (or your business email).</>,
            <>In Google Account → Security, turn on <b>2-Step Verification</b>.</>,
            <>Open <b>App passwords</b>, create one named “Saligue”, and copy the 16 letters.</>,
            <>Paste the email and the app password below. Saligue logs in to check before saving.</>,
          ]} />
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => {
            e.preventDefault();
            void act('mail', () => api('/admin/platform/mail', { method: 'PUT', body: mail, timeoutMs: SLOW }), 'Email connected').then((ok) => ok && setMail((m) => ({ ...m, password: '' })));
          }}>
            <div className="space-y-1.5"><Label htmlFor="mail-email">Email address</Label><Input id="mail-email" type="email" required value={mail.email} onChange={(e) => setMail({ ...mail, email: e.target.value })} placeholder="saligue.shop@gmail.com" /></div>
            <div className="space-y-1.5"><Label htmlFor="mail-pass">App password</Label><Input id="mail-pass" type="password" required value={mail.password} onChange={(e) => setMail({ ...mail, password: e.target.value })} placeholder="abcd efgh ijkl mnop" autoComplete="new-password" /></div>
            <div className="space-y-1.5"><Label htmlFor="mail-name">Sender name</Label><Input id="mail-name" value={mail.name} onChange={(e) => setMail({ ...mail, name: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="mail-host">Mail server <span className="font-normal text-muted-foreground">(only if not Gmail/Outlook/Yahoo)</span></Label><Input id="mail-host" value={mail.host} onChange={(e) => setMail({ ...mail, host: e.target.value })} placeholder="smtp.yourdomain.com" /></div>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <Button type="submit" disabled={busy === 'mail'}>{busy === 'mail' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Check and connect</Button>
              {data.mail.connected && !data.mail.fromEnv && <Button type="button" variant="ghost" onClick={() => act('mail-off', () => api('/admin/platform/mail', { method: 'PUT', body: { off: true } }), 'Email disconnected')}>Disconnect</Button>}
            </div>
          </form>
          {data.mail.connected && (
            <form className="flex flex-wrap items-end gap-2 border-t pt-4" onSubmit={(e) => {
              e.preventDefault();
              void act('test', () => api('/admin/platform/test-email', { body: { to: testTo }, timeoutMs: SLOW }), `Test email sent to ${testTo}`);
            }}>
              <div className="min-w-0 flex-1 space-y-1.5"><Label htmlFor="test-to">Send a test email to</Label><Input id="test-to" type="email" value={testTo} onChange={(e) => setTestTo(e.target.value)} /></div>
              <Button type="submit" variant="outline" disabled={busy === 'test'}>{busy === 'test' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Send test</Button>
            </form>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2"><LogIn className="h-5 w-5 text-primary" /> Google sign-in</CardTitle>
            <Status on={google.on} label={['On · Google accounts', 'Off · email only']} />
          </div>
          <CardDescription>
            “Continue with Google” on the sign-in and register screens. Google draws its button only on the addresses listed
            below: anywhere else its own page answers <b className="text-foreground">Error 400: origin_mismatch</b> before
            Saligue is asked anything.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Steps items={[
            <>Open <b>console.cloud.google.com</b> → APIs &amp; Services → <b>Credentials</b> and choose the OAuth client of type <b>Web application</b>.</>,
            <>In <b>Authorized JavaScript origins</b>, add every address below exactly as written — no path, no trailing slash — then save.</>,
            <>Paste that client’s <b>Client ID</b> below. Google takes a few minutes to pass a changed list to the browser.</>,
          ]} />
          <div className="space-y-1.5">
            <Label>Addresses Google must accept</Label>
            <ul className="space-y-1 text-sm">
              {google.origins.map((origin) => (
                <li key={origin} className="flex items-center gap-2">
                  <code className="min-w-0 flex-1 select-all break-all rounded bg-muted px-2 py-1">{origin}</code>
                  <Button size="icon" variant="outline" aria-label={`Copy ${origin}`} onClick={() => navigator.clipboard.writeText(origin).then(() => toast({ title: 'Address copied' })).catch(() => {})}><Copy className="h-4 w-4" /></Button>
                </li>
              ))}
            </ul>
            {here && !google.origins.includes(here) && (
              <p className="text-xs text-amber-600">You opened this page on <b>{here}</b>, which is not in the list: Google refuses sign-in from there. Add that address as well.</p>
            )}
            {google.origins.some((origin) => /\.trycloudflare\.com$/.test(origin)) && (
              <p className="text-xs text-muted-foreground">A Cloudflare quick tunnel gets a new name when it restarts, and a new name is another address to add. A real domain (<code>deploy/switch-domain.sh</code>) is entered once.</p>
            )}
          </div>
          {google.clientId && <p className="text-sm">Client ID: <b className="break-all">{google.clientId}</b>{google.fromEnv ? ' · set in /etc/saligue.env' : ''}</p>}
          <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => {
            e.preventDefault();
            void act('google', () => api('/admin/platform/google', { method: 'PUT', body: { clientId: googleId } }), 'Google sign-in is on').then((ok) => ok && setGoogleId(''));
          }}>
            <div className="min-w-0 flex-1 space-y-1.5"><Label htmlFor="google-client">Client ID</Label><Input id="google-client" required value={googleId} onChange={(e) => setGoogleId(e.target.value)} placeholder="…apps.googleusercontent.com" autoComplete="off" /></div>
            <Button type="submit" disabled={busy === 'google'}>{busy === 'google' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save</Button>
            {google.on && !google.fromEnv && <Button type="button" variant="ghost" onClick={() => act('google-off', () => api('/admin/platform/google', { method: 'PUT', body: { off: true } }), 'Google sign-in is off')}>Turn off</Button>}
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2"><CreditCard className="h-5 w-5 text-primary" /> Online payments</CardTitle>
            <Status on={data.payments.enabled} label={[`On · ${data.payments.currency}`, 'Off']} />
          </div>
          <CardDescription>Card and MTN / Airtel Mobile Money through Flutterwave. Until it is on, shoppers pay the shop by Mobile Money, on delivery or at pickup.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Steps items={[
            <>Create a business account at <b>flutterwave.com</b> and finish the verification for Rwanda.</>,
            <>Settings → API keys: copy the <b>Secret key</b> (starts with FLWSECK).</>,
            <>Settings → Webhooks: URL <code className="break-all rounded bg-muted px-1 text-foreground">{data.payments.webhook}</code>, and type a secret hash of your choice.</>,
            <>Paste both below with the exchange rate (prices on Saligue are in dollars).</>,
          ]} />
          {data.payments.key && <p className="text-sm">Saved key: <b>{data.payments.key}</b> · 1 USD = {data.payments.rate} {data.payments.currency}</p>}
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => {
            e.preventDefault();
            void act('pay', () => api('/admin/platform/payments', { method: 'PUT', body: { ...pay, rate: Number(pay.rate) }, timeoutMs: SLOW }), 'Online payments are on').then((ok) => ok && setPay((p) => ({ ...p, secretKey: '', secretHash: '' })));
          }}>
            <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="flw-key">Secret key</Label><Input id="flw-key" type="password" required value={pay.secretKey} onChange={(e) => setPay({ ...pay, secretKey: e.target.value })} placeholder="FLWSECK-…" autoComplete="off" /></div>
            <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="flw-hash">Webhook secret hash</Label><Input id="flw-hash" type="password" required minLength={8} value={pay.secretHash} onChange={(e) => setPay({ ...pay, secretHash: e.target.value })} autoComplete="off" /></div>
            <div className="space-y-1.5">
              <Label>Charge in</Label>
              <Select value={pay.currency} onValueChange={(v) => setPay({ ...pay, currency: v, rate: v === 'USD' ? '1' : pay.rate })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{['RWF', 'USD', 'KES', 'UGX', 'TZS'].map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5"><Label htmlFor="flw-rate">1 USD = how many {pay.currency}</Label><Input id="flw-rate" type="number" min="0.01" step="0.01" disabled={pay.currency === 'USD'} value={pay.rate} onChange={(e) => setPay({ ...pay, rate: e.target.value })} /></div>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <Button type="submit" disabled={busy === 'pay'}>{busy === 'pay' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Check and turn on</Button>
              {data.payments.enabled && !data.payments.fromEnv && <Button type="button" variant="ghost" onClick={() => act('pay-off', () => api('/admin/platform/payments', { method: 'PUT', body: { off: true } }), 'Online payments are off')}>Turn off</Button>}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="border-primary/40">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2"><Cpu className="h-5 w-5 text-primary" /> Own AI server</CardTitle>
            <Status on={!!data.aiServer?.ok} label={[data.aiServer?.ready === false ? 'Connected · loading' : 'Connected', data.aiServer ? 'Not answering' : 'Not set up']} />
          </div>
          <CardDescription>
            Saligue’s own try-on AI (Leffa) on your own GPU server: no daily limit and no outside company. When it is connected, every try-on uses it first.
            {data.aiServer?.ok && data.aiServer.gpu && <> Running on <b className="text-foreground">{data.aiServer.gpu}</b>{data.aiServer.memoryGb ? ` (${data.aiServer.memoryGb} GB)` : ''}.</>}
            {data.aiServer && !data.aiServer.ok && <> <span className="text-destructive">{data.aiServer.reason}</span></>}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Steps items={[
            <>Order a <b>GPU server</b> at Hetzner (Dedicated → GPU, e.g. GEX44) with Ubuntu 24.04.</>,
            <>On it, copy the <b>ai-server</b> folder from this project and run <code className="rounded bg-muted px-1 text-foreground">bash install.sh</code> (about 30 minutes).</>,
            <>Paste the address and secret key it prints below.</>,
          ]} />
          {data.aiServer && <p className="text-sm">Address: <b className="break-all">{data.aiServer.url}</b></p>}
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => {
            e.preventDefault();
            void act('ai', () => api('/admin/platform/aiserver', { method: 'PUT', body: aiServer, timeoutMs: SLOW }), 'Own AI server connected').then((ok) => ok && setAiServer({ url: '', key: '' }));
          }}>
            <div className="space-y-1.5"><Label htmlFor="ai-url">Address</Label><Input id="ai-url" required value={aiServer.url} onChange={(e) => setAiServer({ ...aiServer, url: e.target.value })} placeholder="https://1-2-3-4.sslip.io" /></div>
            <div className="space-y-1.5"><Label htmlFor="ai-key">Secret key</Label><Input id="ai-key" type="password" required value={aiServer.key} onChange={(e) => setAiServer({ ...aiServer, key: e.target.value })} autoComplete="off" /></div>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <Button type="submit" disabled={busy === 'ai'}>{busy === 'ai' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Check and connect</Button>
              {data.aiServer && !data.aiServer.fromEnv && <Button type="button" variant="ghost" onClick={() => act('ai-off', () => api('/admin/platform/aiserver', { method: 'PUT', body: { off: true } }), 'Own AI server disconnected')}>Disconnect</Button>}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2"><Shirt className="h-5 w-5 text-primary" /> Unlimited try-on</CardTitle>
            <Status on={data.tryon.unlimited} label={['Unlimited', 'Free AI · daily limit']} />
          </div>
          <CardDescription>FASHN on fal.ai: no daily limit, allowed for selling, paid per picture. Looks already made are reused, so the same photo and item are never paid twice.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Steps items={[
            <>Sign up at <b>fal.ai</b> and add credit (Billing).</>,
            <>Dashboard → <b>Keys</b> → create a key and copy it.</>,
            <>Paste it below. Every search result in the Fitting Room is then dressed automatically.</>,
          ]} />
          {data.tryon.key && <p className="text-sm">Saved key: <b>{data.tryon.key}</b></p>}
          <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => {
            e.preventDefault();
            void act('fal', () => api('/admin/platform/tryon', { method: 'PUT', body: { falKey } }), 'Unlimited try-on is on').then((ok) => ok && setFalKey(''));
          }}>
            <div className="min-w-0 flex-1 space-y-1.5"><Label htmlFor="fal-key">fal.ai key</Label><Input id="fal-key" type="password" required value={falKey} onChange={(e) => setFalKey(e.target.value)} autoComplete="off" /></div>
            <Button type="submit" disabled={busy === 'fal'}>{busy === 'fal' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Turn on</Button>
            {data.tryon.unlimited && !data.tryon.fromEnv && <Button type="button" variant="ghost" onClick={() => act('fal-off', () => api('/admin/platform/tryon', { method: 'PUT', body: { off: true } }), 'Back to the free try-on')}>Turn off</Button>}
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2"><Shirt className="h-5 w-5 text-primary" /> More free try-ons (Hugging Face)</CardTitle>
            <Status on={!!data.hf?.key} label={['Token added', 'Anonymous · small daily limit']} />
          </div>
          <CardDescription>Until Saligue’s own AI server is running, try-on uses free AI models with a daily limit shared by everyone. A Hugging Face token raises it; a PRO account (about $9/month) raises it much more.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Steps items={[
            <>Create a free account at <b>huggingface.co</b> (PRO for a much bigger allowance).</>,
            <>Settings → <b>Access Tokens</b> → New token → type <b>Read</b> → copy it (starts with hf_).</>,
            <>Paste it below.</>,
          ]} />
          {data.hf?.key && <p className="text-sm">Saved token: <b>{data.hf.key}</b></p>}
          <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => {
            e.preventDefault();
            void act('hf', () => api('/admin/platform/hftoken', { method: 'PUT', body: { token: hfToken }, timeoutMs: SLOW }), 'Token saved: try-on has a bigger daily allowance').then((ok) => ok && setHfToken(''));
          }}>
            <div className="min-w-0 flex-1 space-y-1.5"><Label htmlFor="hf-token">Hugging Face token</Label><Input id="hf-token" type="password" required value={hfToken} onChange={(e) => setHfToken(e.target.value)} autoComplete="off" placeholder="hf_…" /></div>
            <Button type="submit" disabled={busy === 'hf'}>{busy === 'hf' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save</Button>
            {data.hf?.key && !data.hf.fromEnv && <Button type="button" variant="ghost" onClick={() => act('hf-off', () => api('/admin/platform/hftoken', { method: 'PUT', body: { off: true } }), 'Token removed')}>Remove</Button>}
          </form>
        </CardContent>
      </Card>

      {signing?.available && (
        <Card className="border-amber-300">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><KeyRound className="h-5 w-5 text-primary" /> Back up the app signing key</CardTitle>
            <CardDescription>
              Every update of the Android app must be signed with this key, or phones refuse to install it. If the server is ever lost, this
              copy is the only way to keep updating the app. Keep the file and the password in two different safe places (for example the file
              in Google Drive and the password in a password manager), never in the public code on GitHub.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button onClick={downloadKey} disabled={busy === 'key'}>{busy === 'key' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />} Download key file</Button>
              <Button variant="outline" onClick={() => api<{ password: string }>('/admin/signing-key/password', { body: {} }).then((d) => setSigningPassword(d.password)).catch((e) => toast({ variant: 'destructive', title: 'Not shown', description: friendlyError(e) }))}>
                <Eye className="mr-2 h-4 w-4" /> Show password
              </Button>
            </div>
            {keySaved && <p className="text-sm text-emerald-600">Key file downloaded: saligue-android-signing-key.p12. Move it from Downloads to a safe place.</p>}
            {signingPassword && (
              <div className="space-y-2 rounded-xl border bg-muted/40 p-3">
                <p className="text-xs text-muted-foreground">Password (key alias: <b>{signing.alias}</b>)</p>
                <div className="flex items-center gap-2">
                  <code className="min-w-0 flex-1 select-all break-all rounded bg-background px-2 py-1.5 text-sm">{signingPassword}</code>
                  <Button size="icon" variant="outline" aria-label="Copy password" onClick={() => navigator.clipboard.writeText(signingPassword).then(() => toast({ title: 'Password copied' })).catch(() => {})}><Copy className="h-4 w-4" /></Button>
                </div>
                <Button size="sm" variant="ghost" onClick={() => setSigningPassword(null)}>Hide</Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2"><Radio className="h-5 w-5 text-primary" /> Live and app</CardTitle>
            <Status on={data.live.enabled} label={['Live is on', 'Live is off']} />
          </div>
          <CardDescription>Live video runs on your own server. The Android app is ready to install.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild><Link href="/live">Open Live</Link></Button>
            <Button variant="outline" asChild><a href="/download/saligue.apk">Download the Android app</a></Button>
          </div>
          <AppVersions rows={data.appVersions ?? []} />
        </CardContent>
      </Card>
    </div>
  );
}

/** How many accounts opened the phone app in the last 30 days, on each version: who has updated and who has not. */
function AppVersions({ rows }: { rows: NonNullable<Platform['appVersions']> }) {
  const total = rows.reduce((sum, r) => sum + r.n, 0);
  const newest = rows.find((r) => r.code > 0)?.code ?? 0;
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">Phones on each version <span className="font-normal text-muted-foreground">· last 30 days</span></p>
      {total === 0 ? (
        <p className="text-sm text-muted-foreground">No app has opened since counting began. Each phone is counted the next time it opens Saligue.</p>
      ) : (
        <div className="divide-y rounded-lg border">
          {rows.map((r) => (
            <div key={r.code} className="flex items-center gap-3 px-3 py-2 text-sm">
              <span className="w-28 shrink-0 font-medium">{r.code ? `${r.name ? `${r.name} ` : ''}(${r.code})` : '2.65 or older'}</span>
              <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
                <span className={cn('block h-full rounded-full', r.code && r.code === newest ? 'bg-emerald-500' : 'bg-amber-500')} style={{ width: `${(r.n / total) * 100}%` }} />
              </span>
              <span className="w-20 shrink-0 text-right tabular-nums text-muted-foreground">{r.n} · {Math.round((r.n / total) * 100)}%</span>
            </div>
          ))}
        </div>
      )}
      <p className="text-xs text-muted-foreground">One line per account that opened the app. Green is the newest version; amber still has to update.</p>
    </div>
  );
}

type AdminInfo = { level: number; perms: string[]; allPerms: Record<string, string>; features: Record<string, string>; needsTwoFactor?: boolean };
type Overview = {
  stats: { users: number; newUsers: number; products: number; orders: number; newOrders: number; lessons: number; livesNow: number };
  waiting: { key: string; tab: string; count: number }[];
  days: { date: string; users: number; orders: number }[];
};

/**
 * New accounts and orders per day as two small bar rows (each with its own scale) under one date axis.
 * On phones the 30 days scroll sideways and open at today; tap or hover a bar for its number.
 */
function DailyBars({ days }: { days: Overview['days'] }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, []);
  const rows: { key: 'users' | 'orders'; label: string }[] = [{ key: 'users', label: 'New accounts' }, { key: 'orders', label: 'Orders' }];
  const day = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const shown = picked ?? days.length - 1;
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Last 30 days</CardTitle>
        <CardDescription className="tabular-nums">
          {day(days[shown].date)}: <b className="text-foreground">{days[shown].users}</b> new accounts · <b className="text-foreground">{days[shown].orders}</b> orders
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div ref={scroller} className="overflow-x-auto pb-1 [scrollbar-width:thin]">
          <div className="min-w-[600px] space-y-3">
            {rows.map((r) => {
              const max = Math.max(1, ...days.map((d) => d[r.key]));
              return (
                <div key={r.key}>
                  <p className="sticky left-0 mb-1 w-fit text-xs font-semibold text-muted-foreground">{r.label} · max {max}</p>
                  <div className="flex h-20 items-end gap-0.5 border-b">
                    {days.map((d, i) => (
                      <button key={d.date} type="button" title={`${day(d.date)}: ${d[r.key]}`} aria-label={`${day(d.date)}: ${d[r.key]} ${r.label.toLowerCase()}`}
                        onClick={() => setPicked(i)} onMouseEnter={() => setPicked(i)}
                        className={cn('flex h-full min-w-0 flex-1 items-end rounded-sm', i === shown && 'bg-muted')}>
                        <span className={cn('block w-full rounded-t bg-primary', i !== shown && picked !== null && 'opacity-60')} style={{ height: `${d[r.key] ? Math.max(4, (d[r.key] / max) * 100) : 0}%` }} />
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
            <div className="flex gap-0.5 text-[10px] text-muted-foreground">
              {days.map((d, i) => <span key={d.date} className="min-w-0 flex-1 whitespace-nowrap text-center">{i % 5 === 4 || i === days.length - 1 ? day(d.date) : ''}</span>)}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

const WAITING: Record<string, { label: string; icon: LucideIcon }> = {
  verifications: { label: 'Verification requests', icon: BadgeCheck },
  reviews: { label: 'Suspended people asking for a review', icon: Scale },
  closures: { label: 'Closures waiting for your check', icon: UserCog },
  withdrawals: { label: 'Payday payments to send', icon: Wallet },
  appeals: { label: 'Appeals', icon: Scale },
  hidden: { label: 'Hidden after reports', icon: EyeOff },
  ads: { label: 'Ads to review', icon: Megaphone },
  creators: { label: 'Monetization applications', icon: Wallet },
  tips: { label: 'Tips waiting for payment', icon: Coins },
  coins: { label: 'Coins waiting for payment', icon: Coins },
};

/** The platform at a glance and what is waiting for this admin; each waiting line opens its tab. */
function OverviewAdmin({ open }: { open: (tab: string) => void }) {
  const [data, setData] = useState<Overview | null>(null);
  useEffect(() => void api<Overview>('/admin/overview').then(setData).catch(() => setData(null)), []);
  if (!data) return <Skeleton className="h-72" />;
  const s = data.stats;
  const tiles: [LucideIcon, string, number, string?][] = [
    [Users, 'Accounts', s.users, s.newUsers ? `+${s.newUsers} this week` : undefined],
    [Package, 'Items on sale', s.products],
    [ShoppingBag, 'Orders', s.orders, s.newOrders ? `+${s.newOrders} this week` : undefined],
    [GraduationCap, 'Lessons', s.lessons],
    [Radio, 'Live now', s.livesNow],
  ];
  const todo = data.waiting.filter((w) => w.count > 0);
  return (
    <div className="space-y-5">
      {/* Five numbers: Accounts across the top on a phone and four below, one row of five on wider screens, so no
          tile is left alone with a gap beside it. */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {tiles.map(([Icon, label, value, sub], i) => (
          <div key={label} className={cn('min-w-0 rounded-xl border bg-card p-3', i === 0 && 'col-span-2 sm:col-span-1')}>
            <Icon className="h-4 w-4 text-primary" />
            <p className="mt-1 text-2xl font-bold tabular-nums">{(value ?? 0).toLocaleString()}</p>
            <p className="truncate text-xs text-muted-foreground">{label}</p>
            {sub && <p className="truncate text-[11px] font-semibold text-emerald-600">{sub}</p>}
          </div>
        ))}
      </div>
      {data.days?.length ? <DailyBars days={data.days} /> : null}
      <Card>
        <CardHeader><CardTitle className="text-base">Waiting for you</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {todo.length === 0 && <p className="flex items-center gap-2 text-sm text-muted-foreground"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Nothing waiting.</p>}
          {todo.map((w) => {
            const meta = WAITING[w.key] ?? { label: w.key, icon: CircleDashed };
            return (
              <button key={w.key} type="button" onClick={() => open(w.tab)} className="flex w-full items-center gap-3 rounded-xl border p-3 text-left text-sm transition hover:bg-muted">
                <meta.icon className="h-5 w-5 shrink-0 text-primary" />
                <span className="min-w-0 flex-1 font-medium">{meta.label}</span>
                <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">{w.count}</span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </button>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}

/** The admin dashboard: each tab needs a right; the main admin (type 1) has them all and manages sub-admins. */
export default function AdminPage() {
  const { user, role, isAuthLoading } = useAuth();
  const admin = useUserRoleStore((s) => s.admin);
  const [me, setMe] = useState<AdminInfo | null>(null);
  const [tab, setTab] = useState('overview');
  // Links such as security alerts open a tab directly: /admin?tab=security
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('tab');
    if (wanted) setTab(wanted);
  }, []);
  useEffect(() => {
    if (admin) api<AdminInfo>('/admin/me').then(setMe).catch(() => setMe(null));
  }, [admin]);
  if (isAuthLoading || (admin && !me)) return <Skeleton className="mx-auto mt-10 h-96 max-w-3xl" />;
  if (!admin || !me) {
    return (
      <div className="mx-auto max-w-md p-10 text-center text-muted-foreground">
        <SlidersHorizontal className="mx-auto mb-3 h-10 w-10" />
        This page is for Saligue admins. <Link href="/me" className="text-primary underline">Back</Link>
      </div>
    );
  }
  // Admin rights need two-step sign-in (server/index.mjs → can): until it is on, the page says so instead of its tools.
  if (me.needsTwoFactor) {
    const settings = role === 'seller' ? '/dashboard/settings' : '/my-account/settings';
    return (
      <div className="mx-auto max-w-md space-y-3 p-10 text-center">
        <ShieldCheck className="mx-auto h-10 w-10 text-primary" />
        <h1 className="text-lg font-bold">Turn on two-step sign-in first</h1>
        <p className="text-sm text-muted-foreground">
          Admin moves money, deletes accounts and changes payment keys, so a password alone is not enough. Turn on
          two-step sign-in: each sign-in will also ask for a code sent to {user?.email ?? 'your email'}.
        </p>
        <Button asChild><Link href={settings}>Open Settings</Link></Button>
      </div>
    );
  }
  const has = (perm: string) => me.perms.includes(perm);
  const open = (value: string) => {
    setTab(value);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const tabs: { value: string; label: string; icon: LucideIcon; show: boolean; body: React.ReactNode }[] = [
    { value: 'overview', label: 'Overview', icon: LayoutDashboard, show: true, body: <OverviewAdmin open={open} /> },
    { value: 'launch', label: 'Launch', icon: Rocket, show: true, body: <LaunchAdmin /> },
    { value: 'moderation', label: 'Moderation', icon: Scale, show: has('moderation'), body: <div className="space-y-6"><CommentReportsAdmin /><AppealsAdmin /></div> },
    { value: 'accounts', label: 'Accounts', icon: UserCog, show: has('users'), body: <div className="space-y-6"><VerificationsAdmin /><AccountsAdmin /></div> },
    { value: 'money', label: 'Money & ads', icon: Wallet, show: has('money') || has('ads'), body: <div className="space-y-6">{has('money') && <WithdrawalsAdmin />}{has('money') && <OrderProblemsAdmin />}{has('money') && <SettlementsAdmin />}{has('money') && <TipsAdmin />}{has('money') && <SharesAdmin />}{has('money') && <CoinsAdmin />}<MonetizationAdmin /></div> },
    { value: 'features', label: 'Features', icon: SlidersHorizontal, show: has('features'), body: <div className="space-y-6"><FeaturesAdmin features={me.features} /><PaymentMethodsAdmin /></div> },
    { value: 'rules', label: 'Rules & policies', icon: ScrollText, show: has('policies') || has('content'), body: <div className="space-y-6">{has('content') && <BrandAdmin />}{has('policies') && <><ComplianceAdmin /><RulesAdmin /><PoliciesAdmin /></>}</div> },
    { value: 'admins', label: 'Admins', icon: ShieldCheck, show: me.level === 1, body: <div className="space-y-6"><AdminsAdmin allPerms={me.allPerms} /><AdminLog /></div> },
    { value: 'security', label: 'Security', icon: ShieldAlert, show: has('platform'), body: <SecurityAdmin main={me.level === 1} /> },
    { value: 'platform', label: 'Platform', icon: Server, show: has('platform'), body: <div className="space-y-6"><PlatformSettings /><AiLearningAdmin /></div> },
  ].filter((t) => t.show);
  const main = me.level === 1;
  const body = tabs.find((t) => t.value === tab)?.body ?? tabs[0]?.body;
  return (
    <Hub
      tone={main ? 'main-admin' : 'admin'}
      kicker={main ? 'Main admin · every right' : `Sub-admin · ${me.perms.length} right${me.perms.length === 1 ? '' : 's'}`}
      title="Saligue admin"
      items={tabs.map((t) => ({ key: t.value, icon: t.icon, label: t.label, onSelect: () => open(t.value) }))}
      activeKey={tab}
    >
      {tab === 'overview' && !main && (
        <Card className="border-sky-300">
          <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><ShieldCheck className="h-5 w-5 text-sky-600" /> Your rights</CardTitle></CardHeader>
          <CardContent className="flex flex-wrap gap-1.5">
            {me.perms.map((p) => <span key={p} className="rounded-full bg-sky-100 px-2.5 py-1 text-xs font-semibold text-sky-800" title={me.allPerms[p]}>{p}: {me.allPerms[p]}</span>)}
            <p className="w-full pt-1 text-xs text-muted-foreground">Ask the main admin for more.</p>
          </CardContent>
        </Card>
      )}
      {body}
    </Hub>
  );
}
