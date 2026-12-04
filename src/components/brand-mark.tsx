import { BASE_PATH } from '@/lib/paths';
import { cn } from '@/lib/utils';

/** Saligue's logo (the pink circle with the S): the SVG itself, sharp at any size (public/brand, scripts/brand-icons.mjs). */
export function BrandMark({ className }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`${BASE_PATH}/brand/saligue-logo.svg`} alt="Saligue" width={400} height={400} className={cn('shrink-0 rounded-full', className)} />;
}
