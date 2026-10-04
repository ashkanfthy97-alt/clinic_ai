import assert from "node:assert/strict";
import test from "node:test";

import { canEditDentalChart } from "../src/lib/dental-chart-access.ts";

test("doctors and receptionists can edit the shared dental chart", () => {
  assert.equal(canEditDentalChart("doctor"), true);
  assert.equal(canEditDentalChart("receptionist"), true);
});
