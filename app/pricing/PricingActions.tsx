'use client';

import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { useBillingAccess } from '@/lib/billing';

/** The main button: start the trial, open the app, or subscribe once the trial is over. */
export function PricingAction({ trialDays }: { trialDays: number }) {
  const { user } = useAuth();
  const ended = useBillingAccess(user?.id)?.hasAccess === false;
  return (
    <Link href={!user ? '/auth' : ended ? '/profile#billing' : '/'} className="mt-8 flex min-h-[44px] w-full items-center justify-center rounded-[10px] bg-[#487BE9] px-4 text-[15px] font-medium text-white hover:bg-[#3d6ed7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#487BE9]">
      {!user ? `Start ${trialDays} days free` : ended ? 'Subscribe' : 'Open Ocreda'}
    </Link>
  );
}

export function PricingSignIn() {
  const { user, loading } = useAuth();
  if (loading) return null;
  return <Link href={user ? '/' : '/auth'} className="rounded-[10px] border border-border px-3.5 py-2 text-sm font-medium hover:bg-accent">{user ? 'Open Ocreda' : 'Sign in'}</Link>;
}
