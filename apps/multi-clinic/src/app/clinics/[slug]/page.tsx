import Image from "next/image";
import { listPublicMedia } from "@/lib/platform/profiles";
import { notFound } from "next/navigation";
import { getPublicClinic } from "@/lib/tenancy/public";
import { getPublicBookingCatalog } from "@/lib/tenancy/public";
import { BookingFlow } from "@/components/booking-flow";
import { AssistantPanel } from "@/components/assistant-panel";

export const dynamic = "force-dynamic";

export default async function ClinicPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const clinic = await getPublicClinic(slug);
  if (!clinic) notFound();
  const media = await listPublicMedia(clinic.id);
  const booking = await getPublicBookingCatalog(clinic.id);
  return (
    <section className="wrap page-section narrow">
      <p className="eyebrow">{clinic.treatmentCategory}</p>
      <h1>{clinic.name}</h1>
      {clinic.verifiedAttributes.includes("name") && <p>نام عمومی تأییدشده</p>}
      <article className="entry-card">
        <h2>درباره کلینیک</h2>
        <p className="preserve-lines">
          {clinic.description || "معرفی کلینیک هنوز تکمیل نشده است."}
        </p>
        <dl>
          {clinic.publicAddress && (
            <>
              <dt>نشانی عمومی</dt>
              <dd>{clinic.publicAddress}</dd>
            </>
          )}
          {clinic.publicPhone && (
            <>
              <dt>تلفن عمومی</dt>
              <dd dir="ltr">{clinic.publicPhone}</dd>
            </>
          )}
        </dl>
        {clinic.languages.length > 0 && (
          <p>
            زبان‌ها: {clinic.languages.join("، ")}
            {clinic.verifiedAttributes.includes("languages")
              ? " · تأییدشده"
              : " · طبق معرفی کلینیک"}
          </p>
        )}
        {clinic.amenities.length > 0 && (
          <p>
            امکانات: {clinic.amenities.join("، ")}
            {clinic.verifiedAttributes.includes("amenities")
              ? " · تأییدشده"
              : " · طبق معرفی کلینیک"}
          </p>
        )}
        {clinic.faq.length > 0 && (
          <>
            <h2>پرسش‌های رایج</h2>
            {clinic.faq.map((item, i) => (
              <details key={i}>
                <summary>{item.question}</summary>
                <p>{item.answer}</p>
              </details>
            ))}
          </>
        )}
      </article>
      {media.length > 0 && (
        <article className="entry-card">
          <h2>تصویرهای کلینیک</h2>
          {media.map((item) => (
            <Image
              key={item.id}
              unoptimized
              width={600}
              height={400}
              className="media-preview"
              src={`/api/clinics/${clinic.id}/media/${item.id}`}
              alt={item.decorative ? "" : item.alt}
            />
          ))}
        </article>
      )}
      <BookingFlow clinicId={clinic.id} branches={booking.branches} combinations={booking.combinations} />
      <AssistantPanel clinicId={clinic.id} role="patient" />
    </section>
  );
}
