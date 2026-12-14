import { Check, X } from 'lucide-react';
import { PLAN_COMPARISON } from '@/lib/pricing';

/** Free against Paid, one line per feature. */
export default function PlanComparison({ freeNote, paidNote }: { freeNote?: React.ReactNode; paidNote?: React.ReactNode }) {
  const mark = (included: boolean) => included
    ? <><Check aria-hidden className="mx-auto h-[18px] w-[18px] text-[#487BE9]" strokeWidth={2.5} /><span className="sr-only">Included</span></>
    : <><X aria-hidden className="mx-auto h-[18px] w-[18px] text-muted-foreground/60" /><span className="sr-only">Not included</span></>;
  const column = 'w-[84px] pb-3 text-center align-top font-semibold sm:w-32';
  return (
    <table className="w-full border-collapse text-left text-[15px]">
      <thead>
        <tr className="border-b border-border">
          <th scope="col"><span className="sr-only">Feature</span></th>
          <th scope="col" className={column}>Free{freeNote}</th>
          <th scope="col" className={column}>Paid{paidNote}</th>
        </tr>
      </thead>
      <tbody>
        {PLAN_COMPARISON.map((row) => (
          <tr key={row.feature} className="border-b border-border last:border-b-0">
            <th scope="row" className="py-3 pr-3 font-normal">{row.feature}</th>
            <td className="py-3 text-center">{mark(row.free)}</td>
            <td className="py-3 text-center">{mark(true)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
