export type TimeRange = { startAt: Date; endAt: Date };

export type AvailableSlotsInput = {
  workWindows: TimeRange[];
  unavailable: TimeRange[];
  booked: TimeRange[];
  durationMinutes: number;
  now: Date;
};

export function findExactAvailableSlot(slots: TimeRange[], requestedStart: Date): TimeRange | undefined {
  return slots.find((slot) => slot.startAt.getTime() === requestedStart.getTime());
}

/** Split working windows into full, future slots after removing absences and bookings. */
export function generateAvailableSlots({
  workWindows,
  unavailable,
  booked,
  durationMinutes,
  now,
}: AvailableSlotsInput): TimeRange[] {
  if (!Number.isSafeInteger(durationMinutes) || durationMinutes <= 0) return [];
  const durationMs = durationMinutes * 60_000;
  const slots: TimeRange[] = [];

  for (const window of workWindows) {
    if (window.endAt <= window.startAt) continue;
    let segments: TimeRange[] = [{ startAt: window.startAt, endAt: window.endAt }];

    for (const absence of unavailable) {
      if (absence.endAt <= absence.startAt) continue;
      segments = segments.flatMap((segment) => {
        if (absence.startAt >= segment.endAt || absence.endAt <= segment.startAt) return [segment];
        const remaining: TimeRange[] = [];
        if (absence.startAt > segment.startAt) {
          remaining.push({ startAt: segment.startAt, endAt: absence.startAt });
        }
        if (absence.endAt < segment.endAt) {
          remaining.push({ startAt: absence.endAt, endAt: segment.endAt });
        }
        return remaining;
      });
    }

    for (const segment of segments) {
      for (let start = segment.startAt.getTime(); start + durationMs <= segment.endAt.getTime(); start += durationMs) {
        const startAt = new Date(start);
        const endAt = new Date(start + durationMs);
        if (startAt <= now) continue;
        if (booked.some((booking) => startAt < booking.endAt && endAt > booking.startAt)) continue;
        slots.push({ startAt, endAt });
      }
    }
  }

  return slots.sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
}
