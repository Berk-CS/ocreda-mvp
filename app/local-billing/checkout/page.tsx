'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Loader as Loader2 } from 'lucide-react';
import { formatPrice, PlanInterval } from '@/lib/billing';
import { completeLocalCheckout, localBillingAccess, LOCAL_PLANS } from '@/dev/local-billing';

// Picked from a list, never typed, so nobody puts a real card in a fake page.
const TEST_CARDS = [
  { id: 'ok', label: 'Card that works', number: '4242 4242 4242 4242' },
  { id: 'declined', label: 'Card that is declined', number: '4000 0000 0000 0002' },
] as const;

/** DEV-LOCAL-MODE: plays Stripe Checkout. */
export default function LocalCheckoutPage() {
  const router = useRouter();
  const [interval, setPlanInterval] = useState<PlanInterval>('month');
  const [card, setCard] = useState<string>('ok');
  const [busy, setBusy] = useState(false);
  const [declined, setDeclined] = useState(false);
  // During the free trial Stripe charges nothing today, like the real checkout.
  const [trialEnds, setTrialEnds] = useState<string | null>(null);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('interval') === 'year') setPlanInterval('year');
    const access = localBillingAccess();
    if (access.reason === 'trial' && access.trialEndsAt) setTrialEnds(new Date(access.trialEndsAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }));
  }, []);

  const plan = LOCAL_PLANS.find((item) => item.interval === interval)!;
  const pay = () => {
    setBusy(true);
    setDeclined(false);
    window.setTimeout(() => {
      if (card === 'declined') { setBusy(false); setDeclined(true); return; }
      completeLocalCheckout(interval);
      router.push('/profile?billing=success');
    }, 1200);
  };

  return (
    <main className="mx-auto grid max-w-4xl gap-10 px-5 py-10 md:grid-cols-2 md:py-20">
      <section>
        <button type="button" onClick={() => router.push('/profile?billing=canceled')} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Back to Ocreda</button>
        <h1 className="mt-8 text-sm text-muted-foreground">Subscribe to Ocreda</h1>
        <p className="mt-1 text-3xl font-semibold">{formatPrice(plan)} <span className="text-base font-normal text-muted-foreground">per {interval}</span></p>
        <dl className="mt-8 space-y-3 text-sm">
          <div className="flex justify-between"><dt>Ocreda, billed {interval === 'year' ? 'yearly' : 'monthly'}</dt><dd>{formatPrice(plan)}</dd></div>
          {trialEnds && <div className="flex justify-between"><dt>Free until {trialEnds}</dt><dd>then {formatPrice(plan)}</dd></div>}
          <div className="flex justify-between border-t border-border pt-3 font-medium"><dt>Total due today</dt><dd>{formatPrice(trialEnds ? { ...plan, amount: 0 } : plan)}</dd></div>
        </dl>
      </section>
      <section className="rounded-2xl border border-border bg-card p-6">
        <h2 className="text-base font-semibold">Payment method</h2>
        <div className="mt-4 grid gap-2" role="radiogroup" aria-label="Test card">
          {TEST_CARDS.map((item) => (
            <button key={item.id} type="button" role="radio" aria-checked={card === item.id} onClick={() => { setCard(item.id); setDeclined(false); }} className={`rounded-xl border px-4 py-3 text-left ${card === item.id ? 'border-[#487BE9] bg-[#487BE9]/5' : 'border-border hover:border-foreground/30'}`}>
              <span className="block text-sm font-medium">{item.label}</span>
              <span className="block text-xs text-muted-foreground">{item.number}</span>
            </button>
          ))}
        </div>
        {declined && <p className="mt-4 text-sm text-destructive" role="alert">Your card was declined. Try a different card.</p>}
        <button type="button" onClick={pay} disabled={busy} className="mt-5 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#487BE9] text-sm font-medium text-white hover:bg-[#3d6ed7] disabled:opacity-60">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}{busy ? 'Processing…' : 'Subscribe'}
        </button>
      </section>
    </main>
  );
}
