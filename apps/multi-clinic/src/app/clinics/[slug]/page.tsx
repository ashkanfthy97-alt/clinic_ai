import { notFound } from "next/navigation";
import { getPublicClinic } from "@/lib/tenancy/public";

export const dynamic = "force-dynamic";

export default async function ClinicPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const clinic = await getPublicClinic(slug);
  if (!clinic) notFound();
  return <section className="wrap page-section narrow"><p className="eyebrow">{clinic.treatmentCategory}</p><h1>{clinic.name}</h1>
    <article className="entry-card"><h2>درباره کلینیک</h2><p className="preserve-lines">{clinic.description || "معرفی کلینیک هنوز تکمیل نشده است."}</p>
      <dl>{clinic.publicAddress && <><dt>نشانی عمومی</dt><dd>{clinic.publicAddress}</dd></>}
        {clinic.publicPhone && <><dt>تلفن عمومی</dt><dd dir="ltr">{clinic.publicPhone}</dd></>}</dl>
    </article><p className="quiet">این صفحه اطلاعات عمومی را نمایش می‌دهد. نوبت‌گیری آنلاین در این نسخه فعال نیست.</p>
  </section>;
}
