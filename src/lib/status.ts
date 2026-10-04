/**
 * Single source of truth for status → label / color mappings.
 * Design contract: DESIGN.md §2.4 (appointments), §2.5 (odontogram).
 * Code identifiers are English; labels are Persian (user-facing).
 * Components must never hardcode these strings.
 */

import type {
  appointmentStatusEnum,
  patientStatusEnum,
  toothStatusEnum,
  userRoleEnum,
} from "@/db/schema";

/* ---------------------------- Appointments -------------------------- */

export type AppointmentStatus = (typeof appointmentStatusEnum.enumValues)[number];

export const appointmentStatus: Record<
  AppointmentStatus,
  { label: string; badge: "neutral" | "success" | "danger"; dot: string }
> = {
  scheduled: { label: "زمان‌بندی‌شده", badge: "neutral", dot: "bg-faint" },
  confirmed: { label: "تأییدشده", badge: "success", dot: "bg-success" },
  completed: { label: "انجام‌شده", badge: "success", dot: "bg-success" },
  cancelled: { label: "لغوشده", badge: "neutral", dot: "bg-faint" },
  no_show: { label: "عدم حضور", badge: "danger", dot: "bg-danger" },
};

export const appointmentStatusValues = Object.keys(
  appointmentStatus,
) as AppointmentStatus[];

/* ------------------------------ Patients ---------------------------- */

export type PatientStatus = (typeof patientStatusEnum.enumValues)[number];

export const patientStatus: Record<
  PatientStatus,
  { label: string; badge: "success" | "neutral" }
> = {
  active: { label: "فعال", badge: "success" },
  inactive: { label: "غیرفعال", badge: "neutral" },
};

/* ---------------------------- Odontogram ---------------------------- */

export type ToothStatus = (typeof toothStatusEnum.enumValues)[number];
type ToothIllustration = {
  fill: string;
  stroke: string;
  strokeDasharray?: string;
  marker: "caries" | "filled" | "crown" | "missing" | "implant" | "planned" | null;
};

/**
 * Tailwind class fragments for each tooth state. Every state is distinct
 * by hue AND marker shape/icon (DESIGN.md §2.5) — color never carries
 * meaning alone.
 */
export const toothStatus: Record<
  ToothStatus,
  {
    label: string;
    /** cell button classes when in this state */
    cell: string;
    /** legend swatch classes */
    swatch: string;
    /** shape marker shown on the cell (text glyph for MVP) */
    marker: string | null;
    /** SVG presentation for the anatomical tooth shape. */
    illustration: ToothIllustration;
  }
> = {
  healthy: {
    label: "سالم",
    cell: "bg-surface border-hairline text-ink",
    swatch: "bg-surface border-hairline",
    marker: "✓",
    illustration: { fill: "var(--color-surface)", stroke: "var(--color-hairline)", marker: null },
  },
  caries: {
    label: "پوسیدگی",
    cell: "bg-tooth-caries border-tooth-caries text-white",
    swatch: "bg-tooth-caries border-tooth-caries",
    marker: "●",
    illustration: { fill: "var(--color-surface)", stroke: "var(--color-tooth-caries)", marker: "caries" },
  },
  filled: {
    label: "پرشدگی",
    cell: "bg-tooth-filled border-tooth-filled text-white",
    swatch: "bg-tooth-filled border-tooth-filled",
    marker: "▬",
    illustration: { fill: "var(--color-surface)", stroke: "var(--color-tooth-filled)", marker: "filled" },
  },
  crown: {
    label: "روکش",
    cell: "bg-tooth-crown border-tooth-crown text-white ring-2 ring-white/70 ring-inset",
    swatch: "bg-tooth-crown border-tooth-crown",
    marker: "◎",
    illustration: { fill: "var(--color-tooth-crown)", stroke: "var(--color-brass)", marker: "crown" },
  },
  missing: {
    label: "کشیده‌شده",
    cell: "bg-transparent border-dashed border-tooth-missing text-tooth-missing",
    swatch: "bg-transparent border-dashed border-tooth-missing",
    marker: "×",
    illustration: { fill: "var(--color-app)", stroke: "var(--color-tooth-missing)", strokeDasharray: "4 3", marker: "missing" },
  },
  implant: {
    label: "ایمپلنت",
    cell: "bg-tooth-implant border-tooth-implant text-white",
    swatch: "bg-tooth-implant border-tooth-implant",
    marker: "⌁",
    illustration: { fill: "var(--color-surface)", stroke: "var(--color-tooth-implant)", marker: "implant" },
  },
  planned_treatment: {
    label: "درمان برنامه‌ریزی‌شده",
    cell: "bg-transparent border-2 border-tooth-planned text-ink",
    swatch: "bg-transparent border-2 border-tooth-planned",
    marker: "◇",
    illustration: { fill: "var(--color-surface)", stroke: "var(--color-tooth-planned)", strokeDasharray: "3 2", marker: "planned" },
  },
};

export const toothStatusValues = Object.keys(toothStatus) as ToothStatus[];

/* ------------------------------- Roles ------------------------------ */

export type UserRole = (typeof userRoleEnum.enumValues)[number];

export const userRole: Record<UserRole, { label: string }> = {
  doctor: { label: "دندان‌پزشک" },
  receptionist: { label: "پذیرش" },
};
