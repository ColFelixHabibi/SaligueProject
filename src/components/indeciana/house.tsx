'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowLeft, ArrowRight } from 'lucide-react';
import { Price } from '@/components/price';
import type { Product } from '@/lib/types';
import { BASE_PATH } from '@/lib/paths';
import { cn } from '@/lib/utils';

// The entrance of INDECIANA's page: the one place in Saligue with staged motion, because it presents the house. Grids,
// outfit details, the cart and checkout stay still and fast. Motion is CSS on transform and opacity only, with no
// library, and globals.css stops it for people who ask for reduced motion.

// INDECIANA's logo, if provided (public/brand/indeciana-logo.png). The wordmark is shown otherwise.
const LOGO = `${BASE_PATH}/brand/indeciana-logo.png`;

export function Wordmark({ entrance }: { entrance?: boolean }) {
  const [logoOk, setLogoOk] = useState(process.env.NEXT_PUBLIC_BRAND_LOGO === '1');
  if (logoOk) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={LOGO} alt="INDECIANA" className={cn('mx-auto w-auto object-contain', entrance ? 'h-24 md:h-32' : 'h-12')} onError={() => setLogoOk(false)} />;
  }
  if (!entrance) return <span className="font-serif text-2xl font-light tracking-[0.25em] md:text-3xl">INDECIANA</span>;
  return (
    // The trailing letter-space is taken back, or the centred name sits visibly to the left.
    <h1 aria-label="INDECIANA" className="-mr-[0.18em] overflow-hidden whitespace-nowrap font-serif text-[10vw] font-light leading-[1.15] tracking-[0.18em] md:text-[min(8vw,8.5rem)]">
      {[...'INDECIANA'].map((letter, i) => (
        <span key={i} aria-hidden className="house-letter inline-block" style={{ animationDelay: `${i * 55}ms` }}>{letter}</span>
      ))}
    </h1>
  );
}

/** One piece from each category first, so the entrance shows the range of the house and not three of the same thing. */
export function pickPieces(collection: Product[], count: number) {
  const seen = new Set<string>();
  const first = collection.filter((p) => !seen.has(p.category) && seen.add(p.category));
  return [...first, ...collection.filter((p) => !first.includes(p))].slice(0, count);
}

/** Moves the hanging pieces a little against the scroll: one number on the section, read by CSS. */
function useDrift() {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const { top, height } = el.getBoundingClientRect();
      el.style.setProperty('--drift', String(Math.min(1, Math.max(0, -top / Math.max(1, height)))));
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(update);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);
  return ref;
}

const HANG = [
  { place: 'mt-10 md:mt-16', drift: -70 },
  { place: 'mt-0', drift: -20 },
  { place: 'hidden md:block md:mt-28', drift: -110 },
];

export function HouseEntrance({ kicker, badge, pieces }: { kicker: string; badge: string; pieces: Product[] }) {
  const ref = useDrift();
  return (
    <section ref={ref} className="overflow-hidden border-b border-border px-4 pt-10 md:pt-14">
      <div className="text-center">
        <p className="house-rise mb-4 text-xs text-muted-foreground" style={{ animationDelay: '500ms' }}>{kicker}</p>
        <Wordmark entrance />
        <p className="house-rise mt-3 text-sm" style={{ animationDelay: '600ms' }}>{badge}</p>
      </div>
      {pieces.length > 0 && (
        <div className={cn('mx-auto mt-8 grid max-w-5xl gap-3 md:mt-10 md:gap-8', pieces.length === 1 ? 'max-w-sm grid-cols-1' : pieces.length === 2 ? 'max-w-3xl grid-cols-2' : 'grid-cols-2 md:grid-cols-3')}>
          {pieces.slice(0, 3).map((p, i) => (
            <div key={p.id} className={HANG[i].place} style={{ transform: `translate3d(0, calc(var(--drift, 0) * ${HANG[i].drift}px), 0)` }}>
              <Link href={`/indeciana?item=${p.id}`} className="house-hang group block bg-muted" style={{ animationDelay: `${350 + i * 130}ms` }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.image} alt={p.name} fetchPriority={i === 0 ? 'high' : undefined} className="aspect-[3/4] w-full object-contain p-4 transition-transform duration-700 group-hover:scale-[1.03] md:p-8" />
              </Link>
            </div>
          ))}
        </div>
      )}
      <div className="flex justify-center py-8 md:py-10">
        {/* Scrolls without putting #collection in the address: Back from an outfit then returned to an address Next.js
            does not redraw, and the outfit stayed on screen. */}
        <button type="button" onClick={() => document.getElementById('collection')?.scrollIntoView({ behavior: 'smooth' })} className="inline-flex h-12 items-center gap-3 border border-foreground bg-background px-7 text-sm font-medium transition-colors hover:bg-foreground hover:text-background">
          See the collection <ArrowDown className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
}

/** The lookbook: large pieces on one row, swiped on a phone and moved with the arrows on a computer. */
export function Lookbook({ pieces }: { pieces: Product[] }) {
  const rail = useRef<HTMLDivElement>(null);
  const move = (way: number) => rail.current?.scrollBy({ left: way * rail.current.clientWidth * 0.7, behavior: 'smooth' });
  return (
    <section className="py-14 md:py-20" aria-label="Lookbook">
      <div className="mx-auto mb-6 flex max-w-6xl items-center justify-between px-4">
        <h2 className="font-serif text-3xl font-light md:text-5xl">Lookbook</h2>
        <div className="hidden gap-2 md:flex">
          {([[-1, ArrowLeft, 'Previous looks'], [1, ArrowRight, 'More looks']] as const).map(([way, Icon, label]) => (
            <button key={label} type="button" onClick={() => move(way)} aria-label={label} title={label} className="flex h-12 w-12 items-center justify-center border border-border transition-colors hover:border-foreground">
              <Icon className="h-5 w-5" />
            </button>
          ))}
        </div>
      </div>
      <div ref={rail} tabIndex={0} aria-label="Looks" className="flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 [scrollbar-width:none] md:gap-6 md:px-[max(1rem,calc((100%-70rem)/2))] [&::-webkit-scrollbar]:hidden">
        {pieces.map((p) => (
          <figure key={p.id} className="w-[78%] shrink-0 snap-start sm:w-[46%] lg:w-[36%]">
            <Link href={`/indeciana?item=${p.id}`} className="group block overflow-hidden bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.image} alt={p.name} loading="lazy" className="aspect-[4/5] w-full object-contain p-6 transition-transform duration-700 group-hover:scale-[1.03] md:p-10" />
            </Link>
            <figcaption className="mt-4 flex items-start justify-between gap-4">
              <span className="min-w-0">
                <span className="block font-serif text-xl font-light leading-snug md:text-2xl">{p.name}</span>
                <span className="mt-1 block text-sm text-muted-foreground"><Price product={p} /></span>
              </span>
              <Link href={`/mirror?item=${p.id}`} className="inline-flex h-11 shrink-0 items-center border-b border-foreground text-sm font-medium hover:text-primary">Wear it</Link>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
