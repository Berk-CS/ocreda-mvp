'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { format } from 'date-fns';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { formatPrice, notifyBillingChanged, useBillingAccess } from '@/lib/billing';
import { LOCAL_PLANS, LocalBillingStatus, setLocalBillingStatus } from '@/dev/local-billing';

/** DEV-LOCAL-MODE: plays Stripe's billing portal. */
export default function LocalPortalPage() {
  const router = useRouter();
  const { user } = useAuth();
  const access = useBillingAccess(user?.id);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState('');

  const change = (status: LocalBillingStatus, text: string) => {
    setLocalBillingStatus(status);
    notifyBillingChanged();
    setConfirming(false);
    setMessage(text);
  };
  const plan = LOCAL_PLANS.find((item) => item.interval === access?.planInterval);
  const until = access?.currentPeriodEnd ? format(new Date(access.currentPeriodEnd), 'MMM d, yyyy') : '';
  const button = 'rounded-lg border border-border px-3 py-1.5 text-sm font-medium hover:bg-accent';

  return (
    <main className="mx-auto max-w-2xl px-5 py-10 md:py-16">
      <button type="button" onClick={() => router.push('/profile')} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Back to Ocreda</button>
      <h1 className="mt-8 text-2xl font-semibold">Manage billing</h1>
      {message && <p className="mt-4 text-sm text-[#487BE9]" role="status">{message}</p>}

      {access && (!plan || !access.hasAccess) ? <p className="mt-6 text-sm text-muted-foreground">This account has no active subscription.</p> : access && plan && <>
        <section className="mt-6 rounded-2xl border border-border bg-card p-6">
          <h2 className="text-sm text-muted-foreground">Current plan</h2>
          <p className="mt-1 text-lg font-semibold">Ocreda · {formatPrice(plan)} per {plan.interval}</p>
          <p className="mt-1 text-sm text-muted-foreground">{access.reason === 'past_due' ? 'The last payment failed. Stripe is retrying.' : access.cancelAtPeriodEnd ? `Cancels on ${until}` : `Renews on ${until}`}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {access.cancelAtPeriodEnd
              ? <button type="button" className={button} onClick={() => change('subscribed', 'Your plan will renew as usual.')}>Keep plan</button>
              : confirming
                ? <><span className="w-full text-sm">Cancel your plan? You keep access until {until}.</span><button type="button" className={`${button} text-destructive`} onClick={() => change('canceling', 'Your plan is canceled.')}>Yes, cancel plan</button><button type="button" className={button} onClick={() => setConfirming(false)}>Go back</button></>
                : <button type="button" className={button} onClick={() => setConfirming(true)}>Cancel plan</button>}
          </div>
        </section>
        <section className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-6">
          <div><h2 className="text-sm text-muted-foreground">Payment method</h2><p className="mt-1 text-sm">Test card ending in {access.reason === 'past_due' ? '0341 · payment failed' : '4242'}</p></div>
          {access.reason === 'past_due' && <button type="button" className={button} onClick={() => change('subscribed', 'Card updated and payment received.')}>Use a working card</button>}
        </section>
      </>}
    </main>
  );
}
