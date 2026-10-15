import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { getPageUser } from "@/lib/auth/page-user";
import {
  AuthorizationError,
  requireClinicMembership,
} from "@/lib/auth/authorization";
import { operationRoles, listClinicOperations } from "@/lib/clinics/operations";
import { listClinicMembers } from "@/lib/tenancy/queries";
import { OperationsPanel } from "@/components/clinic-operations";
export const dynamic = "force-dynamic";
const labels: Record<string, string> = {
  branches: "شعبه‌ها",
  practitioners: "پزشکان",
  services: "خدمات",
  schedules: "برنامه و زمان آزاد",
};
export default async function OperationsPage({
  params,
}: {
  params: Promise<{ clinicId: string; section: string }>;
}) {
  const user = await getPageUser();
  if (!user) redirect("/login");
  const { clinicId, section } = await params;
  if (!labels[section]) notFound();
  let scope, data, members;
  try {
    scope = await requireClinicMembership(clinicId, operationRoles);
    data = await listClinicOperations(scope);
    members =
      ["owner", "manager", "doctor"].includes(scope.role)
        ? await listClinicMembers(scope)
        : [];
  } catch (error) {
    if (error instanceof AuthorizationError) redirect("/access-denied");
    throw new Error("Clinic operations unavailable");
  }
  return (
    <section className="wrap page-section">
      <Link href={`/workspace/clinics/${clinicId}`} className="text-link">
        بازگشت به فضای کلینیک
      </Link>
      <h1>{labels[section]}</h1>
      <nav aria-label="عملیات کلینیک">
        {Object.entries(labels).map(([key, label]) => (
          <Link
            key={key}
            className="button secondary"
            href={`/workspace/clinics/${clinicId}/${key}`}
          >
            {label}
          </Link>
        ))}
      </nav>
      <OperationsPanel
        clinicId={clinicId}
        role={scope.role}
        section={section}
        data={data}
        members={members}
      />
    </section>
  );
}
