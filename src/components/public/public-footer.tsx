import Link from "next/link";

import { publicCopy as c } from "@/lib/i18n";

export function PublicFooter() {
  return (
    <footer className="border-t border-hairline bg-surface">
      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 sm:px-8 sm:py-12 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Link href="/" className="inline-flex min-h-11 items-center rounded-field font-semibold text-ink hover:text-primary">{c.brand}</Link>
          <p className="mt-2 max-w-sm text-[15px] leading-7 text-muted">{c.footerDescription}</p>
          <p className="mt-3 max-w-sm text-xs leading-6 text-muted">{c.footerNote}</p>
        </div>
        <nav aria-label={c.footerPatients}>
          <h2 className="mb-3 text-sm font-semibold">{c.footerPatients}</h2>
          <ul className="space-y-1 text-sm text-muted">
            <li><Link href="/book" className="inline-flex min-h-10 items-center rounded-field hover:text-primary">{c.book}</Link></li>
            <li><Link href="/portal/login" className="inline-flex min-h-10 items-center rounded-field hover:text-primary">{c.track}</Link></li>
          </ul>
        </nav>
        <nav aria-label={c.footerClinic}>
          <h2 className="mb-3 text-sm font-semibold">{c.footerClinic}</h2>
          <ul className="space-y-1 text-sm text-muted">
            <li><Link href="/login" className="inline-flex min-h-10 items-center rounded-field hover:text-primary">{c.staff}</Link></li>
            <li><Link href="/register" className="inline-flex min-h-10 items-center rounded-field hover:text-primary">{c.footerRegistration}</Link></li>
          </ul>
        </nav>
        <nav aria-label={c.footerMore}>
          <h2 className="mb-3 text-sm font-semibold">{c.footerMore}</h2>
          <ul className="space-y-1 text-sm text-muted">
            <li><Link href="/#services" className="inline-flex min-h-10 items-center rounded-field hover:text-primary">{c.services}</Link></li>
            <li><Link href="/#questions" className="inline-flex min-h-10 items-center rounded-field hover:text-primary">{c.questions}</Link></li>
          </ul>
        </nav>
      </div>
      <div className="border-t border-hairline">
        <p className="mx-auto max-w-6xl px-5 py-4 text-xs text-muted sm:px-8">© {new Intl.NumberFormat("fa-IR", { useGrouping: false }).format(new Date().getFullYear())} {c.brand}</p>
      </div>
    </footer>
  );
}
