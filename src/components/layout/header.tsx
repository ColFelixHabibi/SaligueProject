
'use client';

import { useFeatures } from '@/lib/features';

import { useLives } from '@/lib/lives';
import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CircleUserRound, MessageCircle, Radio, Search, ShoppingBag } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/components/auth/auth-provider';
import { LoginDialog } from '@/components/auth/login-dialog';
import { RegisterDialog } from '@/components/auth/register-dialog';
import { useCart } from '@/hooks/use-cart-store';
import { useUnreadMessages } from '@/lib/messages';
import { cn } from '@/lib/utils';
import { BrandMark } from '@/components/brand-mark';
import { MobileMenu } from '@/components/layout/mobile-menu';

export function Logo({ light, compact }: { light?: boolean; compact?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <BrandMark className="h-9 w-9" />
      {/* The name shows on every phone too: on narrow screens only the circle was left, and the top looked empty. */}
      <span className={cn('flex-col leading-none', compact ? 'hidden' : 'flex')}>
        <span className={cn('text-lg font-extrabold tracking-tight min-[400px]:text-xl', light ? 'text-white' : 'text-foreground')}>Saligue</span>
        <span className={cn('text-[9px] font-semibold uppercase tracking-[0.18em] min-[400px]:tracking-[0.25em]', light ? 'text-white/70' : 'text-primary')}>by INDECIANA</span>
      </span>
    </span>
  );
}

export default function Header() {
  const pathname = usePathname();
  const { user } = useAuth();
  const on = useFeatures();
  const { cartItems } = useCart();
  const unreadMessages = useUnreadMessages();
  const liveCount = useLives()?.lives.length ?? 0;
  const [loginOpen, setLoginOpen] = useState(false);
  const [registerOpen, setRegisterOpen] = useState(false);
  const cartCount = cartItems.reduce((n, i) => n + i.quantity, 0);

  const switchTo = (open: (v: boolean) => void, close: (v: boolean) => void) => {
    close(false);
    setTimeout(() => open(true), 150);
  };


  // Lives fill the whole screen, like TikTok.
  if (/\/live\/(studio|watch)/.test(pathname)) return null;
  return (
    // Phones only; tablets and computers use the side menu (sidebar.tsx), like TikTok.
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 pt-[var(--sat)] backdrop-blur supports-[backdrop-filter]:bg-background/80 md:hidden">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-1 px-2 min-[400px]:gap-2 min-[400px]:px-4">
        {/* The side menu (every place, INDECIANA, the policies and Log out), then the brand. */}
        <div className="flex min-w-0 items-center gap-1">
          <MobileMenu onLogin={() => setLoginOpen(true)} />
          <Logo />
        </div>


        {/* Icons only, like TikTok and Instagram. On narrow phones (under 400 px) the bar holds the menu, the logo and
            three icons at most: Search and Live are in the bottom bar (Explore) and the ☰ menu there, and the icons are
            a little smaller, so nothing is squeezed. */}
        <div className="flex shrink-0 items-center max-[400px]:[&_a]:h-9 max-[400px]:[&_a]:w-9 max-[400px]:[&_button]:h-9 max-[400px]:[&_button]:w-9">
          {!pathname.replace(/\/+$/, '').endsWith('/search') && (
            <Button variant="ghost" size="icon" className="max-[400px]:hidden" asChild>
              <Link href="/search" aria-label="Search"><Search className="h-5 w-5" /></Link>
            </Button>
          )}
          {on('live') && <Button variant="ghost" size="icon" className="relative max-[400px]:hidden" asChild>
            <Link href="/live" aria-label="Live">
              <Radio className="h-5 w-5" />
              {liveCount > 0 && <span className="absolute -right-1 top-0 rounded bg-primary px-1 text-[8px] font-extrabold text-primary-foreground">LIVE</span>}
            </Link>
          </Button>}
          {user && on('messages') && <Button variant="ghost" size="icon" className="relative" asChild>
            <Link href="/messages" aria-label={`Messages, ${unreadMessages} unread`}>
              <MessageCircle className="h-5 w-5" />
              {unreadMessages > 0 && (
                <Badge className="absolute -right-0.5 -top-0.5 h-5 min-w-5 justify-center rounded-full px-1 text-[10px]">{unreadMessages > 9 ? '9+' : unreadMessages}</Badge>
              )}
            </Link>
          </Button>}
          {<Button variant="ghost" size="icon" className="relative" asChild>
            <Link href="/cart" aria-label={`Cart, ${cartCount} outfits`}>
              <ShoppingBag className="h-5 w-5" />
              {cartCount > 0 && (
                <Badge className="absolute -right-0.5 -top-0.5 h-5 min-w-5 justify-center rounded-full px-1 text-[10px]">{cartCount}</Badge>
              )}
            </Link>
          </Button>}

          {/* Signed in: "Me" in the bottom bar has the account and Log out, so no second account menu here. */}
          {user ? null : (
            <Button variant="ghost" size="icon" onClick={() => setLoginOpen(true)} aria-label="Log in">
              <CircleUserRound className="h-6 w-6 text-primary" />
            </Button>
          )}
        </div>
      </div>

      <LoginDialog open={loginOpen} onOpenChange={setLoginOpen} onSwitchToRegister={() => switchTo(setRegisterOpen, setLoginOpen)} />
      <RegisterDialog open={registerOpen} onOpenChange={setRegisterOpen} onSwitchToLogin={() => switchTo(setLoginOpen, setRegisterOpen)} />
    </header>
  );
}
