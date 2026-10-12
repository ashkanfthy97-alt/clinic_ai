"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Logo } from "@/components/layout/logo";
import { cx } from "@/lib/cx";
import { t } from "@/lib/i18n";
import { userRole, type UserRole } from "@/lib/status";
import type { ClinicRole } from "@/lib/clinic-context";

import { NavIcon, navItems, type NavItem } from "./nav";

type ShellUser = { fullName: string; role: UserRole; clinicRole?: ClinicRole };

/* --------------------------- active-link pill --------------------------- */

function useActive(href: string): boolean {
  const pathname = usePathname();
  return pathname === href || pathname.startsWith(href + "/");
}

function NavLink({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
  const active = useActive(item.href);
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cx(
        "flex h-11 items-center gap-3 rounded-[10px] px-3 text-[15px] transition-colors",
        active
          ? "bg-primary-tint font-medium text-primary"
          : "text-muted hover:bg-sunken hover:text-ink",
      )}
    >
      <span className={cx(active ? "text-primary" : "text-faint")}>
        <NavIcon name={item.icon} />
      </span>
      {item.label}
    </Link>
  );
}

/* -------------------------------- sidebar -------------------------------- */

export function Sidebar({ user }: { user: ShellUser }) {
  const items = navItems(user.role, user.clinicRole);

  return (
    <aside className="hidden w-64 shrink-0 flex-col border-e border-hairline bg-surface lg:flex">
      {/* Logotype (DESIGN.md §4.1) */}
      <div className="flex h-16 items-center gap-2.5 border-b border-hairline px-5">
        <Logo />
        <span className="text-[15px] font-semibold text-ink">{t.brand.name}</span>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5" aria-label={t.nav.dashboard}>
        <div>
          <p className="text-meta px-3 pb-2 text-faint">{t.shell.daily}</p>
          <div className="space-y-1">
            {items.slice(0, 2).map((item) => (
              <NavLink key={item.href} item={item} />
            ))}
          </div>
        </div>
        <div>
          <p className="text-meta px-3 pb-2 text-faint">{t.shell.records}</p>
          <div className="space-y-1">
            {items.slice(2).map((item) => (
              <NavLink key={item.href} item={item} />
            ))}
          </div>
        </div>
      </nav>

      <UserChip user={user} />
    </aside>
  );
}

/* ------------------------------- icon rail ------------------------------- */

export function IconRail({ user }: { user: ShellUser }) {
  const items = navItems(user.role, user.clinicRole);
  return (
    <aside className="hidden w-[72px] shrink-0 flex-col items-center border-e border-hairline bg-surface py-4 md:flex lg:hidden">
      <div className="flex h-12 items-center">
        <Logo />
      </div>
      <nav className="mt-4 flex flex-1 flex-col items-center gap-2" aria-label={t.nav.dashboard}>
        {items.map((item) => (
          <RailLink key={item.href} item={item} />
        ))}
      </nav>
    </aside>
  );
}

function RailLink({ item }: { item: NavItem }) {
  const active = useActive(item.href);
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      title={item.label}
      className={cx(
        "flex size-11 items-center justify-center rounded-[10px] transition-colors",
        active
          ? "bg-primary-tint text-primary"
          : "text-muted hover:bg-sunken hover:text-ink",
      )}
    >
      <span className={cx(active ? "text-primary" : "text-faint")}>
        <NavIcon name={item.icon} />
      </span>
      <span className="sr-only">{item.label}</span>
    </Link>
  );
}

/* ------------------------------ mobile drawer ----------------------------- */

export function MobileNav({
  user,
  open,
  onClose,
}: {
  user: ShellUser;
  open: boolean;
  onClose: () => void;
}) {
  const items = navItems(user.role, user.clinicRole);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      const previousOverflow = document.body.style.overflow;
      dialog.showModal();
      document.body.style.overflow = "hidden";

      return () => {
        if (dialog.open) dialog.close();
        document.body.style.overflow = previousOverflow;
      };
    }

    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      id="clinicai-mobile-menu"
      ref={dialogRef}
      aria-labelledby="clinicai-mobile-menu-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-40 m-0 h-dvh w-full max-h-none max-w-none border-0 bg-ink/30 p-0 text-ink backdrop:bg-transparent lg:hidden"
    >
      <aside className="absolute inset-y-0 start-0 flex w-72 flex-col bg-surface shadow-panel">
        <div className="flex h-16 items-center justify-between gap-2.5 border-b border-hairline px-5">
          <h2 id="clinicai-mobile-menu-title" className="text-[15px] font-semibold text-ink">
            {t.shell.navigationMenu}
          </h2>
          <button
            type="button"
            aria-label={t.shell.closeMenu}
            onClick={onClose}
            className="flex size-11 shrink-0 items-center justify-center rounded-[10px] text-muted transition-colors hover:bg-sunken hover:text-ink"
          >
            <span aria-hidden="true" className="text-xl leading-none">×</span>
          </button>
        </div>
        <nav className="space-y-1 px-3 py-4" aria-label={t.nav.dashboard}>
          {items.map((item) => (
            <NavLink key={item.href} item={item} onNavigate={onClose} />
          ))}
        </nav>
        <div className="border-t border-hairline px-4 py-3">
          <UserChipInline user={user} />
        </div>
      </aside>
    </dialog>
  );
}

/* --------------------------- bottom tab bar <768 -------------------------- */

export function MobileTabBar({ user }: { user: ShellUser }) {
  const items = navItems(user.role, user.clinicRole);
  return (
    <nav
      aria-label={t.nav.dashboard}
      className="sticky bottom-0 z-30 flex h-16 items-stretch border-t border-hairline bg-surface md:hidden"
    >
      {items.map((item) => (
        <TabLink key={item.href} item={item} />
      ))}
    </nav>
  );
}

function TabLink({ item }: { item: NavItem }) {
  const active = useActive(item.href);
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cx(
        "flex flex-1 flex-col items-center justify-center gap-1 text-meta",
        active ? "text-primary" : "text-muted",
      )}
    >
      <span className={cx(active ? "text-primary" : "text-faint")}>
        <NavIcon name={item.icon} />
      </span>
      {item.label}
    </Link>
  );
}

/* ------------------------------- user chip ------------------------------- */

export function UserChip({ user }: { user: ShellUser }) {
  return (
    <div className="border-t border-hairline p-3">
      <UserChipInline user={user} />
    </div>
  );
}

export function UserChipInline({ user }: { user: ShellUser }) {
  return (
    <form action="/api/auth/logout" method="post" className="flex items-center gap-3">
      <span
        aria-hidden
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-tint text-[13px] font-medium text-primary"
      >
        {user.fullName.trim().charAt(0)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-medium text-ink">
          {user.fullName}
        </span>
        <span className="block text-meta text-muted">
          {userRole[user.role].label}
        </span>
      </span>
      <button
        type="submit"
        title={t.nav.logout}
        className="flex size-9 items-center justify-center rounded-[10px] text-muted transition-colors hover:bg-sunken hover:text-danger"
      >
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
          <path
            d="M11.5 6V4.5A1.5 1.5 0 0 0 10 3H4.5A1.5 1.5 0 0 0 3 4.5v9A1.5 1.5 0 0 0 4.5 15H10a1.5 1.5 0 0 0 1.5-1.5V12"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M7.5 9h7m0 0-2-2m2 2-2 2"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className="sr-only">{t.nav.logout}</span>
      </button>
    </form>
  );
}

export function useShellNavState(): { open: boolean; setOpen: (v: boolean) => void } {
  const [open, setOpen] = useState(false);
  return { open, setOpen };
}
