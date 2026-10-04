import { Card, CardBody } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ArrivingTodayTable } from "./arriving-today-table";
import { NeedsConfirmationCard } from "./needs-confirmation-card";
import { QuickActions } from "./quick-actions";
import { TodaySchedule } from "./today-schedule";
import { faNum, longDate } from "@/lib/format";
import { getAppointmentOptions, getReceptionistDashboardData } from "@/lib/queries/dashboard";
import { t } from "@/lib/i18n";

function SummaryCard({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <Card className="p-5">
      <p className="text-meta text-muted">{label}</p>
      <p className="mt-2 text-[28px] font-semibold leading-tight text-ink nums">{value}</p>
      <p className="mt-1 text-meta text-faint">{detail}</p>
    </Card>
  );
}

export async function ReceptionistDashboard() {
  const loaded = await loadDashboard();
  if (!loaded) {
    return (
      <Card>
        <CardBody className="pt-5">
          <EmptyState
            title={t.dashboard.frontDesk}
            description={t.dashboard.dashboardLoadError}
          />
        </CardBody>
      </Card>
    );
  }

  const { data, options } = loaded;
  const checkedIn = data.today.filter((appointment) => appointment.checkedIn).length;

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-meta font-medium text-primary">{longDate(data.now)}</p>
          <h1 className="mt-1 text-h1 text-ink">{t.dashboard.frontDesk}</h1>
          <p className="mt-1 text-[15px] leading-7 text-muted">{t.dashboard.todaySummary}</p>
        </div>
      </header>

      <section aria-label={t.dashboard.today} className="grid gap-4 sm:grid-cols-3">
        <SummaryCard
          label={t.dashboard.todayCount}
          value={faNum(data.today.length)}
          detail={t.dashboard.arrivingToday}
        />
        <SummaryCard
          label={t.dashboard.pendingCount}
          value={faNum(data.pendingConfirmations.length)}
          detail={t.dashboard.needsConfirmation}
        />
        <SummaryCard
          label={t.dashboard.checkedInCount}
          value={faNum(checkedIn)}
          detail={t.actions.present}
        />
      </section>

      <div className="grid items-start gap-5 xl:grid-cols-3">
        <section className="space-y-5 xl:col-span-2" aria-label={t.dashboard.arrivingToday}>
          <ArrivingTodayTable appointments={data.today} options={options} now={data.now} />
        </section>
        <aside className="space-y-5">
          <NeedsConfirmationCard appointments={data.pendingConfirmations} />
          <TodaySchedule appointments={data.today} now={data.now} />
          <QuickActions options={options} />
        </aside>
      </div>
    </div>
  );
}

async function loadDashboard() {
  try {
    const [data, options] = await Promise.all([
      getReceptionistDashboardData(),
      getAppointmentOptions(),
    ]);
    return { data, options };
  } catch {
    return null;
  }
}
