import Link from 'next/link';

/** For the pages people can open without an account. Not shown while writing. */
export default function SiteFooter() {
  const link = 'rounded-sm py-1 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
  return (
    <footer className="w-full border-t border-border px-5 py-6 text-[13px] text-muted-foreground">
      <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p>© 2026 Ocreda, Inc.</p>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-1">
          <Link href="/pricing" className={link}>Pricing</Link>
          {/* Plain links: these two are static files, not app pages. */}
          <a href="/privacy" className={link}>Privacy</a>
          <a href="/terms" className={link}>Terms</a>
          <a href="mailto:hello@ocreda.com" className={link}>Contact</a>
        </nav>
      </div>
    </footer>
  );
}
