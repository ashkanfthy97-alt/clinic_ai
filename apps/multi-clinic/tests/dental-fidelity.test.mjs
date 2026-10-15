import test from "node:test";
import assert from "node:assert/strict";
import { chartTeeth, toChartNumber, toFdiNumber } from "../src/lib/dental/numbering.ts";
import { normalizeDentalChart } from "../src/lib/dental/chart-model.ts";
import { clinicWeekRange, toClinicDateTimeLocal } from "../src/lib/dental/time.ts";
test("weekly dental calendar starts at Saturday Tehran midnight, including morning appointments", () => {
  const range = clinicWeekRange(new Date("2026-10-13T12:00:00Z"));
  assert.equal(toClinicDateTimeLocal(range.start), "2026-10-10T00:00");
  assert.equal(toClinicDateTimeLocal(range.end), "2026-10-17T00:00");
});

test("original 32-tooth universal numbering and FDI remain reversible", () => {
  assert.equal(chartTeeth.length, 32);
  assert.equal(toFdiNumber(1), 18);
  assert.equal(toFdiNumber(32), 48);
  for (const tooth of chartTeeth) assert.equal(toChartNumber(toFdiNumber(tooth.number)), tooth.number);
});
test("legacy surface data and original per-tooth notes/planned treatment coexist", () => {
  const chart = normalizeDentalChart({ teeth: [{ tooth: 18, surface: "mesial", condition: "restoration" }], records: [{ fdiNumber: 18, status: "planned_treatment", note: "پیگیری", updatedAt: "2026-10-13T00:00:00.000Z" }] });
  assert.equal(chart.teeth[0].condition, "restoration");
  assert.equal(chart.records[0].status, "planned_treatment");
  assert.equal(normalizeDentalChart({ teeth: [] }).records.length, 0);
});
test("invalid tooth, state, duplicate record and excessive note are rejected", () => {
  const record = { fdiNumber: 18, status: "healthy", note: null, updatedAt: "2026-10-13T00:00:00.000Z" };
  for (const records of [[{ ...record, fdiNumber: 19 }], [{ ...record, status: "unknown" }], [record, record], [{ ...record, note: "a".repeat(2001) }]]) assert.throws(() => normalizeDentalChart({ teeth: [], records }));
});
