'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ChevronRight, PenLine, Upload } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { EMPTY_LIFE_GOAL_ANSWERS } from '@/lib/life-goal-profile';
import { pendingAnswers, rememberStart, type StartChoice } from '@/lib/onboarding-start';
import { clearPendingShare, rememberPendingShare } from '@/lib/sharing-api';
import { STARTER_VAULTS } from '@/lib/starter-vaults';
import { TRIAL_DAYS } from '@/lib/pricing';
import { IS_LOCAL_MODE } from '@/dev/local-mode';  // DEV-LOCAL-MODE
import HowItWorks from './HowItWorks';
import LifeGoalForm from './LifeGoalForm';
import SiteFooter from './SiteFooter';
import WelcomeExamples from './WelcomeExamples';

/**
 * What ocreda.com shows someone who is not signed in (PDF item 2, flow 1):
 * what Ocreda does, a way to start that is not an empty app, two questions,
 * and only then signing in.
 */

function StartCard({ icon, title, text, onClick }: { icon: React.ReactNode; title: string; text: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="group flex w-full items-center gap-4 rounded-xl border border-[#e6e7eb] bg-white p-5 text-left shadow-sm transition hover:border-[#8fb1ff] hover:shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#477bea]">
      <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#eef2ff] text-sm font-semibold text-[#3d6ed7]">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold text-[#222]">{title}</span>
        <span className="mt-0.5 block text-sm leading-relaxed text-[#6b6b73]">{text}</span>
      </span>
      <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-[#a9a9b2] group-hover:text-[#477bea]" />
    </button>
  );
}

const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase();

export default function Welcome() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [choice, setChoice] = useState<StartChoice | null>(null);
  const questionsRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (IS_LOCAL_MODE) return;  // DEV-LOCAL-MODE: always signed in there, and this page still has to be seen
    if (!loading && user) router.replace('/');
  }, [loading, router, user]);

  // The questions are a step of their own in the browser's history, so Back returns to the choices.
  useEffect(() => {
    const onBack = () => setChoice(null);
    window.addEventListener('popstate', onBack);
    return () => window.removeEventListener('popstate', onBack);
  }, []);
  useEffect(() => { if (choice) { window.scrollTo(0, 0); questionsRef.current?.focus(); } }, [choice]);

  const choose = (next: StartChoice) => {
    window.history.pushState({ ...window.history.state, welcomeStep: 'questions' }, '');
    setChoice(next);
  };

  return (
    <div className="light flex min-h-[100dvh] flex-col bg-[#fafafb] text-[#252525]">
      <header className="border-b border-[#ececef] bg-white">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-5">
          <span className="flex items-center gap-2 text-sm font-semibold text-[#222]"><Image src="/ocreda-logo.png" alt="" width={24} height={24} className="object-contain" />Ocreda</span>
          <Link href="/auth" className="rounded-md border border-[#dedede] bg-white px-3 py-1.5 text-sm hover:border-[#adc3ff] hover:text-[#477bea]">Sign in</Link>
        </div>
      </header>

      {choice ? (
        <main className="mx-auto w-full max-w-lg flex-1 px-5 pb-20 pt-8">
          <button type="button" onClick={() => window.history.back()} className="-ml-2 inline-flex min-h-[40px] items-center gap-1.5 rounded-md px-2 text-sm font-medium text-[#477bea] hover:bg-[#eef2ff]"><ArrowLeft className="h-4 w-4" aria-hidden />Back</button>
          <h1 ref={questionsRef} tabIndex={-1} className="mt-4 text-2xl font-semibold tracking-tight text-[#222] outline-none">What matters to you?</h1>
          <p className="mb-6 mt-2 text-sm leading-relaxed text-[#6b6b73]">Ocreda uses this to find the notes that matter to you. You can change it in Profile anytime. Next, you sign in.</p>
          <LifeGoalForm required submitLabel="Continue" initial={pendingAnswers() ?? EMPTY_LIFE_GOAL_ANSWERS} onSave={async (answers) => {
            rememberStart(choice, answers);
            if (choice.kind === 'vault') rememberPendingShare(choice.token);
            else clearPendingShare();
            router.push('/auth');
          }} />
        </main>
      ) : (
        <main className="w-full flex-1 pb-20">
          <div className="mx-auto max-w-4xl px-5">
            <section className="mx-auto max-w-2xl pb-10 pt-12 text-center sm:pt-16">
              <h1 className="text-balance text-[32px] font-semibold leading-[1.15] tracking-[-0.02em] text-[#1d1d20] sm:text-[44px]">The notes app that reminds you what you already know</h1>
              <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-[#5d5d66] sm:text-lg">While you write, Ocreda finds your older notes on the same thing and shows you what they add, what they solve and where you disagreed with yourself. You never have to search.</p>
              <a href="#start" className="mt-7 inline-flex h-11 items-center rounded-md bg-[#477bea] px-6 text-[15px] font-medium text-white hover:bg-[#3d6ed7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#477bea] focus-visible:ring-offset-2">Choose how to start</a>
              <p className="mt-3 text-sm text-[#6b6b73]">Free for {TRIAL_DAYS} days. No card needed.</p>
            </section>
            <WelcomeExamples />
            <section aria-labelledby="how" className="mt-14">
              <h2 id="how" className="mb-5 text-xl font-semibold text-[#222]">How it works</h2>
              <HowItWorks />
            </section>
            <section aria-labelledby="start" className="mt-14">
              <h2 id="start" className="scroll-mt-6 text-xl font-semibold text-[#222]">Choose how to start</h2>
              <p className="mt-1 text-sm leading-relaxed text-[#6b6b73]">Ocreda works best with notes to draw on, so begin with some that are ready, or bring your own.</p>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {STARTER_VAULTS.map((vault) => <StartCard key={vault.token} icon={initials(vault.name)} title={vault.name} text={vault.description} onClick={() => choose({ kind: 'vault', token: vault.token })} />)}
                {!STARTER_VAULTS.length && <div className="sm:col-span-2"><StartCard icon="PhD" title="Explore a ready-made vault" text="68 notes on business, writing, science, history and life, kept by a made-up PhD student." onClick={() => choose({ kind: 'sample' })} /></div>}
                <StartCard icon={<Upload className="h-5 w-5" />} title="Import my notes" text="PDF, Markdown, TXT, CSV, JSON, XML, or photos of notes (JPG, PNG, WebP, BMP)." onClick={() => choose({ kind: 'import' })} />
                <StartCard icon={<PenLine className="h-5 w-5" />} title="Start writing" text="Begin with one note. Connections appear as you add more." onClick={() => choose({ kind: 'write' })} />
              </div>
            </section>
          </div>
        </main>
      )}
      <SiteFooter />
    </div>
  );
}
