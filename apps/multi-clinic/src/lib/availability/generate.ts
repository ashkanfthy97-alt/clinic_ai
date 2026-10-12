import "server-only";
import { and, eq, or, isNull, lt, gt, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import {
  clinicBranches,
  clinics,
  clinicPractitioners,
  clinicMemberships,
  users,
  practitionerBranches,
  services,
  serviceBranches,
  servicePractitioners,
  weeklySchedules,
  scheduleExceptions,
  appointments,
} from "@/db/schema";
import {
  assertClinicScope,
  type AuthorizedClinicScope,
} from "@/lib/auth/authorization";
import {
  operationRoles,
  listClinicOperations,
  OperationInputError,
} from "@/lib/clinics/operations";
import { isUuid } from "@/lib/http";
const minute = 60000,
  day = 86400000;
type Interval = { start: number; end: number };
const formatters = new Map<string, Intl.DateTimeFormat>();
const offsetCache = new Map<string, number[]>();
function localParts(instant: number, zone: string) {
  let f = formatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    formatters.set(zone, f);
  }
  const p = Object.fromEntries(
    f.formatToParts(instant).map((x) => [x.type, x.value]),
  );
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    wall: Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute),
  };
}
/** Convert branch wall time to UTC. Ambiguous/missing IANA wall times fail closed. */
export function wallTimeToUtc(
  date: string,
  minutes: number,
  zone: string,
): Date | null {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isInteger(minutes) ||
    minutes < 0 ||
    minutes > 2880
  )
    return null;
  const base = Date.parse(`${date}T00:00:00Z`);
  if (
    !Number.isFinite(base) ||
    new Date(base).toISOString().slice(0, 10) !== date
  )
    return null;
  const target = base + minutes * minute,
    key = `${zone}:${new Date(target).toISOString().slice(0, 10)}`;
  try {
    let offsets = offsetCache.get(key);
    if (!offsets) {
      const found = new Set<number>();
      const midnight = Date.parse(
        `${new Date(target).toISOString().slice(0, 10)}T00:00Z`,
      );
      for (let delta = -48; delta <= 72; delta += 6) {
        const sample = midnight + delta * 60 * minute;
        found.add(localParts(sample, zone).wall - sample);
      }
      offsets = [...found];
      if (offsetCache.size >= 512)
        offsetCache.delete(offsetCache.keys().next().value!);
      offsetCache.set(key, offsets);
    }
    const candidates = offsets
      .map((offset) => target - offset)
      .filter((value) => localParts(value, zone).wall === target);
    return candidates.length === 1 ? new Date(candidates[0]) : null;
  } catch {
    return null;
  }
}
function union(input: Interval[]): Interval[] {
  const out: Interval[] = [];
  for (const x of input.sort((a, b) => a.start - b.start)) {
    const prev = out[out.length - 1];
    if (prev && x.start <= prev.end) prev.end = Math.max(prev.end, x.end);
    else out.push({ ...x });
  }
  return out;
}
function subtract(input: Interval[], blocks: Interval[]): Interval[] {
  let result = input;
  for (const block of union(blocks)) {
    result = result.flatMap((x) =>
      block.end <= x.start || block.start >= x.end
        ? [x]
        : [
            { start: x.start, end: Math.min(x.end, block.start) },
            { start: Math.max(x.start, block.end), end: x.end },
          ].filter((x) => x.end > x.start),
    );
  }
  return result;
}
export type Slot = {
  branchId: string;
  practitionerId: string;
  serviceId: string;
  start: Date;
  end: Date;
};
export type SlotRequest = {
  branchId: string;
  practitionerId: string;
  serviceId: string;
  from: Date;
  through: Date;
  scope?: AuthorizedClinicScope;
  now?: Date;
  connection?: Pick<typeof db, "select">;
};
/** Discovery only: Task 4 must transactionally recheck all inputs before holding/booking. */
export async function generateBookableSlots(
  input: SlotRequest,
): Promise<Slot[]> {
  const { branchId, practitionerId, serviceId, scope } = input;
  const connection = input.connection ?? db;
  const from = input.from.getTime(),
    through = input.through.getTime(),
    now = (input.now ?? new Date()).getTime();
  if (
    ![branchId, practitionerId, serviceId].every(isUuid) ||
    ![from, through, now].every(Number.isFinite) ||
    through <= from ||
    through - from > 90 * day
  )
    throw new OperationInputError();
  if (scope) await assertClinicScope(scope, operationRoles);
  const [location] = await connection
    .select({ branch: clinicBranches, clinic: clinics })
    .from(clinicBranches)
    .innerJoin(clinics, eq(clinics.id, clinicBranches.clinicId))
    .where(
      and(
        eq(clinicBranches.id, branchId),
        eq(clinicBranches.active, true),
        eq(clinics.status, "active"),
      ),
    )
    .limit(1);
  if (
    !location ||
    (scope
      ? location.clinic.id !== scope.clinicId
      : !location.branch.isPublished ||
        location.clinic.profileStatus !== "published")
  )
    return [];
  const clinicId = location.clinic.id;
  if (scope?.role === "doctor") {
    const own = await listClinicOperations(scope);
    if (
      !own.practitioners.some((x) => x.id === practitionerId) ||
      !own.branches.some((x) => x.id === branchId)
    )
      return [];
  }
  const [p] = await connection
    .select()
    .from(clinicPractitioners)
    .where(
      and(
        eq(clinicPractitioners.clinicId, clinicId),
        eq(clinicPractitioners.id, practitionerId),
        eq(clinicPractitioners.active, true),
        eq(clinicPractitioners.credentialVerified, true),
      ),
    )
    .limit(1);
  const [s] = await connection
    .select()
    .from(services)
    .where(
      and(
        eq(services.clinicId, clinicId),
        eq(services.id, serviceId),
        eq(services.status, "published"),
      ),
    )
    .limit(1);
  if (!p || !s) return [];
  // An unlinked profile can be reviewed; linked staff must retain an enabled active doctor membership.
  if (p.userId) {
    const [member] = await connection
      .select({ id: clinicMemberships.id })
      .from(clinicMemberships)
      .innerJoin(users, eq(users.id, clinicMemberships.userId))
      .where(
        and(
          eq(clinicMemberships.clinicId, clinicId),
          eq(clinicMemberships.userId, p.userId),
          eq(clinicMemberships.active, true),
          eq(clinicMemberships.role, "doctor"),
          isNull(users.disabledAt),
        ),
      )
      .limit(1);
    if (!member) return [];
  }
  const [pb] = await connection
    .select()
    .from(practitionerBranches)
    .where(
      and(
        eq(practitionerBranches.clinicId, clinicId),
        eq(practitionerBranches.practitionerId, practitionerId),
        eq(practitionerBranches.branchId, branchId),
      ),
    )
    .limit(1);
  const [sb] = await connection
    .select()
    .from(serviceBranches)
    .where(
      and(
        eq(serviceBranches.clinicId, clinicId),
        eq(serviceBranches.serviceId, serviceId),
        eq(serviceBranches.branchId, branchId),
      ),
    )
    .limit(1);
  const [sp] = await connection
    .select()
    .from(servicePractitioners)
    .where(
      and(
        eq(servicePractitioners.clinicId, clinicId),
        eq(servicePractitioners.serviceId, serviceId),
        eq(servicePractitioners.practitionerId, practitionerId),
      ),
    )
    .limit(1);
  if (!pb || !sb || !sp) return [];
  const schedules = await connection
    .select()
    .from(weeklySchedules)
    .where(
      and(
        eq(weeklySchedules.clinicId, clinicId),
        eq(weeklySchedules.branchId, branchId),
        eq(weeklySchedules.active, true),
        or(
          isNull(weeklySchedules.practitionerId),
          eq(weeklySchedules.practitionerId, practitionerId),
        ),
      ),
    );
  const exceptions = await connection
    .select()
    .from(scheduleExceptions)
    .where(
      and(
        eq(scheduleExceptions.clinicId, clinicId),
        eq(scheduleExceptions.branchId, branchId),
        lt(scheduleExceptions.from, new Date(through)),
        gt(scheduleExceptions.through, new Date(from - 2 * day)),
        or(
          isNull(scheduleExceptions.practitionerId),
          eq(scheduleExceptions.practitionerId, practitionerId),
        ),
      ),
    );
  const branchHours: Interval[] = [],
    doctorHours: Interval[] = [],
    pauses: Interval[] = [];
  const zone = location.branch.timeZone;
  let first: number, last: number;
  try {
    first = Date.parse(`${localParts(from, zone).date}T00:00Z`) - 2 * day;
    last = Date.parse(`${localParts(through, zone).date}T00:00Z`);
  } catch {
    return [];
  }
  for (let date = first; date <= last; date += day) {
    const key = new Date(date).toISOString().slice(0, 10),
      weekday = new Date(date).getUTCDay();
    for (const row of schedules.filter((x) => x.weekday === weekday)) {
      const start = wallTimeToUtc(key, row.startMinute, zone),
        end = wallTimeToUtc(key, row.endMinute, zone);
      if (!start || !end || end <= start) continue;
      (row.practitionerId ? doctorHours : branchHours).push({
        start: start.getTime(),
        end: end.getTime(),
      });
      for (const b of row.breaks) {
        const bs = wallTimeToUtc(key, b.startMinute, zone),
          be = wallTimeToUtc(key, b.endMinute, zone);
        if (!bs || !be) return [];
        pauses.push({ start: bs.getTime(), end: be.getTime() });
      }
    }
  }
  const intersection: Interval[] = [];
  for (const b of union(branchHours))
    for (const p of union(doctorHours)) {
      const start = Math.max(b.start, p.start),
        end = Math.min(b.end, p.end);
      if (end > start) intersection.push({ start, end });
    }
  const available = subtract(union(intersection), [
    ...pauses,
    ...exceptions.map((e) => ({
      start: e.from.getTime(),
      end: e.through.getTime(),
    })),
  ]);
  const slots: Slot[] = [],
    duration = s.durationMinutes * minute,
    step = (s.durationMinutes + s.bufferMinutes) * minute;
  const earliest = Math.max(from, now + s.minimumNoticeMinutes * minute),
    latest = Math.min(through, now + s.maximumAdvanceDays * day);
  for (const interval of available)
    for (
      let start = interval.start;
      start + step <= interval.end;
      start += step
    ) {
      if (start < earliest || start + duration > latest) continue;
      // Even valid schedule endpoints may surround a DST fold/gap. Reject ambiguous
      // slot/buffer endpoints and any slot crossing an offset transition.
      let safe = true;
      for (const instant of [start, start + duration, start + step]) {
        const wall = localParts(instant, zone);
        const date = new Date(wall.wall).toISOString().slice(0, 10),
          minutes = (wall.wall - Date.parse(`${date}T00:00Z`)) / minute;
        if (wallTimeToUtc(date, minutes, zone)?.getTime() !== instant) {
          safe = false;
          break;
        }
      }
      if (
        !safe ||
        localParts(start + step, zone).wall - localParts(start, zone).wall !==
          step
      )
        continue;
      slots.push({
        branchId,
        practitionerId,
        serviceId,
        start: new Date(start),
        end: new Date(start + duration),
      });
    }
  const reserved = await connection
    .select({ startsAt: appointments.startsAt, endsAt: appointments.endsAt, bufferMinutes: services.bufferMinutes })
    .from(appointments)
    .innerJoin(services, eq(services.id, appointments.serviceId))
    .where(and(
      eq(appointments.clinicId, clinicId),
      eq(appointments.branchId, branchId),
      eq(appointments.practitionerId, practitionerId),
      lt(appointments.startsAt, new Date(through)),
      inArray(appointments.status, ["pending_confirmation", "confirmed", "arrived"]),
    ));
  return slots.filter((slot) => !reserved.some((appointment) =>
    appointment.startsAt.getTime() < slot.end.getTime() + s.bufferMinutes * minute &&
    appointment.endsAt.getTime() + appointment.bufferMinutes * minute > slot.start.getTime(),
  ));
}
