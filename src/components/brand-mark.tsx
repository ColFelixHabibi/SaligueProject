import { BASE_PATH } from '@/lib/paths';
import { cn } from '@/lib/utils';

/** Saligue's logo, the designer's own image unchanged (public/brand, made by scripts/brand-icons.mjs). */
export function BrandMark({ className }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`${BASE_PATH}/brand/saligue-logo.png`} alt="Saligue" width={512} height={512} className={cn('shrink-0 rounded-full', className)} />;
}
