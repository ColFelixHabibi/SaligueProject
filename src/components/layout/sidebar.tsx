
'use client';

import { useFeatures } from '@/lib/features';

import { useT } from '@/lib/i18n';

import { useLives } from '@/lib/lives';
import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogIn, MessageCircle, Radio, ShoppingBag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/components/auth/auth-provider';
import { LoginDialog } from '@/components/auth/login-dialog';
import { RegisterDialog } from '@/components/auth/register-dialog';
import { useCart } from '@/hooks/use-cart-store';
import { useUnreadMessages } from '@/lib/messages';
import { cn } from '@/lib/utils';
import { Logo } from './header';
import { navFor, isActive } from './nav';

// One row of the side menu: icon always, label from large screens up (icon-only on tablets, like TikTok).
// Menu rows share the screen's height (each up to 64 px), so the places spread down evenly instead of leaving a gap;
// on short screens they shrink back to their content so everything still fits.
const row = 'flex items-center gap-4 rounded-lg px-3 py-3 text-base font-semibold transition-colors hover:bg-muted [@media(max-height:860px)]:py-2';
const navRow = `${row} min-h-11 flex-1 max-h-16`;

/** TikTok-style side menu for tablets and computers. Phones use the top bar and bottom bar instead. */
export default function Sidebar() {
  const pathname = usePathname();
  const { user, role } = useAuth();
  const t = useT();
  const on = useFeatures();
  const { cartItems } = useCart();
  const [loginOpen, setLoginOpen] = useState(false);
  const [registerOpen, setRegisterOpen] = useState(false);
  const cartCount = cartItems.reduce((n, i) => n + i.quantity, 0);
  const inIndeciana = pathname.includes('/indeciana');
  const inCart = pathname.replace(/\/+$/, '').endsWith('/cart');
  const inMessages = pathname.replace(/\/+$/, '').endsWith('/messages');
  const unreadMessages = useUnreadMessages();
  const liveCount = useLives()?.lives.length ?? 0;

  const switchTo = (open: (v: boolean) => void, close: (v: boolean) => void) => {
    close(false);
    setTimeout(() => open(true), 150);
  };


  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[72px] flex-col overflow-y-auto border-r bg-background py-5 md:flex lg:w-60 [@media(max-height:860px)]:py-3">
      <div className="px-4 lg:px-5">
        <span className="lg:hidden"><Logo compact /></span>
        <span className="hidden lg:block"><Logo /></span>
      </div>

      <nav className="mt-6 flex min-h-0 flex-1 flex-col gap-1 px-2 lg:px-3 [@media(max-height:860px)]:mt-3 [@media(max-height:860px)]:gap-0">
        {navFor(role, !!user).map(({ href, label, icon: Icon }) => {
          const active = isActive(href, pathname);
          return (
            <Link key={href} href={href} title={label} aria-current={active ? 'page' : undefined} className={cn(navRow, active ? 'text-primary' : 'text-foreground')}>
              <Icon className={cn('h-7 w-7 shrink-0', active && 'stroke-[2.5]')} />
              <span className="hidden lg:inline">{t(label)}</span>
            </Link>
          );
        })}

        {on('live') && <Link href="/live" title="Live" className={cn(navRow, pathname.includes('/live') ? 'text-primary' : 'text-foreground')}>
          <span className="relative shrink-0">
            <Radio className="h-7 w-7" />
            {liveCount > 0 && <span className="absolute -right-2 -top-1.5 rounded bg-primary px-1 text-[9px] font-extrabold text-primary-foreground">LIVE</span>}
          </span>
          <span className="hidden lg:inline">{t('Live')}</span>
        </Link>}

        {user && on('messages') && (
        <Link href="/messages" title="Messages" className={cn(navRow, inMessages ? 'text-primary' : 'text-foreground')}>
          <span className="relative shrink-0">
            <MessageCircle className={cn('h-7 w-7', inMessages && 'stroke-[2.5]')} />
            {unreadMessages > 0 && (
              <span className="absolute -right-2 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                {unreadMessages > 9 ? '9+' : unreadMessages}
              </span>
            )}
          </span>
          <span className="hidden lg:inline">{t('Messages')}</span>
        </Link>
        )}

        {(
        <Link href="/cart" title="Cart" className={cn(navRow, inCart ? 'text-primary' : 'text-foreground')}>
          <span className="relative shrink-0">
            <ShoppingBag className="h-7 w-7" />
            {cartCount > 0 && (
              <span className="absolute -right-2 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                {cartCount}
              </span>
            )}
          </span>
          <span className="hidden lg:inline">{t('Cart')}</span>
        </Link>
        )}

        {/* INDECIANA's own boutique: its single entry point on this screen size. */}
        <Link
          href="/indeciana"
          title="INDECIANA"
          className={cn(
            'mt-3 flex items-center justify-center rounded-lg py-3 font-serif tracking-[0.25em] transition-colors',
            inIndeciana ? 'border border-foreground bg-foreground text-background' : 'border border-foreground bg-background text-foreground hover:bg-muted'
          )}
        >
          <span className="text-lg lg:hidden">I</span>
          <span className="hidden text-sm lg:inline">INDECIANA</span>
        </Link>
      </nav>

      {/* Right under the menu, not pinned to the bottom: a tall empty gap drew the eye away from the page. */}
      <div className="mt-6 space-y-4 px-2 lg:px-3">
        {/* Signed in: "Me" in the menu above has the account and Log out, so no second account menu here. */}
          {user ? null : (
          <>
            <Button className="hidden h-11 w-full rounded-lg text-base lg:flex" onClick={() => setLoginOpen(true)}>
              {t('Log in')}
            </Button>
            <button type="button" title="Log in" onClick={() => setLoginOpen(true)} className={cn(row, 'w-full justify-center text-primary lg:hidden')}>
              <LogIn className="h-7 w-7" />
            </button>
          </>
        )}
        <p className="hidden px-3 text-xs leading-relaxed text-muted-foreground lg:block">
          © {new Date().getFullYear()} Saligue by INDECIANA
          <br />
          <Link href="/policies" className="hover:text-foreground hover:underline">Policies</Link> ·{' '}
          <Link href="/terms" className="hover:text-foreground hover:underline">Terms</Link> ·{' '}
          <Link href="/privacy" className="hover:text-foreground hover:underline">Privacy</Link> ·{' '}
          <Link href="/cookies" className="hover:text-foreground hover:underline">Cookies</Link> ·{' '}
          <Link href="/takedown" className="hover:text-foreground hover:underline">Takedown</Link>
        </p>
      </div>

      <LoginDialog open={loginOpen} onOpenChange={setLoginOpen} onSwitchToRegister={() => switchTo(setRegisterOpen, setLoginOpen)} />
      <RegisterDialog open={registerOpen} onOpenChange={setRegisterOpen} onSwitchToLogin={() => switchTo(setLoginOpen, setRegisterOpen)} />
    </aside>
  );
}
