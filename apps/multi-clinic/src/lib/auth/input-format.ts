export function latinDigits(value: string): string {
  return value.replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-0x6f0)).replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-0x660));
}
// Permit copy/paste formatting, never broaden the actual accepted credential.
export function normalizeMfaCode(value: string): string {
  return latinDigits(value).replace(/[\s\u200e\u200f\u200b-]/g,'').toLowerCase();
}
