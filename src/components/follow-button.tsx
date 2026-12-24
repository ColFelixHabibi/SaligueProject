'use client';

import { useT } from '@/lib/i18n';

import { useEffect, useState } from 'react';
import { Check, Plus, UserCheck, UserPlus } from 'lucide-react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { useAuth } from '@/components/auth/auth-provider';
import { useToast } from '@/hooks/use-toast';
import { api } from '@/lib/api';
import { friendlyError } from '@/lib/errors';
import { cn } from '@/lib/utils';

/** Whether I follow a shop or teacher (am their client), their number of clients, and follow/unfollow. */
export function useFollow(sellerId?: string | null) {
  const { toast } = useToast();
  const { authUid } = useAuth();
  const [state, setState] = useState<{ following: boolean; followers: number } | null>(null);
  useEffect(() => {
    if (!sellerId) return;
    api<{ following: boolean; followers: number }>(`/follow/${sellerId}`).then(setState).catch(() => {});
  }, [sellerId, authUid]);
  const toggle = async () => {
    if (!sellerId) return;
    try {
      setState(await api<{ following: boolean; followers: number }>(`/follow/${sellerId}`, { body: {} }));
    } catch (error) {
      toast({ variant: 'destructive', title: 'Something went wrong', description: friendlyError(error) });
    }
  };
  return { following: !!state?.following, clients: state?.followers ?? null, toggle, own: !!sellerId && sellerId === authUid };
}

/** Follow a shop or teacher: you become their client (shows the number of clients when `showCount`). */
export function FollowButton({ sellerId, className, size = 'sm', showCount, onDark, labelClassName, iconOnly }: { sellerId?: string | null; className?: string; size?: ButtonProps['size']; showCount?: boolean; onDark?: boolean; labelClassName?: string; iconOnly?: boolean }) {
  const { following, clients, toggle, own } = useFollow(sellerId);
  const t = useT();
  if (!sellerId || own) return null;
  // Just the icon (a person with + to follow, with ✓ once in your network), for tight places.
  if (iconOnly) {
    const label = following ? t('In your network') : t('Follow');
    return (
      <Button type="button" size="icon" onClick={toggle} variant={following ? 'outline' : 'default'} className={cn('h-10 w-10 shrink-0 rounded-full', className)} aria-pressed={!!following} aria-label={label} title={label}>
        {following ? <UserCheck className="h-5 w-5" /> : <UserPlus className="h-5 w-5" />}
      </Button>
    );
  }
  return (
    <Button type="button" size={size} onClick={toggle} variant={following ? 'outline' : 'default'}
      className={cn('rounded-full', following && onDark && 'border-white/60 bg-transparent text-white hover:bg-white/10', className)} aria-pressed={!!following}>
      {following ? <Check className={cn('h-4 w-4', !labelClassName && 'mr-1')} /> : <Plus className={cn('h-4 w-4', !labelClassName && 'mr-1')} />}
      <span className={labelClassName}>{following ? t('In your network') : t('Follow')}</span>
      {showCount && clients != null ? <span className="ml-1.5 opacity-70">{clients.toLocaleString()}</span> : null}
    </Button>
  );
}
