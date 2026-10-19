import { NextResponse } from 'next/server';
import { getPublicAppointmentOptions } from '@/lib/public-assistant/catalog';
export const dynamic = 'force-dynamic';
export async function GET() {
  try { return NextResponse.json({ options: await getPublicAppointmentOptions() }, { headers: { 'Cache-Control': 'no-store' } }); }
  catch { return NextResponse.json({ error: 'دریافت فهرست مطب‌ها ممکن نشد.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } }); }
}
