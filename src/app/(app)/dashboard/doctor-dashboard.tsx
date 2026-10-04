import { Card, CardBody } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { longDate } from "@/lib/format";
import { t } from "@/lib/i18n";
import { getDoctorDashboardData } from "@/lib/queries/dashboard";
import { AlertsCard } from "./alerts-card";
import { RecentTreatmentsCard } from "./recent-treatments-card";
import { ScheduleTimeline } from "./schedule-timeline";

export async function DoctorDashboard({ dentistId }: { dentistId: number }) {
  let data: Awaited<ReturnType<typeof getDoctorDashboardData>>;
  try {
    data = await getDoctorDashboardData(dentistId);
  } catch {
    return (
      <Card>
        <CardBody className="pt-5">
          <EmptyState
            title={t.dashboard.doctorDashboardTitle}
            description={t.dashboard.doctorDashboardLoadError}
          />
        </CardBody>
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <header>
        <p className="text-meta font-medium text-primary">{longDate(data.now)}</p>
        <h1 className="mt-1 text-h1 text-ink">{t.dashboard.doctorDashboardTitle}</h1>
        <p className="mt-1 text-[15px] leading-7 text-muted">{t.dashboard.doctorWelcome}</p>
      </header>

      <div className="grid items-start gap-5 xl:grid-cols-3">
        <section className="space-y-5 xl:col-span-2" aria-label={t.dashboard.doctorSchedule}>
          <ScheduleTimeline appointments={data.today} now={data.now} />
          <RecentTreatmentsCard treatments={data.recentTreatments} />
        </section>
        <aside className="space-y-5">
          <AlertsCard alerts={data.alerts} />
        </aside>
      </div>
    </div>
  );
}
