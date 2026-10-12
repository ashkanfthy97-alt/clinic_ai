import "server-only";

export type LocalBookingDemoOtp = { phone: string; code: string };

/** A fixed OTP for one synthetic phone number, available only in explicitly enabled development. */
export function localBookingDemoOtp(env: NodeJS.ProcessEnv = process.env): LocalBookingDemoOtp | null {
  if (env.NODE_ENV !== "development" || env.LOCAL_BOOKING_DEMO_OTP !== "true") return null;
  return { phone: "09120000000", code: "000000" };
}
