import Image from "next/image";
import Link from "next/link";

import { ButtonLink } from "@/components/ui/button";
import { PublicFooter } from "@/components/public/public-footer";
import { PublicHeader } from "@/components/public/public-header";
import { publicCopy as c } from "@/lib/i18n";

// A per-request nonce in the Content Security Policy requires dynamic HTML.
export const dynamic = "force-dynamic";

const sectionNumber = (value: number) =>
  new Intl.NumberFormat("fa-IR", { useGrouping: false }).format(value).padStart(2, "۰");

function ToothIcon() {
  return (
    <svg viewBox="0 0 32 32" className="size-7" fill="none" aria-hidden="true">
      <path
        d="M16 6c-4-3-10-2-10 4 0 6 3 17 6 17 2 0 1-9 4-9s2 9 4 9c3 0 6-11 6-17 0-6-6-7-10-4Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function Home() {
  return (
    <>
      <PublicHeader />
      <main id="main">
        <section className="relative overflow-hidden bg-primary-tint/35">
          <div className="pointer-events-none absolute -start-36 -top-28 size-[25rem] rounded-full bg-primary/5 blur-3xl" aria-hidden="true" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-9 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-[.95fr_1.05fr] lg:gap-16 lg:py-[4.5rem]">
            <div className="order-2 lg:order-1">
              <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-primary/10 bg-white/80 px-4 py-2 text-sm font-medium text-primary">
                <span className="size-2 rounded-full bg-brass" aria-hidden="true" />
                {c.heroLabel}
              </p>
              <h1 className="text-display max-w-[35rem] text-ink">
                {c.heroTitle}
              </h1>
              <p className="mt-5 max-w-lg text-base leading-8 text-muted">
                {c.heroDescription}
              </p>
              <div className="mt-8 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:gap-4">
                <ButtonLink href="/book" size="lg" className="min-h-14 w-full rounded-card shadow-md shadow-primary/15 sm:w-auto sm:min-w-44">
                  {c.book}<span aria-hidden="true">←</span>
                </ButtonLink>
                <a href="#services" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-card px-4 text-sm font-medium text-primary hover:bg-white/75">
                  {c.explore}<span aria-hidden="true">⌄</span>
                </a>
              </div>
              <p className="mt-6 flex items-center gap-2 text-sm text-muted">
                <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-xs text-primary" aria-hidden="true">✓</span>
                {c.easyDescription}
              </p>
            </div>

            <div className="relative order-1 mx-auto w-full max-w-[36rem] lg:order-2">
              <div className="pointer-events-none absolute -end-4 -top-4 size-28 rounded-panel bg-primary-tint sm:-end-6 sm:-top-6 sm:size-36" aria-hidden="true" />
              <div className="relative overflow-hidden rounded-panel bg-primary/10 shadow-card">
                <Image
                  src="/images/dental-care.jpg"
                  alt={c.photoAlt}
                  width={1200}
                  height={800}
                  priority
                  className="aspect-[3/2] w-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/80 via-ink/25 to-transparent px-6 pb-6 pt-20 sm:px-8 sm:pb-8">
                  <p className="text-lg font-semibold text-white sm:text-xl">{c.photoCaption}</p>
                  <p className="mt-1 text-sm text-white/90">{c.tagline}</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section aria-label={c.quickBooking} className="border-b border-hairline bg-surface">
          <div className="mx-auto grid max-w-6xl grid-cols-2 gap-x-4 gap-y-5 px-5 py-7 sm:px-8 sm:py-8 lg:grid-cols-4">
            {c.heroFeatures.map((item, index) => (
              <div key={item.title} className="flex items-start gap-3 lg:border-s lg:border-hairline lg:ps-5 first:lg:border-0 first:lg:ps-0">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-card bg-primary-tint text-lg font-semibold text-primary" aria-hidden="true">
                  {item.icon}
                </span>
                <div>
                  <p className="text-meta text-muted">{sectionNumber(index + 1)}</p>
                  <h2 className="mt-0.5 text-sm font-semibold sm:text-base">{item.title}</h2>
                  <p className="mt-1 text-xs leading-6 text-muted sm:text-sm">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section id="services" className="mx-auto max-w-6xl scroll-mt-6 px-5 py-16 sm:px-8 sm:py-24">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-sm font-semibold text-primary">{c.serviceLabel}</p>
              <h2 className="mt-3 max-w-2xl text-2xl font-semibold leading-relaxed sm:text-3xl">{c.serviceTitle}</h2>
              <p className="mt-3 max-w-2xl text-[15px] leading-8 text-muted sm:text-base">{c.serviceIntro}</p>
            </div>
            <Link href="/book" className="inline-flex min-h-11 shrink-0 items-center gap-2 text-[15px] font-medium text-primary">
              {c.book}<span aria-hidden="true">←</span>
            </Link>
          </div>
          <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {c.serviceOptions.map((service, index) => (
              <article key={service.id} className="group flex min-h-60 flex-col rounded-card border border-hairline bg-surface p-6 transition duration-200 hover:-translate-y-0.5 hover:border-primary/20 hover:shadow-card">
                <div className="flex items-center justify-between">
                  <span className="flex size-12 items-center justify-center rounded-card bg-primary-tint text-primary">
                    <ToothIcon />
                  </span>
                  <span className="text-sm font-medium text-muted">{sectionNumber(index + 1)}</span>
                </div>
                <h3 className="mt-6 text-base font-semibold">{service.title}</h3>
                <p className="mt-3 flex-1 text-[15px] leading-7 text-muted">{service.description}</p>
                <Link href={`/book?service=${service.id}`} className="mt-5 flex min-h-11 items-center justify-between border-t border-hairline pt-3 text-[15px] font-medium text-primary">
                  {c.serviceAction}<span className="transition-transform group-hover:-translate-x-1" aria-hidden="true">←</span>
                </Link>
              </article>
            ))}
          </div>
        </section>

        <section className="border-y border-hairline bg-primary-tint/20">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-[.85fr_1.15fr] lg:items-center lg:gap-20">
            <div>
              <p className="text-sm font-semibold text-primary">{c.whyLabel}</p>
              <h2 className="mt-4 max-w-md text-2xl font-semibold leading-[1.8] sm:text-3xl">{c.whyTitle}</h2>
              <p className="mt-4 max-w-lg text-[15px] leading-8 text-muted sm:text-base">{c.whyDescription}</p>
              <ButtonLink href="/book" variant="secondary" className="mt-6 rounded-card">
                {c.book}<span aria-hidden="true">←</span>
              </ButtonLink>
            </div>
            <ol className="grid gap-3 sm:grid-cols-3">
              {c.steps.map((step, index) => (
                <li key={step.title} className="rounded-card border border-hairline bg-surface p-5 sm:p-6">
                  <span className="flex size-10 items-center justify-center rounded-full bg-primary text-sm font-semibold text-white">
                    {new Intl.NumberFormat("fa-IR").format(index + 1)}
                  </span>
                  <h3 className="mt-5 text-base font-semibold leading-7">{step.title}</h3>
                  <p className="mt-2 text-[15px] leading-7 text-muted">{step.description}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="paths" className="border-y border-hairline bg-sunken/55">
          <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-20">
            <div className="max-w-2xl">
              <p className="text-sm font-semibold text-primary">{c.entryLabel}</p>
              <h2 className="mt-3 text-2xl font-semibold leading-relaxed sm:text-3xl">{c.entryTitle}</h2>
              <p className="mt-3 text-[15px] leading-8 text-muted">{c.entryDescription}</p>
            </div>
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {c.entryPaths.map((item, index) => (
                <Link key={item.href} href={item.href} className="group flex min-h-56 flex-col rounded-card border border-hairline bg-surface p-6 shadow-card transition hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-panel">
                  <div className="flex items-center justify-between">
                    <span className="flex size-12 items-center justify-center rounded-card bg-primary-tint text-xl font-semibold text-primary" aria-hidden="true">{item.icon}</span>
                    <span className="text-sm text-muted">{sectionNumber(index + 1)}</span>
                  </div>
                  <h3 className="mt-5 text-lg font-semibold">{item.title}</h3>
                  <p className="mt-2 flex-1 text-[15px] leading-7 text-muted">{item.description}</p>
                  <span className="mt-5 flex min-h-11 items-center justify-between border-t border-hairline pt-3 text-sm font-semibold text-primary">
                    {item.action}<span aria-hidden="true" className="transition-transform group-hover:-translate-x-1">←</span>
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section id="questions" className="mx-auto grid max-w-6xl gap-8 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-[.75fr_1.25fr] lg:gap-20">
          <div>
            <p className="text-sm font-semibold text-primary">{c.questions}</p>
            <h2 className="mt-4 max-w-sm text-2xl font-semibold leading-[1.8]">{c.faqTitle}</h2>
          </div>
          <div>
            {c.faqs.map((faq) => (
              <details key={faq.question} className="group border-b border-hairline py-5">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-medium">
                  <span>{faq.question}</span>
                  <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-tint text-primary transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="mt-4 max-w-2xl text-[15px] leading-8 text-muted">{faq.answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="mx-5 mb-16 overflow-hidden rounded-panel bg-primary text-white sm:mx-auto sm:max-w-[1088px]">
          <div className="relative flex flex-col items-start justify-between gap-7 px-6 py-10 sm:flex-row sm:items-center sm:px-10 sm:py-12">
            <div className="pointer-events-none absolute -end-12 -top-28 size-64 rounded-full border border-white/10 sm:size-80" aria-hidden="true" />
            <div className="pointer-events-none absolute -end-3 -top-20 size-48 rounded-full border border-white/10 sm:size-64" aria-hidden="true" />
            <div className="relative">
              <h2 className="text-2xl font-semibold">{c.closingTitle}</h2>
              <p className="mt-3 max-w-xl text-[15px] leading-7 text-white/90">{c.closingDescription}</p>
            </div>
            <ButtonLink href="/book" size="lg" variant="secondary" className="relative min-h-14 w-full shrink-0 rounded-card border-white bg-white px-7 text-primary sm:w-auto">
              {c.book}<span aria-hidden="true">←</span>
            </ButtonLink>
          </div>
        </section>
      </main>
      <PublicFooter />
    </>
  );
}
