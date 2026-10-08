import { notFound, redirect } from "next/navigation";
import { PlatformSupportSnapshot } from "@/components/app/platform-support-snapshot";
import { getPlatformAdminSession, getPlatformSupportSnapshot } from "@/lib/platform-admin";

export default async function PlatformSupportPage({ params, searchParams }: {
  params: Promise<{ clinicId: string }>; searchParams: Promise<{ grant?: string }>;
}) {
  const session = await getPlatformAdminSession();
  if (!session) redirect("/platform/login");
  const [{ clinicId }, query] = await Promise.all([params, searchParams]);
  const clinicNumber = Number(clinicId); const grantId = Number(query.grant);
  if (!Number.isSafeInteger(clinicNumber) || !Number.isSafeInteger(grantId) || clinicNumber < 1 || grantId < 1) notFound();
  const summary = await getPlatformSupportSnapshot(session, clinicNumber, grantId);
  if (!summary) notFound();
  return <div className="mx-auto max-w-2xl"><PlatformSupportSnapshot grantId={grantId} {...summary} /></div>;
}
