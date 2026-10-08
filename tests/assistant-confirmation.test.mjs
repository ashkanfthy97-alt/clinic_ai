import assert from "node:assert/strict";
import test from "node:test";

import { createAssistantConfirmationService } from "../src/lib/assistant/confirmations.ts";

function createMemoryRepository() {
  const rows = new Map();
  return {
    rows,
    async create(row) {
      rows.set(row.tokenHash, { ...row, consumedAt: null });
    },
    async consume(where, consumedAt) {
      const row = rows.get(where.tokenHash);
      if (!row || row.consumedAt || row.expiresAt <= where.now || row.clinicId !== where.clinicId || row.actorType !== where.actorType ||
        row.actorId !== where.actorId || row.patientAccountId !== where.patientAccountId || row.role !== where.role ||
        row.tool !== where.tool || row.payloadHash !== where.payloadHash) return false;
      row.consumedAt = consumedAt;
      return true;
    },
    async cancel(where, consumedAt) {
      const row = rows.get(where.tokenHash);
      if (!row || row.consumedAt || row.expiresAt <= where.now || row.clinicId !== where.clinicId || row.actorType !== where.actorType ||
        row.actorId !== where.actorId || row.patientAccountId !== where.patientAccountId || row.role !== where.role) return false;
      row.consumedAt = consumedAt;
      return true;
    },
  };
}

const staff = { kind: "staff", userId: 3, clinicId: 5, role: "receptionist" };
const proposal = { patientId: 42, changes: { notes: "ترمیم دندان ۱۱" } };

test("confirmation is bound to actor, role, tool, and canonical payload, and can be used once", async () => {
  const repository = createMemoryRepository();
  const service = createAssistantConfirmationService(repository);
  const created = await service.create(staff, "receptionist", "staff.updatePatientNote", proposal);
  const row = [...repository.rows.values()][0];
  assert.equal(JSON.stringify(row).includes("ترمیم دندان ۱۱"), false);
  assert.equal(await service.consume(staff, created.confirmationId, "staff.updatePatientNote", { changes: { notes: "ترمیم دندان ۱۱" }, patientId: 42 }), true);
  assert.equal(await service.consume(staff, created.confirmationId, "staff.updatePatientNote", proposal), false);
});

test("altered payloads, other actors, wrong roles, and wrong tools cannot consume approval", async () => {
  const repository = createMemoryRepository();
  const service = createAssistantConfirmationService(repository);
  const created = await service.create(staff, "receptionist", "staff.updatePatientNote", proposal);
  assert.equal(await service.consume(staff, created.confirmationId, "staff.updatePatientNote", { ...proposal, patientId: 43 }), false);
  assert.equal(await service.consume({ ...staff, userId: 4 }, created.confirmationId, "staff.updatePatientNote", proposal), false);
  assert.equal(await service.consume({ ...staff, clinicId: 6 }, created.confirmationId, "staff.updatePatientNote", proposal), false);
  assert.equal(await service.consume(staff, created.confirmationId, "staff.updateMedicalHistory", proposal), false);
  assert.equal(await service.consume(staff, created.confirmationId, "staff.updatePatientNote", proposal), true);
});

test("expired confirmation is rejected", async () => {
  let now = new Date("2026-10-05T10:00:00.000Z");
  const repository = createMemoryRepository();
  const service = createAssistantConfirmationService(repository, { now: () => now });
  const created = await service.create(staff, "receptionist", "staff.updatePatientNote", proposal);
  now = new Date(created.expiresAt.getTime() + 1);
  assert.equal(await service.consume(staff, created.confirmationId, "staff.updatePatientNote", proposal), false);
});

test("explicit cancellation invalidates the confirmation", async () => {
  const repository = createMemoryRepository();
  const service = createAssistantConfirmationService(repository);
  const created = await service.create(staff, "receptionist", "staff.updatePatientNote", proposal);
  assert.equal(await service.cancel(staff, created.confirmationId), true);
  assert.equal(await service.consume(staff, created.confirmationId, "staff.updatePatientNote", proposal), false);
});

test("simultaneous attempts consume a confirmation at most once", async () => {
  const repository = createMemoryRepository();
  const service = createAssistantConfirmationService(repository);
  const created = await service.create(staff, "receptionist", "staff.updatePatientNote", proposal);
  const results = await Promise.all([
    service.consume(staff, created.confirmationId, "staff.updatePatientNote", proposal),
    service.consume(staff, created.confirmationId, "staff.updatePatientNote", proposal),
  ]);
  assert.deepEqual(results.sort(), [false, true]);
});
