export type DentalArch = "upper" | "lower";
export type DentalToothType = "incisor" | "canine" | "premolar" | "molar";

export type ChartTooth = {
  /** Universal numbering shown to patients and staff: 1–32. */
  number: number;
  /** FDI notation persisted in tooth_records and treatment_records. */
  fdiNumber: number;
  arch: DentalArch;
  type: DentalToothType;
  /** Position across the visible arch, from the viewer's left to right. */
  position: number;
};

const upperFdiNumbers = [
  18, 17, 16, 15, 14, 13, 12, 11,
  21, 22, 23, 24, 25, 26, 27, 28,
] as const;

const lowerFdiNumbers = [
  48, 47, 46, 45, 44, 43, 42, 41,
  31, 32, 33, 34, 35, 36, 37, 38,
] as const;

const canineNumbers = new Set([6, 11, 22, 27]);
const premolarNumbers = new Set([4, 5, 12, 13, 20, 21, 28, 29]);
const molarNumbers = new Set([1, 2, 3, 14, 15, 16, 17, 18, 19, 30, 31, 32]);

function typeForUniversalNumber(number: number): DentalToothType {
  if (canineNumbers.has(number)) return "canine";
  if (premolarNumbers.has(number)) return "premolar";
  if (molarNumbers.has(number)) return "molar";
  return "incisor";
}

const upperTeeth: ChartTooth[] = upperFdiNumbers.map((fdiNumber, position) => {
  const number = position + 1;
  return { number, fdiNumber, arch: "upper", type: typeForUniversalNumber(number), position };
});

const lowerTeeth: ChartTooth[] = lowerFdiNumbers.map((fdiNumber, position) => {
  const number = 32 - position;
  return { number, fdiNumber, arch: "lower", type: typeForUniversalNumber(number), position };
});

/** Ordered in the same left-to-right order as the anatomical display. */
export const chartTeeth: readonly ChartTooth[] = [...upperTeeth, ...lowerTeeth];

const fdiByChartNumber = new Map(chartTeeth.map(({ number, fdiNumber }) => [number, fdiNumber]));
const chartNumberByFdi = new Map(chartTeeth.map(({ number, fdiNumber }) => [fdiNumber, number]));

export function toFdiNumber(chartNumber: number): number | null {
  return Number.isSafeInteger(chartNumber) ? fdiByChartNumber.get(chartNumber) ?? null : null;
}

export function toChartNumber(fdiNumber: number): number | null {
  return Number.isSafeInteger(fdiNumber) ? chartNumberByFdi.get(fdiNumber) ?? null : null;
}
