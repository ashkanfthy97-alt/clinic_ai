import type { Metadata } from "next";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { SearchInput } from "@/components/ui/search-input";
import { Cell, HeadCell, Row, Table } from "@/components/ui/table";
import { patientStatus } from "@/lib/status";
import { createPatientQueries } from "@/lib/queries/patients";
import { getSession } from "@/lib/session";
import { t } from "@/lib/i18n";
import { NewPatientDialog } from "./new-patient-dialog";

export const metadata: Metadata = { title: t.nav.patients };

export default async function PatientsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const [{ q }, session] = await Promise.all([searchParams, getSession()]);
  const query = q?.trim().slice(0, 100) ?? "";
  const patients = await createPatientQueries().search(query);

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-h1 text-ink">{t.patient.listTitle}</h1>
          <p className="mt-1 text-[15px] leading-7 text-muted">{t.patient.listDescription}</p>
        </div>
        {session?.role === "receptionist" ? <NewPatientDialog /> : null}
      </header>

      <Card>
        <CardBody className="pt-5">
          <form action="/patients" className="flex flex-col gap-3 sm:flex-row">
            <SearchInput
              name="q"
              defaultValue={query}
              placeholder={t.patient.searchPlaceholder}
              aria-label={t.actions.findPatient}
            />
            <button type="submit" className="h-11 shrink-0 rounded-[10px] border border-hairline bg-surface px-5 text-[15px] font-medium text-ink hover:bg-sunken focus-visible:outline-2 focus-visible:outline-primary">
              {t.actions.search}
            </button>
          </form>
        </CardBody>
        {patients.length === 0 ? (
          <CardBody className="pt-0">
            <EmptyState title={t.patient.noPatients} description={t.patient.noPatientsDescription} />
          </CardBody>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <Table>
                <thead>
                  <tr>
                    <HeadCell>{t.patient.fullName}</HeadCell>
                    <HeadCell>{t.patient.phone}</HeadCell>
                    <HeadCell>{t.patient.alert}</HeadCell>
                    <HeadCell>{t.appointment.status}</HeadCell>
                    <HeadCell><span className="sr-only">{t.patient.openProfile}</span></HeadCell>
                  </tr>
                </thead>
                <tbody>
                  {patients.map((patient) => (
                    <Row key={patient.id}>
                      <Cell>
                        <Link href={`/patients/${patient.id}`} className="font-medium text-ink underline-offset-4 hover:text-primary hover:underline">
                          {patient.firstName} {patient.lastName}
                        </Link>
                        <span className="latin ms-2 text-meta text-muted">{patient.code}</span>
                      </Cell>
                      <Cell><a href={`tel:${patient.phone.replace(/[^\d+]/g, "")}`} dir="ltr" className="latin text-muted hover:text-primary">{patient.phone}</a></Cell>
                      <Cell className="max-w-[360px]">
                        {patient.alerts ? <span className="block truncate text-[14px] text-danger">{patient.alerts}</span> : <span className="text-faint">—</span>}
                      </Cell>
                      <Cell><Badge variant={patientStatus[patient.status].badge}>{patientStatus[patient.status].label}</Badge></Cell>
                      <Cell><ButtonLink href={`/patients/${patient.id}`} variant="ghost" size="sm">{t.patient.openProfile}</ButtonLink></Cell>
                    </Row>
                  ))}
                </tbody>
              </Table>
            </div>
            <ul className="space-y-3 px-4 pb-5 md:hidden">
              {patients.map((patient) => (
                <li key={patient.id} className="rounded-xl border border-hairline p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link href={`/patients/${patient.id}`} className="font-medium text-ink hover:text-primary">{patient.firstName} {patient.lastName}</Link>
                      <span className="latin mt-1 block text-meta text-muted">{patient.code}</span>
                    </div>
                    <Badge variant={patientStatus[patient.status].badge}>{patientStatus[patient.status].label}</Badge>
                  </div>
                  <a href={`tel:${patient.phone.replace(/[^\d+]/g, "")}`} dir="ltr" className="latin mt-3 inline-block text-[14px] text-muted">{patient.phone}</a>
                  {patient.alerts ? <p className="mt-3 rounded-lg bg-danger-tint px-3 py-2 text-[13px] leading-6 text-danger">{patient.alerts}</p> : null}
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
    </div>
  );
}
