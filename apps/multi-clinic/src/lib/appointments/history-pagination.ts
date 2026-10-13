import "server-only";
import { isUuid } from "@/lib/http";
type Cursor = { timestamp: string; id: string };
export class HistoryPaginationError extends Error {}
export function historyPagination(params: URLSearchParams) {
  const limitText = params.get("limit") ?? "20", limit = Number(limitText);
  if (!/^\d{1,3}$/.test(limitText) || limit < 1 || limit > 100) throw new HistoryPaginationError();
  return { limit, appointmentsCursor: decode(params.get("appointmentsCursor")), requestsCursor: decode(params.get("requestsCursor")) };
}
function decode(value: string | null): Cursor | null {
  if (value === null) return null;
  if (!/^[A-Za-z0-9_-]{1,256}$/.test(value)) throw new HistoryPaginationError();
  try {
    const parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
    if (!Array.isArray(parsed) || parsed.length !== 2 || typeof parsed[0] !== "string" || typeof parsed[1] !== "string" || !isUuid(parsed[1])) throw new Error();
    const date = new Date(parsed[0]);
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(parsed[0]) || !Number.isFinite(date.getTime()) || date.toISOString() !== parsed[0].slice(0, 23) + "Z") throw new Error();
    return { timestamp: parsed[0], id: parsed[1] };
  } catch { throw new HistoryPaginationError(); }
}
export function historyPage<T extends { cursorTime: string; id: string }>(rows: T[], limit: number) {
  const page = rows.slice(0, limit), last = page.at(-1);
  const nextCursor = rows.length > limit && last ? Buffer.from(JSON.stringify([last.cursorTime, last.id])).toString("base64url") : null;
  const items = page.map(({ cursorTime, ...item }) => { void cursorTime; return item; });
  return { items, nextCursor };
}
