import type { DentalToothType } from "@/lib/dental/numbering";
import { toothStatus, type ToothStatus } from "@/lib/dental/status";

const toothShapes: Record<DentalToothType, string> = {
  incisor: "M24 3 C21 11 15 14 13 24 L10 43 Q9 55 24 57 Q39 55 38 43 L35 24 C33 14 27 11 24 3Z",
  canine: "M24 2 C22 12 16 18 14 27 L10 43 Q10 53 20 56 L24 49 L28 56 Q38 53 38 43 L34 27 C32 18 26 12 24 2Z",
  premolar: "M17 3 C16 13 13 18 13 26 L10 42 Q9 54 18 56 L21 49 L24 55 L27 49 Q30 56 36 54 Q40 51 38 42 L35 26 C35 18 32 13 31 3 L27 17 L24 8 L21 17Z",
  molar: "M15 2 Q15 15 12 22 L8 39 Q7 52 16 55 L19 48 L23 56 L27 48 L32 55 Q41 52 40 39 L36 22 Q33 15 33 2 L29 17 L24 7 L19 17Z",
};

type ToothGlyphProps = {
  type: DentalToothType;
  status: ToothStatus;
  selected: boolean;
  flipped: boolean;
  rotation: number;
};

export function ToothGlyph({ type, status, selected, flipped, rotation }: ToothGlyphProps) {
  const visual = toothStatus[status].illustration;
  const shape = toothShapes[type];

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 48 60"
      className="h-[52px] w-[40px] overflow-visible drop-shadow-[0_2px_2px_rgba(26,43,50,0.12)] transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:scale-105"
      style={{ transform: `${flipped ? "scaleY(-1) " : ""}rotate(${rotation}deg)` }}
    >
      <path
        d={shape}
        fill={visual.fill}
        stroke={visual.stroke}
        strokeWidth="1.8"
        strokeDasharray={visual.strokeDasharray}
        strokeLinejoin="round"
      />
      {visual.marker === "caries" ? (
        <path d="M30 34c-4-2-8 1-7 5 1 3 5 4 8 1 2-2 1-5-1-6Z" fill="var(--color-tooth-caries)" stroke="white" strokeWidth="1.2" />
      ) : null}
      {visual.marker === "filled" ? (
        <path d="M16 39q8-3 16 0l1 7q-9 4-18 0Z" fill="var(--color-tooth-filled)" stroke="white" strokeWidth="1.2" />
      ) : null}
      {visual.marker === "crown" ? (
        <path d="M12 31q12-5 24 0l2 13q-14 8-28 0Z" fill="none" stroke="white" strokeWidth="1.7" opacity="0.9" />
      ) : null}
      {visual.marker === "missing" ? (
        <path d="m18 34 12 12m0-12L18 46" stroke="var(--color-tooth-missing)" strokeWidth="2.5" strokeLinecap="round" />
      ) : null}
      {visual.marker === "implant" ? (
        <g fill="none" stroke="var(--color-tooth-implant)" strokeWidth="2" strokeLinecap="round">
          <path d="M24 31v18m-5-12h10m-8 5h6m-5 5h4m-6 5 4 5 4-5" />
        </g>
      ) : null}
      {visual.marker === "planned" ? (
        <path d="m24 33 7 7-7 7-7-7Z" fill="none" stroke="var(--color-tooth-planned)" strokeWidth="2" />
      ) : null}
      {selected ? (
        <path d={shape} fill="none" stroke="var(--color-primary)" strokeWidth="3.2" strokeLinejoin="round" opacity="0.9" />
      ) : null}
    </svg>
  );
}
