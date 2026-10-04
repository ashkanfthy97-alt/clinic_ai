"use client";

import { useState } from "react";
import { AppointmentDialog } from "@/components/domain/appointment-dialog";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { t } from "@/lib/i18n";
import type { AppointmentOptions } from "@/lib/queries/dashboard";

export function QuickActions({ options }: { options: AppointmentOptions }) {
  const [bookingOpen, setBookingOpen] = useState(false);

  return (
    <Card>
      <CardHeader><CardTitle>{t.dashboard.quickActions}</CardTitle></CardHeader>
      <CardBody className="flex flex-wrap gap-3">
        <Button type="button" variant="secondary" onClick={() => setBookingOpen(true)}>
          <span aria-hidden className="text-lg leading-none">+</span>
          {t.actions.newAppointment}
        </Button>
        <ButtonLink href="#arriving-today" variant="secondary">
          {t.dashboard.arrivingToday}
        </ButtonLink>
        <ButtonLink href="#needs-confirmation" variant="secondary">
          {t.dashboard.needsConfirmation}
        </ButtonLink>
      </CardBody>
      <AppointmentDialog
        open={bookingOpen}
        onClose={() => setBookingOpen(false)}
        options={options}
      />
    </Card>
  );
}
