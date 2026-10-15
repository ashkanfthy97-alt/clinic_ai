import Image from "next/image";
import { listPlatformReviews } from "@/lib/platform/profiles";
import { redirect } from "next/navigation";
import { getPageUser } from "@/lib/auth/page-user";
import { listPendingApplications } from "@/lib/platform/applications";
import { ApiForm } from "@/components/api-form";
import {
  listPractitionerReviews,
  listBranchReviews,
} from "@/lib/clinics/operations";

export const dynamic = "force-dynamic";

export default async function PlatformWorkspacePage() {
  const user = await getPageUser();
  if (!user) redirect("/login");
  if (user.platformRole !== "platform_admin") redirect("/access-denied");
  if (!user.mfaVerified) redirect("/workspace/platform/security");
  const reviews = await listPlatformReviews();
  const applications = await listPendingApplications();
  const practitioners = await listPractitionerReviews();
  const branches = await listBranchReviews();
  return (
    <section className="wrap page-section">
      <p className="eyebrow">مدیریت پلتفرم</p>
      <h1>بررسی درخواست‌های کلینیک</h1>
      <p>
        {user.displayName}، فقط درخواست‌های در انتظار بررسی در این فهرست هستند.
      </p>
      {applications.length ? (
        <div className="card-grid">
          {applications.map((application) => (
            <article className="entry-card" key={application.id}>
              <p className="eyebrow">{application.treatmentCategory}</p>
              <h2>{application.clinicName}</h2>
              <p className="preserve-lines">{application.description}</p>
              <dl>
                <dt>نام قانونی (خصوصی)</dt>
                <dd>{application.legalName || "ثبت نشده"}</dd>
                <dt>زمان ثبت</dt>
                <dd>{application.createdAt.toLocaleDateString("fa-IR")}</dd>
                <dt>مسئول درخواست</dt>
                <dd>{application.contactName}</dd>
                <dt>ایمیل حساب مسئول</dt>
                <dd dir="ltr">{application.contactEmail}</dd>
                <dt>نشانی عمومی پیشنهادی</dt>
                <dd>{application.publicAddress || "ثبت نشده"}</dd>
              </dl>
              {application.applicantUserId && <p>شماره نظام پزشکی اعلام‌شده: <strong>{application.medicalLicenseNumber}</strong>؛ مشخصات حرفه‌ای پزشک را پیش از تأیید بررسی کنید.</p>}
              <div className="card-grid">{application.images.map(image => <figure key={image.id}><Image unoptimized src={`/api/platform/clinic-applications/${application.id}/media/${image.id}`} alt={image.alt} width={240} height={160} /><figcaption>{image.alt}</figcaption></figure>)}</div>
              <p className="quiet">{application.applicantUserId ? "تأیید، مطب را به حساب همین پزشک متصل می‌کند. انتشار معرفی و تصاویر بررسی جداگانه دارد." : "درخواست قدیمی: تأیید، دعوت مدیریت بدون دسترسی بالینی می‌سازد."}</p>
              <ApiForm
                endpoint={`/api/platform/clinic-applications/${application.id}/review`}
                submitLabel={application.applicantUserId ? "تأیید مطب پزشک" : "تأیید درخواست قدیمی"}
                fixedValues={{ decision: "approve" }}
                successMessage={application.applicantUserId ? "مطب به حساب پزشک متصل شد." : "درخواست تأیید شد. کد دعوت را به مسئول درخواست بدهید."}
                refresh={Boolean(application.applicantUserId)}
                fields={[
                  {
                    name: "slug",
                    label:
                      "شناسه عمومی یکتا (حروف کوچک انگلیسی، عدد و خط تیره)",
                    required: true,
                    maxLength: 80,
                    direction: "ltr",
                    value: application.requestedSlug ?? "",
                  },
                ]}
              />
              <ApiForm
                endpoint={`/api/platform/clinic-applications/${application.id}/review`}
                submitLabel="رد درخواست"
                fixedValues={{ decision: "reject" }}
                successMessage="درخواست رد شد."
                refresh
                fields={[
                  {
                    name: "reason",
                    label: "دلیل رد (فقط برای متقاضی)",
                    required: true,
                    maxLength: 1000,
                    type: "textarea",
                  },
                ]}
              />
              <ApiForm
                endpoint={`/api/platform/clinic-applications/${application.id}/review`}
                submitLabel="درخواست اصلاح"
                fixedValues={{ decision: "request_changes" }}
                successMessage="اصلاح درخواست شد."
                refresh
                fields={[
                  {
                    name: "reason",
                    label: "اصلاحات لازم (فقط برای متقاضی)",
                    required: true,
                    maxLength: 1000,
                    type: "textarea",
                  },
                ]}
              />
            </article>
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <h2>درخواستی در انتظار بررسی نیست</h2>
          <p>درخواست‌های تازه اینجا نمایش داده می‌شوند.</p>
        </div>
      )}
      <h2>بازبینی پروفایل‌ها</h2>
      <div className="card-grid">
        {reviews.profiles.map((profile) => (
          <article className="entry-card" key={profile.id}>
            <h3>{profile.name}</h3>
            <p>{profile.description}</p>
            {profile.branch && (
              <p>
                شعبه مورد بازبینی: {profile.branch.name} · {profile.branch.city}{" "}
                · {profile.branch.address}
              </p>
            )}
            <dl>
              <dt>نشانی</dt>
              <dd>{profile.publicAddress}</dd>
              <dt>تلفن عمومی</dt>
              <dd dir="ltr">{profile.publicPhone}</dd>
              <dt>زبان‌ها</dt>
              <dd>{profile.languages.join("، ")}</dd>
              <dt>امکانات</dt>
              <dd>{profile.amenities.join("، ")}</dd>
            </dl>
            {profile.faq.map((item, i) => (
              <p key={i}>
                {item.question} · {item.answer}
              </p>
            ))}
            <ApiForm
              endpoint={`/api/platform/clinics/${profile.id}/profile-review`}
              submitLabel="تأیید و انتشار پروفایل"
              fixedValues={{ decision: "publish" }}
              refresh
              fields={[
                {
                  name: "verifiedAttributes",
                  label: "فقط مشخصه‌های واقعاً بررسی‌شده را انتخاب کنید",
                  type: "checkboxes",
                  options: [
                    { value: "name", label: "نام عمومی" },
                    { value: "treatmentCategory", label: "حوزه خدمات" },
                    { value: "publicPhone", label: "تلفن عمومی" },
                    { value: "publicAddress", label: "نشانی عمومی" },
                    { value: "languages", label: "زبان‌ها" },
                    { value: "amenities", label: "امکانات" },
                  ],
                },
              ]}
            />
            <ApiForm
              endpoint={`/api/platform/clinics/${profile.id}/profile-review`}
              submitLabel="درخواست اصلاح پروفایل"
              fixedValues={{ decision: "request_changes" }}
              refresh
              fields={[
                {
                  name: "reason",
                  label: "دلیل و اصلاحات لازم",
                  type: "textarea",
                  required: true,
                  maxLength: 1000,
                },
              ]}
            />
          </article>
        ))}
      </div>
      {!reviews.profiles.length && <p>پروفایلی در انتظار بازبینی نیست.</p>}
      <h2>بازبینی تصویرها</h2>
      <div className="card-grid">
        {reviews.media.map((media) => (
          <article className="entry-card" key={media.id}>
            <h3>{media.name}</h3>
            <Image
              unoptimized
              width={400}
              height={300}
              className="media-preview"
              src={`/api/clinics/${media.clinicId}/media/${media.id}/preview?review=true`}
              alt={media.alt}
            />
            <ApiForm
              endpoint={`/api/platform/clinics/${media.clinicId}/media-review`}
              submitLabel="تأیید تصویر"
              fixedValues={{ mediaId: media.id, decision: "approve" }}
              refresh
            />
            <ApiForm
              endpoint={`/api/platform/clinics/${media.clinicId}/media-review`}
              submitLabel="رد تصویر"
              fixedValues={{ mediaId: media.id, decision: "reject" }}
              refresh
              fields={[
                {
                  name: "reason",
                  label: "دلیل رد تصویر",
                  required: true,
                  type: "textarea",
                  maxLength: 1000,
                },
              ]}
            />
          </article>
        ))}
      </div>
      {!reviews.media.length && <p>تصویری در انتظار بازبینی نیست.</p>}
      <h2>بازبینی تغییرات شعبه‌ها</h2>
      <p>انتشار را فقط پس از بررسی مشخصات همین شعبه تأیید کنید.</p>
      <div className="card-grid">
        {branches.map((b) => (
          <article className="entry-card" key={b.id}>
            <h3>{b.name}</h3>
            <p>
              {b.buildingName} · {b.city} · {b.address}
            </p>
            <p dir="ltr">
              {b.timeZone} · {b.phone}
            </p>
            <p>{b.accessibility.join("، ")}</p>
            <ApiForm
              endpoint={`/api/platform/clinics/${b.clinicId}/branches/${b.id}/review`}
              submitLabel="تأیید و انتشار همین شعبه"
              fixedValues={{ expectedFingerprint: b.reviewFingerprint }}
              refresh
            />
          </article>
        ))}
      </div>
      <h2>بازبینی مدرک پزشکان</h2>
      <p>
        فقط پس از بررسی واقعی هویت و مدرک، تأیید را ثبت کنید. هر ویرایش پزشک
        تأیید را برمی‌دارد و باید دوباره بازبینی شود.
      </p>
      <div className="card-grid">
        {practitioners.map((p) => (
          <article className="entry-card" key={p.id}>
            <h3>{p.displayName}</h3>
            <p>
              {p.specialty} ·{" "}
              {p.credentialVerified ? "مدرک بررسی شده" : "نیازمند بررسی"}
            </p>
            <ApiForm
              endpoint={`/api/platform/clinics/${p.clinicId}/practitioners/${p.id}/review`}
              submitLabel={
                p.credentialVerified
                  ? "برداشتن تأیید مدرک"
                  : "تأیید مدرک پس از بررسی"
              }
              fixedValues={{
                verified: String(!p.credentialVerified),
                expectedIdentityFingerprint: p.identityFingerprint,
              }}
              refresh
            />
          </article>
        ))}
      </div>
      <h2>دعوت‌های مالک قابل لغو</h2>
      <div className="card-grid">
        {reviews.invites.map((invite) => (
          <article className="entry-card" key={invite.id}>
            <p dir="ltr">{invite.email}</p>
            <ApiForm
              endpoint={`/api/platform/staff-invitations/${invite.id}/revoke`}
              submitLabel="لغو دعوت مالک"
              refresh
            />
          </article>
        ))}
      </div>
      <ApiForm
        endpoint="/api/auth/logout"
        submitLabel="خروج از حساب"
        redirectTo="/login"
      />
    </section>
  );
}
