"use client";

import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { chartTeeth, type DentalArch } from "@/lib/dental-numbering";
import { faNum } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { getPatientDentalChart } from "@/lib/queries/patients";
import { toothStatus, toothStatusValues, type ToothStatus } from "@/lib/status";
import { ToothPanel } from "./tooth-panel";
import { ToothGlyph } from "./tooth-glyph";
import styles from "./odontogram.module.css";

type ChartData = Awaited<ReturnType<typeof getPatientDentalChart>>;
type Tooth = {
  number: number;
  fdiNumber: number;
  status: ToothStatus;
  note: string | null;
  updatedAt: Date | null;
};

export function Odontogram({
  patientId,
  data,
  canEdit,
}: {
  patientId: number;
  data: ChartData;
  canEdit: boolean;
}) {
  const [selected, setSelected] = useState<Tooth | null>(null);
  const saved = new Map(data.teeth.map((tooth) => [tooth.fdiNumber, tooth]));
  const allTeeth = chartTeeth.map(({ number, fdiNumber }) => {
    const tooth = saved.get(fdiNumber);
    return {
      number,
      fdiNumber,
      status: tooth?.status ?? "healthy",
      note: tooth?.note ?? null,
      updatedAt: tooth?.updatedAt ?? null,
    } satisfies Tooth;
  });
  const toothByFdi = new Map(allTeeth.map((tooth) => [tooth.fdiNumber, tooth]));
  const upperTeeth = chartTeeth
    .filter((tooth) => tooth.arch === "upper")
    .map((tooth) => toothByFdi.get(tooth.fdiNumber)!);
  const lowerTeeth = chartTeeth
    .filter((tooth) => tooth.arch === "lower")
    .map((tooth) => toothByFdi.get(tooth.fdiNumber)!);
  const counts = allTeeth.reduce<Record<ToothStatus, number>>((result, tooth) => {
    result[tooth.status] += 1;
    return result;
  }, { healthy: 0, caries: 0, filled: 0, crown: 0, missing: 0, implant: 0, planned_treatment: 0 });
  const latestTreatmentByTooth = new Map(
    data.latestTreatments.map((treatment) => [treatment.toothRef, treatment]),
  );

  return (
    <>
      <Card className="min-w-0 overflow-hidden">
        <CardHeader className="flex-wrap">
          <div>
            <CardTitle>{t.patient.dentalChart}</CardTitle>
            <p className="mt-1 text-meta text-muted">{t.chart.description}</p>
          </div>
          {!canEdit ? <Badge variant="neutral">{t.chart.readOnly}</Badge> : null}
        </CardHeader>
        <CardBody>
          <section aria-label={t.chart.legendTitle} className="mb-5 border-b border-hairline pb-4">
            <h3 className="mb-3 text-meta font-medium text-muted">{t.chart.legendTitle}</h3>
            <ul className="flex flex-wrap gap-x-4 gap-y-2">
              {toothStatusValues.map((status) => (
                <li key={status} className="inline-flex items-center gap-2 text-meta text-ink">
                  <span aria-hidden className={`inline-flex size-5 items-center justify-center rounded-full border text-[11px] ${toothStatus[status].swatch}`}>
                    {toothStatus[status].marker}
                  </span>
                  {toothStatus[status].label}
                  <span className="nums text-faint">({faNum(counts[status])})</span>
                </li>
              ))}
            </ul>
          </section>

          <div className="space-y-3">
            <DentalArch
              arch="upper"
              teeth={upperTeeth}
              selectedFdi={selected?.fdiNumber ?? null}
              onSelect={setSelected}
            />
            <div className="flex items-center gap-3 px-2" aria-hidden="true">
              <span className="h-px flex-1 bg-hairline" />
              <span className="text-meta text-faint">{t.chart.biteLine}</span>
              <span className="h-px flex-1 bg-hairline" />
            </div>
            <DentalArch
              arch="lower"
              teeth={lowerTeeth}
              selectedFdi={selected?.fdiNumber ?? null}
              onSelect={setSelected}
            />
          </div>
        </CardBody>
      </Card>

      <ToothPanel
        key={selected?.fdiNumber ?? "closed"}
        patientId={patientId}
        tooth={selected}
        treatment={selected ? latestTreatmentByTooth.get(selected.fdiNumber) ?? null : null}
        readOnly={!canEdit}
        onClose={() => setSelected(null)}
      />
    </>
  );
}

function DentalArch({
  arch,
  teeth,
  selectedFdi,
  onSelect,
}: {
  arch: DentalArch;
  teeth: Tooth[];
  selectedFdi: number | null;
  onSelect: (tooth: Tooth) => void;
}) {
  const isUpper = arch === "upper";
  const title = isUpper ? t.chart.upperJaw : t.chart.lowerJaw;

  return (
    <section aria-label={title} className="min-w-0">
      <header className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-2">
        <h3 className="text-meta font-semibold text-ink">{title}</h3>
        <span className="text-meta text-muted">{t.chart.orientationNote}</span>
      </header>
      <div dir="ltr" className={styles.archScroll}>
        <div className={styles.arch}>
          <svg aria-hidden="true" viewBox="0 0 800 132" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full">
            <path
              d={isUpper ? "M28 17 Q400 128 772 17" : "M28 115 Q400 4 772 115"}
              fill="none"
              stroke="var(--color-primary-tint)"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d={isUpper ? "M28 17 Q400 128 772 17" : "M28 115 Q400 4 772 115"}
              fill="none"
              stroke="var(--color-primary)"
              strokeWidth="0.75"
              strokeLinecap="round"
              opacity="0.24"
            />
          </svg>
          {teeth.map((tooth) => {
            const metadata = chartTeeth.find((item) => item.fdiNumber === tooth.fdiNumber)!;
            const curve = Math.sin((metadata.position / 15) * Math.PI) * 38;
            const top = isUpper ? curve : 38 - curve;
            const rotation = (metadata.position - 7.5) * 1.25;
            const selected = selectedFdi === tooth.fdiNumber;

            return (
              <button
                key={tooth.fdiNumber}
                type="button"
                aria-label={`${t.chart.tooth} ${faNum(tooth.number)}: ${toothStatus[tooth.status].label}`}
                aria-pressed={selected}
                title={`${t.chart.tooth} ${faNum(tooth.number)} — ${toothStatus[tooth.status].label}`}
                onClick={() => onSelect(tooth)}
                style={{ left: `${3.125 + (metadata.position / 15) * 93.75}%`, top: `${top}px` }}
                className={styles.tooth}
              >
                <ToothGlyph
                  type={metadata.type}
                  status={tooth.status}
                  selected={selected}
                  flipped={!isUpper}
                  rotation={rotation}
                />
                <span dir="ltr" className={`nums ${styles.number}`}>
                  {faNum(tooth.number)}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
