export type ToothStatus = "healthy" | "caries" | "filled" | "crown" | "missing" | "implant" | "planned_treatment";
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
