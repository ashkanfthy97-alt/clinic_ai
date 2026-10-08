/** Shared constants that must be importable from the Edge runtime
 *  (middleware) without pulling node:crypto into the bundle. */
export const SESSION_COOKIE = "clinic_session";
export const PATIENT_SESSION_COOKIE = "clinic_patient_session";
export const PLATFORM_SESSION_COOKIE = "clinic_platform_session";
