import { pool } from "@/db/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    // Pool acquisition is bounded separately; never read tenant/patient data.
    const probe = { text: "SELECT 1", query_timeout: 1_500 };
    await pool.query(probe);
    return Response.json({ status: "ready" }, { headers });
  } catch {
    // Database errors may contain connection details. Do not return or log them.
    return Response.json({ status: "unavailable" }, { status: 503, headers });
  }
}
