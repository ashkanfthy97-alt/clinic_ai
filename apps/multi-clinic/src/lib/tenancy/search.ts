export function normalizePublicSearchQuery(input: string): string | null {
  if (Array.from(input).length > 120) return null;
  return input.replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[\s\u200c]+/gu, ' ').trim();
}
