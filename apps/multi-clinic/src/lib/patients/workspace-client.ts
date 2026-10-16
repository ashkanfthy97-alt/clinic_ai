import type { PatientInsurance } from "@/lib/insurance";
export type PatientAppointment = { insurance?: PatientInsurance | null; id: string; clinicId: string; referenceCode: string; startsAt: string; endsAt: string; status: string; canCancel: boolean; clinicName: string; branchName: string; practitionerName: string; serviceName: string; timeZone: string };
export type PatientRequest = { insurance?: PatientInsurance | null; id: string; status: string; preferredTimes: string[]; createdAt: string; clinicName: string; branchName: string; proposedStartsAt: string | null; proposedPractitionerId: string | null; serviceId: string | null; proposalFingerprint: string | null };
export type PatientNote = { id: string; specialty: string; revisions: Array<{ revision: number; body: string; createdAt: string }> };
export type PatientCursors = { appointmentsCursor: string | null; requestsCursor: string | null };
export type PatientWorkspaceSnapshot = PatientCursors & { authorized: boolean; phoneVerified?: boolean; appointments: PatientAppointment[]; requests: PatientRequest[]; records: PatientNote[]; nextAppointmentsCursor: string | null; nextRequestsCursor: string | null };
export function emptyPatientWorkspace(): PatientWorkspaceSnapshot { return { authorized: false, appointments: [], requests: [], records: [], appointmentsCursor: null, requestsCursor: null, nextAppointmentsCursor: null, nextRequestsCursor: null }; }
type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;
export class PatientWorkspaceClient {
  snapshot = emptyPatientWorkspace();
  private revision = 0;
  constructor(private fetcher: Fetcher = fetch, private changed: (snapshot: PatientWorkspaceSnapshot) => void = () => {}) { const request = fetcher; this.fetcher = (input, init) => request(input, init); }
  cancelReads() { this.revision++; }
  private clear() { this.cancelReads(); this.snapshot = emptyPatientWorkspace(); this.changed(this.snapshot); }
  async load(cursors: PatientCursors = { appointmentsCursor: null, requestsCursor: null }) {
    const revision = ++this.revision, params = new URLSearchParams();
    if (cursors.appointmentsCursor) params.set("appointmentsCursor", cursors.appointmentsCursor);
    if (cursors.requestsCursor) params.set("requestsCursor", cursors.requestsCursor);
    const response = await this.fetcher(`/api/appointments?${params}`, { cache: "no-store" });
    if (revision !== this.revision) return false;
    if (response.status === 401 || response.status === 403) { this.clear(); return false; }
    if (!response.ok) throw new Error("دریافت نوبت‌ها انجام نشد. دوباره تلاش کنید.");
    const data = await response.json();
    if (revision !== this.revision) return false;
    const clinicIds = [...new Set((data.appointments as PatientAppointment[]).map((item) => item.clinicId))];
    const records = (await Promise.all(clinicIds.map(async (clinicId) => {
      const result = await this.fetcher(`/api/patient/clinical/notes?clinicId=${encodeURIComponent(clinicId)}`, { cache: "no-store" });
      if (!result.ok) return [];
      return (await result.json()).notes as PatientNote[];
    }))).flat();
    if (revision !== this.revision) return false;
    this.snapshot = { authorized: true, phoneVerified: data.phoneVerified ?? true, appointments: data.appointments, requests: data.requests, records, ...cursors, nextAppointmentsCursor: data.pagination.appointments.nextCursor, nextRequestsCursor: data.pagination.requests.nextCursor };
    this.changed(this.snapshot); return true;
  }
  async requestCode(mobile: string) {
    const response = await this.fetcher("/api/patient/otp/request", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mobile, purpose: "login" }), cache: "no-store" });
    if (!response.ok) throw new Error("ارسال کد فعلاً در دسترس نیست.");
    return response.json();
  }
  async verify(mobile: string, code: string) {
    const response = await this.fetcher("/api/patient/otp/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mobile, code, purpose: "login" }), cache: "no-store" });
    if (!response.ok) throw new Error("کد معتبر نیست یا منقضی شده است؛ دوباره کد بگیرید.");
    if (!(await this.load())) throw new Error("نشست معتبر نیست؛ دوباره وارد شوید.");
  }
  async logout() {
    this.cancelReads();
    const response = await this.fetcher("/api/patient/logout", { method: "POST", headers: { "content-type": "application/json" }, body: "{}", cache: "no-store" });
    if (!response.ok) throw new Error("خروج انجام نشد؛ دوباره تلاش کنید.");
    this.clear();
  }
}
