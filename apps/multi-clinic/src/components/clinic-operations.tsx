import { ApiForm, type FormField } from "@/components/api-form";
import { AvailabilityPreview } from "@/components/availability-preview";
import type { ClinicMembershipRole } from "@/db/schema";
import type { listClinicOperations } from "@/lib/clinics/operations";
type Data = Awaited<ReturnType<typeof listClinicOperations>>;
type Member = {
  userId: string;
  displayName: string;
  role: ClinicMembershipRole;
  active: boolean;
};
const yesNo = [
  { value: "true", label: "فعال" },
  { value: "false", label: "غیرفعال" },
];
const field = (name: string, label: string, value?: string): FormField => ({
  name,
  label,
  value,
  required: true,
  maxLength: 2000,
});
const choices = (
  name: string,
  label: string,
  options: { value: string; label: string }[],
  multiple = false,
  value?: string,
  required = true,
): FormField => ({
  name,
  label,
  type: multiple ? "checkboxes" : "select",
  options,
  required,
  value,
});
const clock = (minutes: number) =>
  `${String(Math.floor((minutes % 1440) / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
const weekdays = [
  "یکشنبه",
  "دوشنبه",
  "سه‌شنبه",
  "چهارشنبه",
  "پنجشنبه",
  "جمعه",
  "شنبه",
];
const statuses = [
  { value: "draft", label: "پیش‌نویس" },
  { value: "published", label: "منتشرشده" },
  { value: "paused", label: "متوقف" },
  { value: "archived", label: "بایگانی" },
];
export function OperationsPanel({
  clinicId,
  role,
  section,
  data,
  members,
}: {
  clinicId: string;
  role: ClinicMembershipRole;
  section: string;
  data: Data;
  members: Member[];
}) {
  const manage = role === "owner" || role === "manager";
  const scheduleManage = manage || role === "doctor";
  const branchOptions = data.branches.map((x) => ({
    value: x.id,
    label: x.name,
    timeZone: x.timeZone,
  }));
  const practitionerOptions = data.practitioners.map((x) => ({
    value: x.id,
    label: x.displayName,
  }));
  const endpoint = (resource: string) =>
    `/api/clinics/${clinicId}/operations/${resource}`;
  if (section === "branches")
    return (
      <>
        <p>
          منطقه زمانی و ساعت محلی هر شعبه مبنای برنامه است. انتشار عمومی از
          بررسی پروفایل پیروی می‌کند.
        </p>
        {!data.branches.length && (
          <p className="empty-state">
            هنوز شعبه‌ای ثبت نشده است. اطلاعات شعبه اولیه را در پروفایل تکمیل
            کنید.
          </p>
        )}
        <div className="card-grid">
          {data.branches.map((b) => (
            <article className="entry-card" key={b.id}>
              <h2>{b.name}</h2>
              <p>
                {b.city} · {b.address}
              </p>
              <p>
                {b.active ? "فعال" : "غیرفعال"} ·{" "}
                {b.isPublished ? "نمایش عمومی" : "خصوصی"}
                {b.reviewRequired ? " · نیازمند بازبینی تغییرات" : ""}
              </p>
              <p dir="ltr">{b.timeZone}</p>
              {manage && (
                <ApiForm
                  endpoint={endpoint("branches")}
                  submitLabel="ذخیره شعبه"
                  refresh
                  fixedValues={{ id: b.id }}
                  fields={[
                    field("name", "نام شعبه", b.name),
                    {
                      name: "buildingName",
                      label: "نام ساختمان",
                      value: b.buildingName ?? "",
                      includeEmpty: true,
                      maxLength: 160,
                    },
                    field("city", "شهر", b.city),
                    field("address", "نشانی", b.address),
                    {
                      name: "phone",
                      label: "تلفن",
                      value: b.phone ?? "",
                      direction: "ltr",
                    },
                    field("timeZone", "منطقه زمانی", b.timeZone),
                    {
                      name: "accessibility",
                      label: "امکانات دسترس‌پذیری (با ویرگول جدا کنید)",
                      value: b.accessibility.join(","),
                    },
                    choices("active", "وضعیت", yesNo, false, String(b.active)),
                  ]}
                />
              )}
            </article>
          ))}
        </div>
        {manage && (
          <article className="entry-card">
            <h2>شعبه تازه</h2>
            <ApiForm
              endpoint={endpoint("branches")}
              submitLabel="افزودن شعبه"
              refresh
              fields={[
                field("name", "نام شعبه"),
                {
                  name: "buildingName",
                  label: "نام ساختمان",
                  includeEmpty: true,
                  maxLength: 160,
                },
                field("city", "شهر"),
                field("address", "نشانی"),
                { name: "phone", label: "تلفن", direction: "ltr" },
                field("timeZone", "منطقه زمانی", "Asia/Tehran"),
              ]}
            />
          </article>
        )}
      </>
    );
  if (section === "practitioners") {
    const forms = (p?: Data["practitioners"][number]): FormField[] => [
      field("displayName", "نام پزشک", p?.displayName),
      field("specialty", "تخصص", p?.specialty),
      {
        name: "biography",
        label: "معرفی",
        type: "textarea",
        value: p?.biography ?? "",
      },
      {
        name: "languages",
        label: "زبان‌ها (با ویرگول جدا کنید)",
        value: p?.languages.join(",") ?? "",
      },
      {
        name: "userId",
        label: "حساب پزشک",
        type: "select",
        value: p?.userId ?? "",
        options: [
          { value: "", label: "هنوز به حساب پیوند ندارد" },
          ...members
            .filter((x) => x.role === "doctor" && x.active)
            .map((x) => ({ value: x.userId, label: x.displayName })),
        ],
      },
      choices(
        "branchIds",
        "شعبه‌ها",
        branchOptions,
        true,
        p
          ? data.branchAssignments
              .filter((x) => x.practitionerId === p.id)
              .map((x) => x.branchId)
              .join(",")
          : undefined,
      ),
      choices("active", "وضعیت", yesNo, false, String(p?.active ?? true)),
    ];
    return (
      <>
        <p>نشان بررسی مدرک فقط پس از بازبینی مدیر پلتفرم ثبت می‌شود.</p>
        {!data.practitioners.length && (
          <p className="empty-state">هنوز پزشکی ثبت نشده است.</p>
        )}
        <div className="card-grid">
          {data.practitioners.map((p) => (
            <article className="entry-card" key={p.id}>
              <h2>{p.displayName}</h2>
              <p>
                {p.specialty} · {p.active ? "فعال" : "غیرفعال"} ·{" "}
                {p.credentialVerified ? "مدرک بررسی شده" : "نیازمند بررسی مدرک"}
              </p>
              {manage && (
                <ApiForm
                  endpoint={endpoint("practitioners")}
                  submitLabel="ذخیره پزشک"
                  refresh
                  fixedValues={{ id: p.id }}
                  fields={forms(p)}
                />
              )}
            </article>
          ))}
        </div>
        {manage && !!data.branches.length && (
          <article className="entry-card">
            <h2>پزشک تازه</h2>
            <ApiForm
              endpoint={endpoint("practitioners")}
              submitLabel="افزودن پزشک"
              refresh
              fields={forms()}
            />
          </article>
        )}
      </>
    );
  }
  if (section === "services") {
    const forms = (s?: Data["services"][number]): FormField[] => [
      field("name", "نام خدمت", s?.name),
      field("category", "دسته خدمت", s?.category ?? "عمومی"),
      {
        name: "description",
        label: "توضیح",
        type: "textarea",
        value: s?.description ?? "",
      },
      {
        ...field(
          "durationMinutes",
          "مدت خدمت (دقیقه)",
          String(s?.durationMinutes ?? 30),
        ),
        type: "number",
      },
      {
        name: "priceAmount",
        label: "قیمت اطلاع‌رسانی (خالی: استعلام قیمت)",
        type: "number",
        value: s?.priceAmount?.toString() ?? "",
      },
      field("currency", "واحد پول", s?.currency ?? "IRR"),
      {
        ...field(
          "minimumNoticeMinutes",
          "حداقل پیش‌آگاهی (دقیقه)",
          String(s?.minimumNoticeMinutes ?? 60),
        ),
        type: "number",
      },
      {
        ...field(
          "bufferMinutes",
          "فاصله میان نوبت‌ها (دقیقه)",
          String(s?.bufferMinutes ?? 0),
        ),
        type: "number",
      },
      {
        ...field(
          "maximumAdvanceDays",
          "حداکثر فاصله رزرو (روز؛ ۱ تا ۹۰)",
          String(s?.maximumAdvanceDays ?? 90),
        ),
        type: "number",
      },
      field("bookingPolicy", "قاعده رزرو", s?.bookingPolicy),
      field("cancellationPolicy", "قاعده لغو یا تغییر", s?.cancellationPolicy),
      { ...field("patientCancellationHours", "مهلت لغو خودکار بیمار (ساعت؛ ۰ تا ۷۲۰)", String(s?.patientCancellationHours ?? 24)), type: "number" },
      choices("confirmationMode", "تأیید نوبت", [{ value: "manual", label: "نیازمند تأیید کلینیک" }, { value: "immediate", label: "تأیید خودکار هنگام رزرو" }], false, s?.confirmationMode ?? "manual"),
      choices(
        "branchIds",
        "شعبه‌های مجاز",
        branchOptions,
        true,
        s
          ? data.serviceLocations
              .filter((x) => x.serviceId === s.id)
              .map((x) => x.branchId)
              .join(",")
          : undefined,
      ),
      choices(
        "practitionerIds",
        "پزشکان مجاز",
        practitionerOptions,
        true,
        s
          ? data.serviceAssignments
              .filter((x) => x.serviceId === s.id)
              .map((x) => x.practitionerId)
              .join(",")
          : undefined,
      ),
      choices("status", "وضعیت خدمت", statuses, false, s?.status ?? "draft"),
    ];
    return (
      <>
        <p>قیمت فقط برای اطلاع‌رسانی است؛ پرداخت دریافت نمی‌شود.</p>
        {!data.services.length && (
          <p className="empty-state">هنوز خدمتی ثبت نشده است.</p>
        )}
        <div className="card-grid">
          {data.services.map((s) => (
            <article className="entry-card" key={s.id}>
              <h2>{s.name}</h2>
              <p>
                {s.durationMinutes} دقیقه ·{" "}
                {s.priceAmount === null
                  ? "استعلام قیمت"
                  : `${s.priceAmount.toLocaleString("fa-IR")} ${s.currency}`}{" "}
                · {statuses.find((x) => x.value === s.status)?.label}
              </p>
              <p>{s.bookingPolicy}</p>
              <p>{s.cancellationPolicy}</p>
              {manage && (
                <ApiForm
                  endpoint={endpoint("services")}
                  submitLabel="ذخیره خدمت"
                  refresh
                  fixedValues={{ id: s.id }}
                  fields={forms(s)}
                />
              )}
            </article>
          ))}
        </div>
        {manage && !!data.branches.length && !!data.practitioners.length && (
          <article className="entry-card">
            <h2>خدمت تازه</h2>
            <ApiForm
              endpoint={endpoint("services")}
              submitLabel="افزودن خدمت"
              refresh
              fields={forms()}
            />
          </article>
        )}
      </>
    );
  }
  const scheduleFields = (s?: Data["schedules"][number]): FormField[] => [
    choices("branchId", "شعبه", branchOptions, false, s?.branchId),
    choices(
      "practitionerId",
      "برنامه پزشک یا ساعت شعبه",
      manage
        ? [{ value: "", label: "ساعت کاری شعبه" }, ...practitionerOptions]
        : practitionerOptions,
      false,
      s?.practitionerId ?? "",
      !manage,
    ),
    choices(
      "weekday",
      "روز هفته",
      weekdays.map((label, i) => ({ value: String(i), label })),
      false,
      String(s?.weekday ?? 6),
    ),
    {
      name: "startTime",
      label: "شروع به ساعت محلی شعبه",
      type: "time",
      required: true,
      value: clock(s?.startMinute ?? 540),
    },
    {
      name: "endTime",
      label: "پایان به ساعت محلی (پایان زودتر یعنی روز بعد)",
      type: "time",
      required: true,
      value: clock(s?.endMinute ?? 1020),
    },
    {
      name: "breakStart",
      label: "شروع استراحت اول (اختیاری)",
      type: "time",
      value: s?.breaks[0] ? clock(s.breaks[0].startMinute) : "",
    },
    {
      name: "breakEnd",
      label: "پایان استراحت",
      type: "time",
      value: s?.breaks[0] ? clock(s.breaks[0].endMinute) : "",
    },
    choices("active", "وضعیت برنامه", yesNo, false, String(s?.active ?? true)),
  ];
  return (
    <>
      <p>
        زمان آزاد از اشتراک ساعت کاری شعبه و برنامه پزشک ساخته می‌شود. ساعت
        پایان برابر یا زودتر از شروع، به روز بعد مربوط است. ظرفیت هر بازه یک نفر
        است.
      </p>
      {!data.schedules.length && (
        <p className="empty-state">هنوز برنامه‌ای ثبت نشده است.</p>
      )}
      <div className="card-grid">
        {data.schedules.map((s) => (
          <article className="entry-card" key={s.id}>
            <h2>
              {weekdays[s.weekday]} ·{" "}
              {data.branches.find((x) => x.id === s.branchId)?.name}
            </h2>
            <p>
              {data.practitioners.find((x) => x.id === s.practitionerId)
                ?.displayName ?? "ساعت کاری شعبه"}{" "}
              ·{" "}
              <span dir="ltr">
                {clock(s.startMinute)} – {clock(s.endMinute)}
              </span>
              {s.endMinute >= 1440 ? " (روز بعد)" : ""} ·{" "}
              {s.active ? "فعال" : "غیرفعال"}
            </p>
            {s.breaks.map((pause, i) => (
              <p key={i}>
                استراحت:{" "}
                <span dir="ltr">
                  {clock(pause.startMinute)} – {clock(pause.endMinute)}
                </span>
              </p>
            ))}
            {scheduleManage && (manage || s.practitionerId !== null) && (
              <ApiForm
                endpoint={endpoint("schedules")}
                submitLabel="ذخیره برنامه"
                refresh
                fixedValues={{
                  id: s.id,
                  breaks: JSON.stringify(s.breaks.slice(1)),
                }}
                fields={scheduleFields(s)}
              />
            )}
          </article>
        ))}
      </div>
      {scheduleManage && !!branchOptions.length && (
        <article className="entry-card">
          <h2>برنامه هفتگی تازه</h2>
          <ApiForm
            endpoint={endpoint("schedules")}
            submitLabel="افزودن برنامه"
            refresh
            fields={scheduleFields()}
          />
        </article>
      )}
      <h2>تعطیلی و مرخصی</h2>
      {!data.exceptions.length && <p>بازه مسدودی ثبت نشده است.</p>}
      {data.exceptions.map((e) => (
        <article className="entry-card" key={e.id}>
          <p>
            {e.kind === "leave"
              ? "مرخصی"
              : e.kind === "closed"
                ? "تعطیلی"
                : "مسدودی"}{" "}
            · {e.reason}
          </p>
          <p>
            {e.from.toLocaleString("fa-IR", {
              timeZone:
                data.branches.find((x) => x.id === e.branchId)?.timeZone ??
                "Asia/Tehran",
            })}{" "}
            تا{" "}
            {e.through.toLocaleString("fa-IR", {
              timeZone:
                data.branches.find((x) => x.id === e.branchId)?.timeZone ??
                "Asia/Tehran",
            })}
          </p>
        </article>
      ))}
      {scheduleManage && !!branchOptions.length && (
        <ApiForm
          endpoint={endpoint("exceptions")}
          submitLabel="ثبت مسدودی"
          refresh
          fields={[
            choices("branchId", "شعبه", branchOptions),
            choices(
              "practitionerId",
              "پزشک",
              manage
                ? [
                    { value: "", label: "تمام پزشکان شعبه" },
                    ...practitionerOptions,
                  ]
                : practitionerOptions,
              false,
              undefined,
              !manage,
            ),
            choices(
              "kind",
              "نوع مسدودی",
              manage
                ? [
                    { value: "closed", label: "تعطیلی شعبه" },
                    { value: "leave", label: "مرخصی پزشک" },
                    { value: "block", label: "مسدودی" },
                  ]
                : [
                    { value: "leave", label: "مرخصی" },
                    { value: "block", label: "مسدودی" },
                  ],
            ),
            {
              name: "localFrom",
              label: "شروع به تاریخ میلادی و ساعت محلی شعبه",
              type: "datetime-local",
              required: true,
            },
            {
              name: "localThrough",
              label: "پایان به تاریخ میلادی و ساعت محلی شعبه",
              type: "datetime-local",
              required: true,
            },
            field("reason", "دلیل مسدودی"),
          ]}
        />
      )}
      <AvailabilityPreview
        clinicId={clinicId}
        branches={branchOptions}
        practitioners={practitionerOptions}
        services={data.services.map((x) => ({ value: x.id, label: x.name }))}
      />
    </>
  );
}
