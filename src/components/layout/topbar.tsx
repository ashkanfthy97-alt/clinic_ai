"use client";

import { useState } from "react";

import { AppointmentDialog } from "@/components/domain/appointment-dialog";
import { MobileNav, UserChipInline } from "@/components/layout/shell-nav";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { t } from "@/lib/i18n";
import type { AppointmentOptions } from "@/lib/queries/dashboard";
import type { UserRole } from "@/lib/status";

/**
 * 64px topbar (DESIGN.md §4.1): centered global search, menu toggle + user
 * chip on mobile. New-appointment primary button arrives with Phase 3.
 */
export function Topbar({
  user,
  appointmentOptions,
}: {
  user: { fullName: string; role: UserRole };
  appointmentOptions?: AppointmentOptions;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [bookingOpen, setBookingOpen] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-hairline bg-surface/95 px-4 backdrop-blur md:px-6">
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label={t.shell.openMenu}
          aria-expanded={menuOpen}
          aria-controls="clinicai-mobile-menu"
          className="flex size-11 items-center justify-center rounded-[10px] text-ink transition-colors hover:bg-sunken lg:hidden"
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
            <path
              d="M3 5h14M3 10h14M3 15h14"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </button>

        <div className="flex flex-1 justify-center">
          <SearchInput
            type="search"
            name="q"
            placeholder={t.shell.searchPlaceholder}
            className="mx-auto max-w-xl"
          />
        </div>

        {appointmentOptions ? (
          <Button
            type="button"
            onClick={() => setBookingOpen(true)}
            aria-label={t.actions.newAppointment}
            className="shrink-0 px-3 md:px-4"
          >
            <span aria-hidden className="text-lg leading-none">+</span>
            <span className="hidden sm:inline">{t.actions.newAppointment}</span>
          </Button>
        ) : null}

        <div className="hidden md:block">
          <UserChipInline user={user} />
        </div>
      </header>

      <MobileNav user={user} open={menuOpen} onClose={() => setMenuOpen(false)} />
      {appointmentOptions ? (
        <AppointmentDialog
          open={bookingOpen}
          onClose={() => setBookingOpen(false)}
          options={appointmentOptions}
        />
      ) : null}
    </>
  );
}
