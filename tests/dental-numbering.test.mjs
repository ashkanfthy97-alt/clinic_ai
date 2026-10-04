import assert from "node:assert/strict";
import test from "node:test";

import {
  chartTeeth,
  toChartNumber,
  toFdiNumber,
} from "../src/lib/dental-numbering.ts";

test("maps all 32 visible tooth numbers to unique FDI records", () => {
  assert.equal(chartTeeth.length, 32);
  assert.deepEqual(
    chartTeeth.map(({ number }) => number).sort((a, b) => a - b),
    Array.from({ length: 32 }, (_, index) => index + 1),
  );
  assert.equal(new Set(chartTeeth.map(({ fdiNumber }) => fdiNumber)).size, 32);
});

test("orders visible numbers anatomically across the upper and lower arches", () => {
  const upper = chartTeeth.filter((tooth) => tooth.arch === "upper");
  const lower = chartTeeth.filter((tooth) => tooth.arch === "lower");

  assert.deepEqual(upper.map(({ number }) => number), Array.from({ length: 16 }, (_, index) => index + 1));
  assert.deepEqual(lower.map(({ number }) => number), Array.from({ length: 16 }, (_, index) => 32 - index));
  assert.deepEqual(upper.map(({ fdiNumber }) => fdiNumber), [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28]);
  assert.deepEqual(lower.map(({ fdiNumber }) => fdiNumber), [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38]);
});

test("converts between patient-facing numbers and FDI without accepting invalid teeth", () => {
  assert.equal(toFdiNumber(1), 18);
  assert.equal(toFdiNumber(8), 11);
  assert.equal(toFdiNumber(9), 21);
  assert.equal(toFdiNumber(16), 28);
  assert.equal(toFdiNumber(17), 38);
  assert.equal(toFdiNumber(24), 31);
  assert.equal(toFdiNumber(25), 41);
  assert.equal(toFdiNumber(32), 48);

  assert.equal(toChartNumber(18), 1);
  assert.equal(toChartNumber(41), 25);
  assert.equal(toChartNumber(48), 32);
  assert.equal(toFdiNumber(0), null);
  assert.equal(toFdiNumber(33), null);
  assert.equal(toChartNumber(19), null);
});
