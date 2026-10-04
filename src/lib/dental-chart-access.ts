import type { UserRole } from "@/lib/status";

export function canEditDentalChart(role: UserRole): boolean {
  return role === "doctor" || role === "receptionist";
}
