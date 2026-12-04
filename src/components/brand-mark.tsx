import { BASE_PATH } from '@/lib/paths';
import { cn } from '@/lib/utils';

/** Saligue's logo (the pink circle with the S), from public/brand (made by scripts/brand-icons.mjs). */
export function BrandMark({ className }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`${BASE_PATH}/brand/saligue-logo-128.png`} alt="Saligue" width={128} height={128} className={cn('shrink-0 rounded-full', className)} />;
}
