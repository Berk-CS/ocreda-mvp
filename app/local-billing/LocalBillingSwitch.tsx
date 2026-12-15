'use client';

import { BillingAccess, notifyBillingChanged } from '@/lib/billing';
import { LOCAL_BILLING_STATUSES, readLocalBilling, setLocalBillingStatus } from '@/dev/local-billing';

/** DEV-LOCAL-MODE: sets the fake account's plan status, for the whole app. */
export default function LocalBillingSwitch({ access }: { access: BillingAccess | null }) {
  // Read once access has loaded, which is also after every change.
  const current = access ? readLocalBilling().status : null;
  return (
    <div className="mt-5 rounded-xl border border-dashed border-amber-400 bg-amber-50 p-4 dark:bg-amber-950/20">
      <p className="text-sm font-medium text-foreground">Test a status <span className="font-normal text-muted-foreground">· localhost only</span></p>
      <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Test a billing status">
        {LOCAL_BILLING_STATUSES.map((item) => (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={current === item.id}
            onClick={() => { setLocalBillingStatus(item.id); notifyBillingChanged(); }}
            className={`rounded-lg border px-3 py-1.5 text-sm transition-all ${current === item.id ? 'border-[#487BE9] bg-[#487BE9] text-white' : 'border-border bg-background text-foreground hover:border-foreground/30'}`}
          >
            {item.label}
          </button>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted-foreground" role="status">{LOCAL_BILLING_STATUSES.find((item) => item.id === current)?.hint}</p>
    </div>
  );
}
