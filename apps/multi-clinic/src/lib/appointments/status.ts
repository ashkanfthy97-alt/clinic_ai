export const appointmentLabels: Record<string, string> = {
  pending_confirmation: "در انتظار تأیید کلینیک", confirmed: "تأییدشده", arrived: "ثبت حضور", completed: "انجام‌شده",
  cancelled_by_patient: "لغوشده توسط بیمار", cancelled_by_clinic: "لغوشده توسط کلینیک", no_show: "عدم مراجعه", expired: "منقضی‌شده",
};
export const staffAppointmentTransitions: Record<string, readonly string[]> = {
  pending_confirmation: ["confirmed", "cancelled_by_clinic"],
  confirmed: ["arrived", "no_show", "cancelled_by_clinic"],
  arrived: ["completed", "cancelled_by_clinic"],
  completed: [], cancelled_by_patient: [], cancelled_by_clinic: [], no_show: [], expired: [],
};
export function allowedStaffAppointmentActions(status: string, role: string) {
  return (staffAppointmentTransitions[status] ?? []).filter((target) => target !== "completed" || role === "doctor");
}
export const clinicCancellationReasons = {
  clinic_unavailable: "کلینیک امکان پذیرش ندارد", patient_request: "درخواست بیمار", scheduling_error: "اصلاح هماهنگی", other_operational: "دلیل عملیاتی دیگر",
} as const;
