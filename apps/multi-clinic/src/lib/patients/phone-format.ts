export type E164Mobile = string & { readonly __e164: unique symbol };
export function normalizeIranianMobile(raw: unknown): E164Mobile | null {
  if (typeof raw !== "string" || raw.length > 64) return null;
  let value = raw.trim().replace(/[\s()\-‐‑–—]/g, "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  if (value.startsWith("0098")) value = "+98" + value.slice(4);
  if (value.startsWith("0")) value = "+98" + value.slice(1);
  if (/^98\d+$/.test(value)) value = "+" + value;
  return /^\+989\d{9}$/.test(value) ? value as E164Mobile : null;
}
