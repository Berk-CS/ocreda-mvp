// DEV-LOCAL-MODE — delete this whole directory to remove the fake Stripe pages.
// They are a 404 unless NEXT_PUBLIC_LOCAL_MODE=1, so they never reach a real deployment.
import { notFound } from 'next/navigation';

export default function LocalBillingLayout({ children }: { children: React.ReactNode }) {
  if (process.env.NEXT_PUBLIC_LOCAL_MODE !== '1') notFound();
  return (
    <div className="min-h-screen bg-background text-foreground">
      <p className="bg-amber-100 px-4 py-2 text-center text-xs font-medium text-amber-900">Simulated payment page for localhost. Stripe&apos;s real page will look different. Nothing is charged.</p>
      {children}
    </div>
  );
}
