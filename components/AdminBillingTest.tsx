'use client';

import { useEffect, useState } from 'react';
import { BillingAccess, canTestBilling, setTestStatus, TestStatus } from '@/lib/billing';

const OPTIONS: Array<{ id: TestStatus; label: string }> = [
  { id: 'trial', label: 'Free trial' },
  { id: 'ended', label: 'Trial ended' },
];

const HINTS: Partial<Record<BillingAccess['reason'], string>> = {
  not_launched: 'Before launch everyone has the AI features. Pick a status to see what people will see after it.',
  trial: 'AI features work, as in anyone’s first 30 days.',
  ended: 'AI features are off. Subscribe above with the test card 4242 4242 4242 4242, any future date and any CVC.',
  subscribed: 'Subscribed in Stripe’s test mode. Pick a status to cancel it and start over.',
  past_due: 'The test payment failed. Pick a status to cancel it and start over.',
};

/** For admins, before launch: puts their own account through the trial and subscription. */
export default function AdminBillingTest({ access }: { access: BillingAccess }) {
  const [allowed, setAllowed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void canTestBilling().then((value) => { if (active) setAllowed(value); });
    return () => { active = false; };
  }, []);

  if (!allowed) return null;

  const choose = async (status: TestStatus) => {
    setBusy(true);
    setError('');
    try {
      await setTestStatus(status);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-5 border-t border-border pt-4">
      <p className="text-sm font-medium text-foreground">Test the subscription <span className="font-normal text-muted-foreground">· only admins see this</span></p>
      <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Test status">
        {OPTIONS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={access.reason === item.id}
            disabled={busy}
            onClick={() => void choose(item.id)}
            className={`rounded-lg border px-3 py-1.5 text-sm disabled:opacity-60 ${access.reason === item.id ? 'border-[#487BE9] bg-[#487BE9] text-white' : 'border-border bg-background text-foreground hover:bg-accent'}`}
          >
            {item.label}
          </button>
        ))}
        {access.reason !== 'not_launched' && (
          <button type="button" disabled={busy} onClick={() => void choose('admin')} className="px-2 py-1.5 text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground disabled:opacity-60">Stop testing</button>
        )}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground" role="status">{HINTS[access.reason]}</p>
      {error && <p className="mt-2 text-xs text-destructive" role="alert">{error}</p>}
    </div>
  );
}
