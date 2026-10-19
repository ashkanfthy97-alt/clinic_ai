import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./operations-fixture.mjs";
test("Tehran slots intersect hours, exclude breaks, closures, leave and buffer; gates fail closed", async (t) => {
  // The HTTP preview uses the current clock; keep it aligned with the dated slot fixture.
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-10-18T19:30:00Z") });
  const f = await fixture();
  const ops = await import("../src/lib/clinics/operations.ts");
  const { generateBookableSlots, wallTimeToUtc } =
    await import("../src/lib/availability/generate.ts");
  try {
    const p = await ops.savePractitioner(f.owner.scope, {
      userId: f.doctor.id,
      displayName: "پزشک",
      specialty: "عمومی",
      branchIds: [f.branchA],
      active: true,
    });
    const s = await ops.saveService(f.owner.scope, {
      name: "ویزیت",
      durationMinutes: 30,
      bufferMinutes: 15,
      minimumNoticeMinutes: 60,
      branchIds: [f.branchA],
      practitionerIds: [p.id],
      bookingPolicy: "رزرو",
      cancellationPolicy: "۲۴ ساعت",
      status: "published",
    });
    const from = new Date("2026-10-18T20:30:00Z"),
      through = new Date("2026-10-19T02:30:00Z"),
      now = new Date("2026-10-18T19:30:00Z");
    await ops.saveWeeklySchedule(f.owner.scope, {
      branchId: f.branchA,
      weekday: 0,
      startMinute: 1320,
      endMinute: 1620,
      breaks: [{ startMinute: 1440, endMinute: 1470 }],
    });
    await ops.saveWeeklySchedule(f.owner.scope, {
      branchId: f.branchA,
      practitionerId: p.id,
      weekday: 0,
      startMinute: 1350,
      endMinute: 1620,
    });
    const input = {
      branchId: f.branchA,
      practitionerId: p.id,
      serviceId: s.id,
      from,
      through,
      now,
    };
    assert.deepEqual(await generateBookableSlots(input), []); // credential gate
    await f.d.query(
      "UPDATE clinic_practitioners SET credential_verified=true WHERE id=$1",
      [p.id],
    );
    let slots = await generateBookableSlots(input);
    assert.deepEqual(
      slots.map((x) => x.start.toISOString()),
      [
        "2026-10-18T21:00:00.000Z",
        "2026-10-18T21:45:00.000Z",
        "2026-10-18T22:30:00.000Z",
      ],
    );
    assert.equal(slots[0].end.toISOString(), "2026-10-18T21:30:00.000Z");
    const preview = await f.send("availability", {
      branchId: f.branchA,
      practitionerId: p.id,
      serviceId: s.id,
      localDate: "2026-10-19",
    });
    assert.equal(preview.status, 200);
    assert.equal(
      (await preview.json()).result[0].start,
      "2026-10-18T21:00:00.000Z",
    );
    const local = await ops.saveWeeklySchedule(f.owner.scope, {
      branchId: f.branchA,
      practitionerId: p.id,
      weekday: 1,
      startTime: "22:00",
      endTime: "03:00",
      breakStart: "00:00",
      breakEnd: "00:30",
    });
    assert.deepEqual(local.breaks, [{ startMinute: 1440, endMinute: 1470 }]);
    const localException = await ops.saveScheduleException(f.owner.scope, {
      branchId: f.branchA,
      practitionerId: p.id,
      kind: "block",
      localFrom: "2026-10-20T00:00",
      localThrough: "2026-10-20T00:30",
      reason: "برنامه محلی",
    });
    assert.equal(localException.from.toISOString(), "2026-10-19T20:30:00.000Z");
    await ops.saveScheduleException(f.owner.scope, {
      branchId: f.branchA,
      practitionerId: p.id,
      kind: "leave",
      from: "2026-10-18T21:45:00Z",
      through: "2026-10-18T22:30:00Z",
      reason: "مرخصی",
    });
    slots = await generateBookableSlots(input);
    assert.deepEqual(
      slots.map((x) => x.start.toISOString()),
      ["2026-10-18T21:00:00.000Z", "2026-10-18T22:30:00.000Z"],
    );
    await ops.saveScheduleException(f.owner.scope, {
      branchId: f.branchA,
      kind: "closed",
      from: "2026-10-18T22:30:00Z",
      through: "2026-10-19T00:00:00Z",
      reason: "تعطیلی",
    });
    assert.equal((await generateBookableSlots(input)).length, 1);
    assert.equal(
      (
        await generateBookableSlots({
          ...input,
          now: new Date("2026-10-18T21:00:00Z"),
        })
      ).length,
      0,
    );
    for (const [table, field, value] of [
      ["clinic_practitioners", "active", "false"],
      ["services", "status", "'archived'"],
      ["clinic_branches", "is_published", "false"],
      ["clinics", "profile_status", "'draft'"],
    ]) {
      await f.d.query(`UPDATE ${table} SET ${field}=${value} WHERE id=$1`, [
        table === "clinic_practitioners"
          ? p.id
          : table === "services"
            ? s.id
            : table === "clinic_branches"
              ? f.branchA
              : f.a,
      ]);
      assert.deepEqual(await generateBookableSlots(input), []);
      await f.d.query(
        `UPDATE ${table} SET ${field}=${field === "active" || field === "is_published" ? "true" : "'published'"} WHERE id=$1`,
        [
          table === "clinic_practitioners"
            ? p.id
            : table === "services"
              ? s.id
              : table === "clinic_branches"
                ? f.branchA
                : f.a,
        ],
      );
    }
    assert.deepEqual(
      await generateBookableSlots({ ...input, branchId: f.branchB }),
      [],
    );
    assert.equal(
      wallTimeToUtc("2026-10-19", 0, "Asia/Tehran").toISOString(),
      "2026-10-18T20:30:00.000Z",
    );
    assert.equal(wallTimeToUtc("2024-03-10", 150, "America/New_York"), null);
    assert.equal(wallTimeToUtc("2024-11-03", 90, "America/New_York"), null);
    await assert.rejects(() =>
      generateBookableSlots({
        ...input,
        through: new Date("2027-10-18T00:00Z"),
      }),
    );
    await f.d.query(
      "UPDATE clinic_branches SET time_zone='America/New_York' WHERE id=$1",
      [f.branchA],
    );
    await f.d.query(
      "UPDATE weekly_schedules SET active=false WHERE clinic_id=$1",
      [f.a],
    );
    await ops.saveWeeklySchedule(f.owner.scope, {
      branchId: f.branchA,
      weekday: 0,
      startMinute: 0,
      endMinute: 240,
    });
    await ops.saveWeeklySchedule(f.owner.scope, {
      branchId: f.branchA,
      practitionerId: p.id,
      weekday: 0,
      startMinute: 0,
      endMinute: 240,
    });
    await f.d.query(
      "UPDATE services SET buffer_minutes=0,minimum_notice_minutes=0 WHERE id=$1",
      [s.id],
    );
    const dst = await generateBookableSlots({
      ...input,
      from: new Date("2026-11-01T04:00Z"),
      through: new Date("2026-11-01T10:00Z"),
      now: new Date("2026-11-01T03:00Z"),
    });
    assert.deepEqual(
      dst.map((x) => x.start.toISOString()),
      [
        "2026-11-01T04:00:00.000Z",
        "2026-11-01T07:00:00.000Z",
        "2026-11-01T07:30:00.000Z",
        "2026-11-01T08:00:00.000Z",
        "2026-11-01T08:30:00.000Z",
      ],
    );
  } finally {
    await f.d.close();
  }
});
