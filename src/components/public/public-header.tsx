import Link from "next/link";

import { publicCopy as c } from "@/lib/i18n";

function ToothMark() {
  return (
    <svg viewBox="0 0 32 32" width="25" height="25" fill="none" aria-hidden="true">
      <path
        d="M16 6c-4-3-10-2-10 4 0 6 3 17 6 17 2 0 1-9 4-9s2 9 4 9c3 0 6-11 6-17 0-6-6-7-10-4Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PublicHeader() {
  return (
    <header className="border-b border-hairline bg-app">
      <div className="bg-primary text-white">
        <div className="mx-auto flex min-h-9 max-w-6xl items-center justify-between gap-3 px-5 sm:px-8">
          <p className="hidden text-xs text-white/85 sm:block">{c.quickBooking} · {c.noAccount}</p>
          <nav aria-label={c.quickNavigation} className="flex w-full items-center justify-between gap-3 text-xs sm:w-auto sm:justify-start sm:gap-5">
            {c.quickLinks.map((item) => (
              <Link key={item.href} href={item.href} className="min-h-9 rounded-sm py-2 text-white/90 hover:text-white">
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      </div>
      <div className="mx-auto flex min-h-[76px] max-w-6xl items-center justify-between gap-3 px-5 py-3 sm:px-8">
        <Link href="/" className="flex min-h-12 shrink-0 items-center gap-3 rounded-field">
          <span className="flex size-11 items-center justify-center rounded-card bg-primary text-white">
            <ToothMark />
          </span>
          <span>
            <span className="block font-semibold">{c.brand}</span>
            <span className="hidden text-meta text-muted sm:block">{c.tagline}</span>
          </span>
        </Link>

        <nav aria-label={c.publicNavigation} className="hidden items-center gap-6 text-[15px] text-muted lg:flex">
          <Link href="/#services" className="rounded-field hover:text-primary">{c.services}</Link>
          <Link href="/#paths" className="rounded-field hover:text-primary">{c.about}</Link>
          <Link href="/#questions" className="rounded-field hover:text-primary">{c.questions}</Link>
        </nav>

        <div className="flex shrink-0 items-center gap-1 sm:gap-3">
          <details className="group relative">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-full px-4 text-[15px] font-medium text-primary hover:bg-primary-tint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
              <span>{c.login}</span>
              <span aria-hidden="true" className="text-xs transition-transform group-open:rotate-180">⌄</span>
            </summary>
            <div className="absolute end-0 top-full z-40 mt-2 w-60 rounded-card border border-hairline bg-surface p-2 shadow-card">
              <Link href="/login" className="flex min-h-11 items-center rounded-field px-4 text-[15px] hover:bg-primary-tint">{c.staff}</Link>
              <Link href="/portal/login" className="flex min-h-11 items-center rounded-field px-4 text-[15px] hover:bg-primary-tint">{c.patientEntry}</Link>
              <div className="my-1 border-t border-hairline" />
              <Link href="/register" className="flex min-h-10 items-center rounded-field px-4 text-sm text-muted hover:bg-primary-tint hover:text-primary">{c.registerClinic}</Link>
            </div>
          </details>
          <Link href="/book" className="hidden min-h-11 items-center gap-2 rounded-card bg-primary px-3 text-sm font-semibold text-white shadow-card hover:bg-primary-hover sm:inline-flex sm:px-4 sm:text-[15px]">
            <span>{c.book}</span><span aria-hidden="true">←</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
