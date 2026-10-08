import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
export const DEVICE_COOKIE = "clinic_booking_device";
export const GRANT_COOKIE = "clinic_booking_grant";
export function bookingHash(value: string) {
 const secret = process.env.SESSION_SECRET;
 if (!secret || secret.length < 16) throw new Error("Booking secret unavailable");
 return createHmac("sha256",secret).update(value).digest("hex");
}
export async function getOrCreateBookingDevice(): Promise<string> {
 const store = await cookies();
 const value = store.get(DEVICE_COOKIE)?.value;
 if (value) {
  const [id,signature] = value.split(".");
  if (/^[a-f0-9]{48}$/.test(id??"") && /^[a-f0-9]{64}$/.test(signature??"") && timingSafeEqual(Buffer.from(signature),Buffer.from(bookingHash("device:"+id)))) return id;
 }
 const id = randomBytes(24).toString("hex");
 store.set(DEVICE_COOKIE,id+"."+bookingHash("device:"+id),{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",path:"/",maxAge:365*86400});
 return id;
}
export async function readBookingDevice(): Promise<string|null> {
 const value = (await cookies()).get(DEVICE_COOKIE)?.value;
 if (!value) return null;
 const [id,signature] = value.split(".");
 if (!/^[a-f0-9]{48}$/.test(id??"") || !/^[a-f0-9]{64}$/.test(signature??"")) return null;
 return timingSafeEqual(Buffer.from(signature),Buffer.from(bookingHash("device:"+id))) ? id : null;
}
