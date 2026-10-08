import BookingPage from "../page";

export default async function ClinicBookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ clinicSlug: string }>;
  searchParams: Promise<{ service?: string }>;
}) {
  const [{ clinicSlug }, query] = await Promise.all([params, searchParams]);
  return <BookingPage searchParams={Promise.resolve({ ...query, clinic: clinicSlug })} />;
}
