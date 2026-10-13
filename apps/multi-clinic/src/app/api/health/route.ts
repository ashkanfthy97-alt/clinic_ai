export function GET() {
  return Response.json({ status: "ok", service: "network-health" }, { headers: { "Cache-Control": "no-store" } });
}
