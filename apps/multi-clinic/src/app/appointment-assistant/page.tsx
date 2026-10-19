import { getPublicAppointmentOptions } from '@/lib/public-assistant/catalog';
import PublicAppointmentAssistant from '@/components/public-appointment-assistant';
export const dynamic = 'force-dynamic';
export default async function AppointmentAssistantPage() {
  return <PublicAppointmentAssistant options={await getPublicAppointmentOptions()}/>;
}
