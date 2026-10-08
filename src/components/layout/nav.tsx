import { t } from "@/lib/i18n";
import type { UserRole } from "@/lib/status";
import type { ClinicRole } from "@/lib/clinic-context";

/**
 * Shell navigation, role-filtered (DESIGN.md §4.2). Shared by the sidebar,
 * the 768–1279px icon rail, and the <768px bottom tab bar so all three
 * stay in sync.
 */
export type NavItem = {
  href: string;
  label: string;
  icon: "dashboard" | "calendar" | "patients" | "availability" | "team";
};

export function navItems(role: UserRole, clinicRole?: ClinicRole): NavItem[] {
  const all: NavItem[] = [
    { href: "/dashboard", label: t.nav.dashboard, icon: "dashboard" },
    { href: "/appointments", label: t.nav.appointments, icon: "calendar" },
    { href: "/patients", label: t.nav.patients, icon: "patients" },
  ];
  const items: NavItem[] = role === "doctor"
    ? [...all, { href: "/availability", label: t.nav.availability, icon: "availability" }]
    : all;
  return clinicRole === "owner" ? [...items, { href: "/team", label: t.nav.clinicTeam, icon: "team" }] : items;
}

export function NavIcon({ name }: { name: NavItem["icon"] }) {
  const common = {
    width: 20,
    height: 20,
    viewBox: "0 0 20 20",
    fill: "none",
    "aria-hidden": true as const,
  };
  if (name === "dashboard") {
    return (
      <svg {...common}>
        <rect x="3" y="3" width="6" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
        <rect x="11" y="3" width="6" height="5" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
        <rect x="11" y="10" width="6" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
        <rect x="3" y="13" width="6" height="4" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    );
  }
  if (name === "calendar" || name === "availability") {
    return (
      <svg {...common}>
        <rect x="3" y="4.5" width="14" height="12.5" rx="2" stroke="currentColor" strokeWidth="1.5" />
        <path d="M3 8.5h14" stroke="currentColor" strokeWidth="1.5" />
        <path d="M7 2.5v3M13 2.5v3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (name === "team") {
    return (
      <svg {...common}>
        <circle cx="7" cy="7" r="2.4" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="14" cy="8" r="1.9" stroke="currentColor" strokeWidth="1.5" />
        <path d="M2.8 16.5c.4-2.5 2-3.8 4.2-3.8s3.8 1.3 4.2 3.8M11.5 13.4c2.8-.7 5.2.4 5.7 3.1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <circle cx="10" cy="6.5" r="3" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M4 17c.6-3 3-4.5 6-4.5s5.4 1.5 6 4.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
