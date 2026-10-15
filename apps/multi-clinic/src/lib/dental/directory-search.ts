export function normalizeDirectorySearch(value: string): string {
  return value.replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[۰-۹]/g, char => String("۰۱۲۳۴۵۶۷۸۹".indexOf(char))).replace(/[٠-٩]/g, char => String("٠١٢٣٤٥٦٧٨٩".indexOf(char))).trim().toLowerCase();
}
export async function matchingDirectoryPage(read: (offset: number, limit: number) => Promise<{id: string; text: string}[]>, query: string, offset: number, limit: number): Promise<string[]> {
  const result: string[] = []; let matched = 0;
  for (let scanned = 0; ; scanned += 200) {
    const rows = await read(scanned, 200);
    for (const row of rows) if (normalizeDirectorySearch(row.text).includes(query)) {
      if (matched++ >= offset) result.push(row.id);
      if (result.length === limit) return result;
    }
    if (rows.length < 200) return result;
  }
}
