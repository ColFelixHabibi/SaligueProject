'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LogIn, LogOut, Menu, MessageCircle, Radio, ShoppingBag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { useAuth } from '@/components/auth/auth-provider';
import { BrandMark } from '@/components/brand-mark';
import { useCart } from '@/hooks/use-cart-store';
import { logout } from '@/lib/auth-actions';
import { useFeatures } from '@/lib/features';
import { useT } from '@/lib/i18n';
import { useUnreadMessages } from '@/lib/messages';
import { cn } from '@/lib/utils';
import { isActive, navFor } from './nav';

// Rows share the panel's height (each up to 64 px), so the places spread down evenly.
const row = 'flex min-h-11 max-h-16 flex-1 items-center gap-4 rounded-lg px-3 py-3 text-base font-semibold transition-colors hover:bg-muted';

/**
 * The side menu on phones: the same places as the computer's sidebar (sidebar.tsx), the INDECIANA button, the policy
 * links and Log out, in a panel from the left. Phones in a browser have no room for a sidebar beside the page.
 */
export function MobileMenu({ onLogin }: { onLogin: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, role } = useAuth();
  const t = useT();
  const on = useFeatures();
  const { cartItems } = useCart();
  const unread = useUnreadMessages();
  const [open, setOpen] = useState(false);
  const cartCount = cartItems.reduce((n, i) => n + i.quantity, 0);
  const close = () => setOpen(false);
  const here = (href: string) => isActive(href, pathname);
  const badge = (n: number) => n > 0 && <span className="ml-auto rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">{n > 9 ? '9+' : n}</span>;

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={t('Menu')}>
          <Menu className="h-6 w-6" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="flex w-[85vw] max-w-xs flex-col gap-0 overflow-y-auto p-4 pt-[calc(1rem+var(--sat))] pb-[calc(1rem+var(--sab))]">
        <SheetTitle className="sr-only">{t('Menu')}</SheetTitle>
        <Link href="/" onClick={close} className="mb-4 flex items-center gap-2 px-1">
          <BrandMark className="h-9 w-9" />
          <span className="flex flex-col leading-none">
            <span className="text-xl font-extrabold tracking-tight">Saligue</span>
            <span className="text-[9px] font-semibold uppercase tracking-[0.25em] text-primary">by INDECIANA</span>
          </span>
        </Link>

        <nav className="flex min-h-0 flex-1 flex-col gap-1">
          {navFor(role, !!user).map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} onClick={close} className={cn(row, here(href) ? 'text-primary' : 'text-foreground')}>
              <Icon className="h-6 w-6 shrink-0" /> {t(label)}
            </Link>
          ))}
          {on('live') && (
            <Link href="/live" onClick={close} className={cn(row, pathname.includes('/live') ? 'text-primary' : 'text-foreground')}>
              <Radio className="h-6 w-6 shrink-0" /> {t('Live')}
            </Link>
          )}
          {user && on('messages') && (
            <Link href="/messages" onClick={close} className={cn(row, here('/messages') ? 'text-primary' : 'text-foreground')}>
              <MessageCircle className="h-6 w-6 shrink-0" /> {t('Messages')} {badge(unread)}
            </Link>
          )}
          <Link href="/cart" onClick={close} className={cn(row, here('/cart') ? 'text-primary' : 'text-foreground')}>
            <ShoppingBag className="h-6 w-6 shrink-0" /> {t('Cart')} {badge(cartCount)}
          </Link>
          <Link
            href="/indeciana"
            onClick={close}
            className={cn(
              'mt-3 flex items-center justify-center rounded-lg border border-foreground py-3 font-serif text-sm tracking-[0.25em] transition-colors',
              pathname.includes('/indeciana') ? 'bg-foreground text-background' : 'bg-background text-foreground hover:bg-muted'
            )}
          >
            INDECIANA
          </Link>
        </nav>

        <div className="mt-6 space-y-4">
          {user ? (
            <Button variant="outline" className="h-11 w-full border-destructive/30 text-destructive hover:bg-destructive/5 hover:text-destructive"
              onClick={async () => { close(); await logout(); router.push('/'); }}>
              <LogOut className="mr-2 h-4 w-4" /> {t('Log out')}
            </Button>
          ) : (
            <Button className="h-11 w-full" onClick={() => { close(); onLogin(); }}>
              <LogIn className="mr-2 h-4 w-4" /> {t('Log in')}
            </Button>
          )}
          <p className="px-1 text-xs leading-relaxed text-muted-foreground">
            © {new Date().getFullYear()} Saligue by INDECIANA
            <br />
            <Link href="/policies" onClick={close} className="hover:underline">Policies</Link> ·{' '}
            <Link href="/terms" onClick={close} className="hover:underline">Terms</Link> ·{' '}
            <Link href="/privacy" onClick={close} className="hover:underline">Privacy</Link> ·{' '}
            <Link href="/cookies" onClick={close} className="hover:underline">Cookies</Link> ·{' '}
            <Link href="/takedown" onClick={close} className="hover:underline">Takedown</Link>
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
}
