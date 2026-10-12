import "server-only";
export interface SmsProvider {
  readonly configured: boolean;
  sendOtp(mobile: string, code: string): Promise<void>;
}
const developmentOutbox = new Map<string, string>();
function isMockAllowed() {
  return process.env.PATIENT_OTP_PROVIDER === "mock" && process.env.NODE_ENV !== "production";
}
export const smsProvider: SmsProvider = {
  get configured() { return isMockAllowed(); },
  async sendOtp(mobile, code) {
    if (!isMockAllowed()) throw new Error("SMS unavailable");
    developmentOutbox.set(mobile, code);
  },
};
export function readDevelopmentOtp(mobile: string): string {
  if (!isMockAllowed()) throw new Error("Development OTP unavailable");
  const code = developmentOutbox.get(mobile);
  if (!code) throw new Error("Development OTP unavailable");
  return code;
}
