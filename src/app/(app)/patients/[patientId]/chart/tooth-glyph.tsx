import type { DentalToothType } from "@/lib/dental-numbering";
import { toothStatus, type ToothStatus } from "@/lib/status";
import styles from "./odontogram.module.css";

const toothShapes: Record<DentalToothType, string> = {
  incisor: "M24 3 C20 4 19 15 17 25 C16 29 12 32 12 37 L11 49 Q11 55 17 56 L31 56 Q37 55 37 49 L36 37 C36 32 32 29 31 25 C29 15 28 4 24 3Z",
  canine: "M25 2 C20 4 19 17 17 27 C16 31 12 34 12 40 L13 49 Q14 52 19 54 L24 58 L30 54 Q36 52 36 47 L35 39 C34 33 31 30 30 25 C28 16 29 4 25 2Z",
  premolar: "M17 4 C13 7 16 20 14 27 C12 32 9 35 10 43 L11 49 Q13 56 19 56 Q24 53 29 56 Q36 56 38 49 L38 41 C38 34 34 30 33 25 L32 6 Q30 2 28 7 L24 24 Q22 26 21 22 L20 7 Q19 3 17 4Z",
  molar: "M12 4 C8 6 12 20 11 27 C10 31 7 34 7 41 L8 49 Q9 55 16 56 Q20 54 24 56 Q29 54 33 56 Q40 55 41 49 L41 40 C41 33 37 30 36 25 L37 7 Q36 2 33 5 L28 24 Q27 27 26 23 L25 9 Q23 5 21 10 L19 24 Q18 27 17 23 L15 7 Q14 3 12 4Z",
};

const contours: Record<DentalToothType, string> = {
  incisor: "M16 35 Q24 31 32 35 M16 49 Q24 51 32 49 M22 12 L20 27",
  canine: "M16 37 Q24 31 31 37 M24 36 L24 50 M22 13 L20 28",
  premolar: "M14 36 Q19 32 24 38 Q29 32 34 36 M24 38 L24 48 M15 49 Q19 46 22 49 M27 49 Q31 46 34 49",
  molar: "M12 36 Q18 31 24 38 Q30 31 36 36 M24 38 L23 48 M13 47 Q18 43 23 48 Q29 43 36 47 M18 38 L17 44 M31 38 L30 44",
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
      className={styles.glyph}
      style={{ transform: `${flipped ? "scaleY(-1) " : ""}rotate(${rotation}deg)` }}
    >
      <path
        d={shape}
        fill={visual.fill}
        stroke={visual.stroke}
        strokeWidth="1.5"
        strokeDasharray={visual.strokeDasharray}
        strokeLinejoin="round"
      />
      {status !== "missing" ? <>
        <path d={shape} fill="none" stroke={visual.stroke} strokeWidth="4" opacity="0.08" />
        <path d={contours[type]} fill="none" stroke={visual.stroke} strokeWidth="1.1" strokeLinecap="round" opacity={status === "healthy" ? "0.85" : "0.35"}/>
        <path d="M14 39 Q13 43 15 47" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" opacity="0.7"/>
      </> : null}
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
      <g className={styles.selection} style={{opacity: selected ? 0.8 : 0}}>
        <path d={shape} fill="none" stroke="var(--color-primary)" strokeWidth="3.2" strokeLinejoin="round" opacity="0.9" />
      </g>
    </svg>
  );
}
