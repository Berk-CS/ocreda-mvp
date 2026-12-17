import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import PlanComparison from '@/components/PlanComparison';
import SiteFooter from '@/components/SiteFooter';
import { PUBLIC_PLANS, TRIAL_DAYS, yearlySavings } from '@/lib/pricing';
import { PricingAction, PricingSignIn } from './PricingActions';

export const metadata: Metadata = {
  title: 'Pricing · Ocreda',
  description: `Try everything free for ${TRIAL_DAYS} days. No card needed.`,
};

const dollars = (cents: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);

export default function PricingPage() {
  const monthly = PUBLIC_PLANS.find((plan) => plan.interval === 'month')!;
  const yearly = PUBLIC_PLANS.find((plan) => plan.interval === 'year')!;
  const price = 'mt-0.5 block text-[13px] font-normal text-muted-foreground';
  const savings = yearlySavings(monthly, yearly);

  return (
    <div className="flex min-h-[100dvh] flex-col bg-background text-foreground">
      <header className="px-5 py-4">
        <div className="mx-auto flex max-w-4xl items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 text-[15px] font-semibold"><Image src="/ocreda-logo.png" alt="" width={28} height={28} className="object-contain" />Ocreda</Link>
          <PricingSignIn />
        </div>
      </header>
      <main className="w-full flex-1 px-5 pb-20 pt-10 md:pt-16">
        <div className="mx-auto max-w-xl">
          <h1 className="text-3xl font-semibold tracking-tight">Pricing</h1>
          <p className="mt-2 text-base text-muted-foreground">Try everything free for {TRIAL_DAYS} days. No card needed.</p>
          <div className="mt-8">
            <PlanComparison
              freeNote={<span className={price}>$0</span>}
              paidNote={<><span className={price}>{dollars(monthly.amount)} / month</span><span className={price}>{dollars(yearly.amount)} / year</span>{savings && <span className="mt-1 inline-block rounded-full bg-[#e7f6ec] px-2 py-0.5 text-[12px] font-semibold text-[#1f7a43]">{savings.label}</span>}</>}
            />
          </div>
          <PricingAction trialDays={TRIAL_DAYS} />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
