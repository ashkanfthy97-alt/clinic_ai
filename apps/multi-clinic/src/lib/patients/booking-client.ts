import type { PatientInsurance } from "@/lib/insurance";
import { normalizeIranianMobile } from "./phone-format";
export type BookingIntent = { clinicId: string; branchId: string; practitionerId: string; serviceId: string; start: string; insurance?: PatientInsurance; consentVersion: string };
type Fetcher = (input: string, init: RequestInit) => Promise<Response>;
function newKey() { return Array.from(crypto.getRandomValues(new Uint8Array(20)), (value) => value.toString(16).padStart(2, "0")).join(""); }

// Memory only: session cookies stay HttpOnly and patient input is never saved
// to local storage or a service-worker cache.
export class BookingClient {
  private mobile: string | null = null;
  private verifiedMobile: string | null = null;
  private verifiedPatientId: string | null = null;
  private intent = "";
  private key = "";
  constructor(private fetcher: Fetcher = fetch, private createKey: () => string = newKey) { const request = fetcher; this.fetcher = (input, init) => request(input, init); }
  changeMobile(raw: string) {
    const mobile = normalizeIranianMobile(raw);
    if (mobile !== this.mobile) { this.mobile = mobile; this.verifiedMobile = null; this.verifiedPatientId = null; this.intent = ""; this.key = ""; }
  }
  isVerified(raw: string) { const mobile = normalizeIranianMobile(raw); return Boolean(mobile && mobile === this.verifiedMobile && this.verifiedPatientId); }
  async restoreSession():Promise<string|null> {
    const response=await this.fetcher('/api/patient/session',{method:'GET',cache:'no-store'});
    if(!response.ok)return null;
    const {patient}=await response.json();
    const mobile=normalizeIranianMobile(patient?.mobile);
    if(!patient?.phoneVerified||!mobile||typeof patient.id!=='string')return null;
    this.changeMobile(mobile);this.verifiedMobile=mobile;this.verifiedPatientId=patient.id;return mobile;
  }
  async requestCode(raw: string) {
    this.changeMobile(raw);
    const response = await this.fetcher("/api/patient/otp/request", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mobile: raw, purpose: "booking" }), cache: "no-store" });
    if (!response.ok) throw new Error("ارسال کد فعلاً در دسترس نیست.");
    return response.json();
  }
  async book(input: BookingIntent, identity: { mobile: string; code: string }) {
    this.changeMobile(identity.mobile);
    if (!this.mobile) throw new Error("شماره همراه معتبر وارد کنید.");
    const mobile = this.mobile;
    const canonical = JSON.stringify([this.mobile, input.clinicId, input.branchId, input.practitionerId, input.serviceId, input.start, input.consentVersion, input.insurance ?? null]);
    if (canonical !== this.intent) { this.intent = canonical; this.key = this.createKey(); }
    const key = this.key;
    if (!this.isVerified(identity.mobile)) {
      if (!identity.code) throw new Error("کد یک‌بارمصرف را وارد کنید یا دوباره کد بگیرید.");
      const response = await this.fetcher("/api/patient/otp/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mobile: identity.mobile, code: identity.code, purpose: "booking" }), cache: "no-store" });
      if (!response.ok) throw new Error("کد معتبر نیست یا منقضی شده؛ دوباره کد بگیرید.");
      const verification = await response.json();
      if (typeof verification?.patient?.id !== "string") throw new Error("تأیید هویت کامل نشد؛ دوباره کد بگیرید.");
      if (this.mobile !== mobile) throw new Error("شماره همراه تغییر کرده است؛ برای شمارهٔ جدید کد بگیرید.");
      this.verifiedPatientId = verification.patient.id;
      this.verifiedMobile = mobile;
    }
    const response = await this.fetcher("/api/appointments", { method: "POST", headers: { "content-type": "application/json", "idempotency-key": key }, body: JSON.stringify({ ...input, expectedPatientId: this.verifiedPatientId }), cache: "no-store" });
    if (response.status === 401) { this.verifiedMobile = null; this.verifiedPatientId = null; throw new Error("نشست منقضی شده است؛ دوباره کد بگیرید."); }
    if (!response.ok) throw new Error(response.status === 409 ? "این زمان دیگر آزاد نیست یا سهمیهٔ روزانه استفاده شده است. انتخاب را بررسی کنید." : "ثبت انجام نشد؛ برای همین انتخاب دوباره تلاش کنید.");
    return response.json();
  }
}
