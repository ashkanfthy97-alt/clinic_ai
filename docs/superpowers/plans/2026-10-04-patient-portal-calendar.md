# پورتال بیمار و تقویم — برنامهٔ پیاده‌سازی

> **برای عامل اجرایی:** REQUIRED SUB-SKILL: اجرای این برنامه با `superpowers:executing-plans` یا `superpowers:subagent-driven-development`؛ هر کار با checkbox دنبال شود.

**هدف:** افزودن برنامهٔ کاری پزشک، رزرو زمان‌های مجاز و پورتال خصوصی بیمار با ورود گذرواژه‌ای و پیوندهای SMS محدود.

**معماری:** یک موتور خالص برای ساخت slot از برنامهٔ پزشک، غیبت‌ها و نوبت‌های فعال استفاده می‌شود. کادر درمان و بیمار از همان موتور رزرو می‌کنند؛ مجوز و دادهٔ تقویم بیمار از نشست بیمار در سرور تعیین می‌شود. نشست کادر درمان از نشست بیمار جدا می‌ماند.

**فناوری:** Next.js 16 App Router/Proxy، React 19، TypeScript، Tailwind CSS 4، PostgreSQL/Drizzle، Node test runner و `tsx`.

**مشخصات:** `docs/specs/phase-8-patient-portal-and-calendar.md`

## محدودیت‌های کلی

- رابط کاربری فارسی و RTL است؛ متن‌ها از `src/lib/i18n.ts` می‌آیند.
- منطقهٔ زمانی تمام محاسبات نوبت `Asia/Tehran` و هفته شنبه تا جمعه است.
- شروع پیش‌فرض برنامهٔ پزشک ۱۰:۰۰ و مدت نوبت پیش‌فرض ۹۰ دقیقه است؛ پایان روز را پزشک تعیین می‌کند.
- بیمار فقط slotهای آزاد/رزروشدهٔ بی‌هویت و جزئیات نوبت‌های خودش را می‌بیند.
- ورود عادی بیمار با موبایل یا ایمیل ثبت‌شده و گذرواژه است؛ SMS فقط از مسیر n8n و سامانهٔ پیامک انبوه است.
- پیوند یک‌بارمصرف ۲۴ ساعت اعتبار دارد؛ توکن خام هرگز در log یا audit ذخیره نمی‌شود.
- پیش از کدنویسی، راهنمای مرتبط Next.js 16 از `node_modules/next/dist/docs/` خوانده شود.
- migrationها افزایشی باشند؛ `npm run db:seed` اجرا نشود چون جدول‌های MVP را truncate می‌کند.

## تمرکز بازبینی

1. نشست یا شناسهٔ دست‌کاری‌شدهٔ بیمار هرگز پروندهٔ بیمار دیگر را برنگرداند. آزمون: خواندن نوبت/چارت بیمار دیگر با نشست بیمار رد شود.
2. پاسخ تقویم بیمار اطلاعات شناساگر نوبت‌های دیگر نداشته باشد. آزمون: projection فقط `startAt`, `endAt`, `state` را برگرداند.
3. درخواست هم‌زمان پذیرش و بیمار نتواند یک پزشک را دوبار برای همان slot رزرو کند. آزمون: قانون transaction/قفل و بررسی تداخل فقط یک رزرو را بپذیرد.
4. تنظیم غیبت روی نوبت فعال اعمال نشود و لغو/عدم‌حضور slot را آزاد کند. آزمون: قواعد تداخل و وضعیت‌ها.
5. توکن نامعتبر، منقضی یا مصرف‌شده نشست نسازد و جزئیات بیمار را افشا نکند. آزمون: هر حالت با پاسخ خطای عمومی.

---

### کار ۱: قوانین خالص دسترس‌پذیری

**فایل‌ها:**

- ایجاد: `src/lib/availability.ts`
- آزمون: `tests/availability.test.mjs`

**رابط‌ها:**

- ورودی `generateAvailableSlots(input: { workWindows: TimeRange[]; unavailable: TimeRange[]; booked: TimeRange[]; durationMinutes: number; now: Date }): TimeRange[]`؛ `TimeRange` شامل `startAt` و `endAt` از نوع `Date` است.
- ابتدا بازه‌های عدم حضور از پنجره‌های کاری کم شوند؛ هر قطعهٔ پیوسته از ابتدای خودش به slotهای کامل تقسیم شود؛ slotهای گذشته یا متداخل با `scheduled`/`confirmed` حذف شوند.

- [ ] **گام ۱: آزمون‌های شکست‌خورده بنویس**

  `creates ninety-minute slots from a ten oclock work window`, `subtracts recurring and dated absences before splitting`, `drops windows shorter than a complete slot`, `removes booked overlaps but keeps cancelled time available`, `does not return past or boundary-touching slots`.

- [ ] **گام ۲: فقط همین آزمون را اجرا و شکست مورد انتظار را ببین**

  اجرا: `node --import tsx --test tests/availability.test.mjs` — انتظار: شکست به‌علت نبودن ماژول/تابع.

- [ ] **گام ۳: تابع و typeها را با حداقل منطق پیاده کن**

- [ ] **گام ۴: آزمون هدف و سپس کل مجموعهٔ تست را اجرا کن**

  اجرا: `node --import tsx --test tests/availability.test.mjs` و `node --import tsx --test tests/*.test.mjs` — همه PASS.

- [ ] **گام ۵: commit**

---

### کار ۲: دادهٔ ماندگار برنامه و حساب بیمار

**فایل‌ها:**

- تغییر: `src/db/schema.ts`
- ایجاد migration با `npm run db:generate` در `src/db/migrations/`
- بررسی: فایل SQL تولیدشده و `src/db/migrations/meta/`

**رابط‌ها:**

- `doctorScheduleSettings`: یک ردیف برای هر پزشک، `defaultStartTime=10:00`, `slotDurationMinutes=90`.
- `doctorWorkingDays`: پزشک/روز هفته/ساعت شروع/پایان؛ unique روی پزشک و روز. روزهای تعطیل ردیف فعال ندارند.
- `doctorWeeklyAbsences`: پزشک/روز هفته/شروع و پایان محلی برای غیبت تکرارشونده.
- `doctorTimeOff`: پزشک/`startsAt`/`endsAt` برای غیبت تاریخ‌دار.
- `patientAccounts`: پیوند یکتا به `patients`, `passwordHash`, `activatedAt`, `lastLoginAt`.
- `patientAccessTokens`: `patientId`, hash یکتا، purpose (`activation` یا `portal_access`), `expiresAt`, `consumedAt`, `createdByUserId`, `createdAt`; index روی بیمار/اعتبار و purpose.
- `auditLog`: actor بیمار اختیاری جدا از `actorId` منشی/پزشک تا عملیات بیمار قابل ثبت بماند.

- [ ] **گام ۱: typeهای Drizzle، ارتباط‌ها، unique/index/checkهای بالا را تعریف کن**
- [ ] **گام ۲: migration افزایشی بساز و SQL را بازبینی کن**

  اجرا: `npm run db:generate` — انتظار: فقط ایجاد جدول‌ها/indexهای فاز، بدون `DROP`, `TRUNCATE` یا تغییر دادهٔ قبلی.

- [ ] **گام ۳: `npx tsc --noEmit` و `npm run lint` را اجرا کن**
- [ ] **گام ۴: commit**

---

### کار ۳: تنظیم برنامهٔ هفتگی پزشک

**فایل‌ها:**

- ایجاد: `src/app/(app)/availability/page.tsx`, `src/app/(app)/availability/availability-editor.tsx`
- ایجاد: `src/app/actions/availability.ts`, `src/lib/availability-validation.ts`
- تغییر: `src/lib/queries/availability.ts`, `src/components/layout/nav.ts`, `src/proxy.ts`, `src/lib/i18n.ts`
- آزمون: `tests/availability-validation.test.mjs`

**رابط‌ها:**

- `validateDoctorSchedule(input): {ok:true; schedule:DoctorScheduleInput}|{ok:false; error:...}` — رد زمان معکوس/بیرون روز، روز تکراری یا بازهٔ غیبت خارج از کار.
- `saveDoctorSchedule(input): Promise<ActionResult>` — فقط پزشکِ نشست جاری؛ doctorId از فرم دریافت نشود.
- `getDoctorSchedule(doctorId): Promise<DoctorSchedule>`.

- [ ] **گام ۱: آزمون ورودی معتبر، روز تعطیل، زمان نامعتبر، غیبت خارج برنامه و تداخل با نوبت فعال را بنویس**
- [ ] **گام ۲: اجرا و شکست مورد انتظار را ثبت کن**
- [ ] **گام ۳: validation، query، action تراکنشی/auditشده و editor فارسی را اضافه کن**
- [ ] **گام ۴: آزمون‌ها، typecheck و lint را اجرا کن** — انتظار: همه PASS.
- [ ] **گام ۵: commit**

---

### کار ۴: slotهای مشترک و رزرو کادر درمان

**فایل‌ها:**

- ایجاد: `src/lib/queries/availability.ts` (در صورت ایجاد در کار ۳، همان فایل را تکمیل کن)
- تغییر: `src/app/(app)/appointments/page.tsx`, `src/components/domain/appointment-dialog.tsx`, `src/app/actions/appointments.ts`, `src/lib/queries/appointments.ts`
- آزمون: `tests/availability.test.mjs`, `tests/appointment-rules.test.mjs`

**رابط‌ها:**

- `getAvailableSlotsForDoctor(doctorId, from, to): Promise<AppointmentSlot[]>` — خروجی زمان‌ها و شناسهٔ پزشک فقط.
- `listAvailableSlots(input): Promise<SlotResult>` — برای client dialog؛ نشست جاری را بررسی کند و فقط روز/پزشک/slot برگرداند.
- رزرو پذیرش از `dentistId + slotStart` استفاده کند؛ پایان و مدت از تنظیم پزشک در سرور ساخته شوند، نه ورودی کاربر.

- [ ] **گام ۱: آزمون رزرو فقط روی slot موجود و رد رزرو خارج از برنامه/غیبت/slot تکراری را بنویس**
- [ ] **گام ۲: تست را اجرا و قرمز بودنش را تأیید کن**
- [ ] **گام ۳: تقویم کادر درمان را با slotهای آزاد تکمیل و AppointmentDialog را به انتخاب زمان مجاز تبدیل کن**
- [ ] **گام ۴: create/rebook را زیر قفل پزشک دوباره اعتبارسنجی کن؛ تست‌های تداخل و کل suite را اجرا کن**
- [ ] **گام ۵: typecheck/lint/build و commit**

---

### کار ۵: نشست و ورود مستقل بیمار

**فایل‌ها:**

- ایجاد: `src/app/actions/patient-auth.ts`, `src/app/(patient-auth)/portal/login/page.tsx`, `src/app/(patient-auth)/portal/login/login-form.tsx`, `src/lib/patient-session.ts`
- تغییر: `src/lib/session.ts`, `src/lib/session-cookie.ts`, `src/proxy.ts`, `src/db/seed.mts`, `src/lib/i18n.ts`
- آزمون: `tests/patient-auth.test.mjs`

**رابط‌ها:**

- `PatientSession = { patientId:number; fullName:string; phone:string; authMethod:"password"|"magic_link" }` و کوکی جدا از `clinic_session` کادر.
- `getPatientSession(): Promise<PatientSession|null>` و `requirePatientSession(): Promise<PatientSession>`.
- `loginPatient(prev, formData)` شناسهٔ موبایل/ایمیل و گذرواژه را عمومی و امن بررسی کند؛ خطاها account enumeration نداشته باشند.
- افزودن hash seed `patient123` برای مریم احمدی با `maryam.ahmadi@clinic.test`; فقط دادهٔ توسعه.

- [ ] **گام ۱: آزمون رد نشست کادر در portal، رد بیمار در مسیر کادر، گذرواژهٔ درست/نادرست و ورودی کاربر ناشناس را بنویس**
- [ ] **گام ۲: اجرا و شکست متوقع را ببین**
- [ ] **گام ۳: نشست/کوکی جدا، کنترل دسترسی Proxy/layout و login route را پیاده کن**
- [ ] **گام ۴: seed را فقط ویرایش کن؛ اجرا نکن. تست‌ها، typecheck و lint را اجرا کن**
- [ ] **گام ۵: commit**

---

### کار ۶: پورتال، تقویم بیمار و اطلاعات پروندهٔ خودش

**فایل‌ها:**

- ایجاد: `src/app/(patient-portal)/portal/layout.tsx`, `src/app/(patient-portal)/portal/page.tsx`, `src/app/(patient-portal)/portal/calendar/page.tsx`, `src/app/(patient-portal)/portal/appointments/page.tsx`, `src/app/(patient-portal)/portal/chart/page.tsx`, `src/lib/queries/patient-portal.ts`
- ایجاد: `src/app/actions/patient-booking.ts`, `src/lib/patient-calendar.ts`
- تغییر: `src/lib/queries/availability.ts`, `src/lib/i18n.ts`
- آزمون: `tests/patient-calendar-access.test.mjs`

**رابط‌ها:**

- `toPatientBusySlots(rows): PatientCalendarSlot[]` خروجی دقیق `{startAt,endAt,state:"reserved"}` برای دیگران؛ هیچ patientId/name/code/phone/reason در type/JSON نیست.
- `getOwnPortalAppointments(patientIdFromSession): Promise<OwnAppointment[]>` و `getOwnPortalChart(patientIdFromSession): Promise<PatientChart>`؛ treatment/odontogram patient view فقط دادهٔ مجاز، بدون یادداشت داخلی.
- `bookPatientAppointment(input:{dentistId:number;slotStart:string}): Promise<ActionResult>`؛ patientId فقط از `requirePatientSession()`، مدت و slot از برنامهٔ سروری.

- [ ] **گام ۱: آزمون projection بی‌هویت، عدم دسترسی به پروندهٔ دیگر و booking بدون patientId ورودی را بنویس**
- [ ] **گام ۲: اجرا و قرمز بودن را تأیید کن**
- [ ] **گام ۳: queryهای محدود به نشست، تقویم آزاد/رزروشده و صفحات نوبت/چارت را بساز**
- [ ] **گام ۴: booking تراکنشی با قفل پزشک و audit بیمار را اضافه کن**
- [ ] **گام ۵: آزمون دسترسی، مرور مرورگر در 390/768/1024/1440px، typecheck/lint/build و commit**

---

### کار ۷: پیوندهای زمان‌دار، دعوت و webhook پیامک n8n

**فایل‌ها:**

- ایجاد: `src/lib/patient-access-token.ts`, `src/lib/n8n-sms.ts`, `src/app/actions/patient-portal.ts`, `src/app/(patient-auth)/portal/activate/[token]/page.tsx`, `src/app/(patient-auth)/portal/access/page.tsx`, `src/app/api/integrations/n8n/sms/route.ts` (فقط اگر دریافت webhook لازم باشد؛ خروجی app→n8n باید مسیر سروری باشد)
- تغییر: `src/app/actions/patients.ts`, `src/app/actions/patient-auth.ts`, `src/app/(app)/patients/[patientId]/treatments/page.tsx`, `src/db/seed.mts`, `src/lib/i18n.ts`
- آزمون: `tests/patient-access-token.test.mjs`, `tests/n8n-sms.test.mjs`

**رابط‌ها:**

- `createPatientAccessToken(patientId,purpose,now): Promise<{rawToken:string;expiresAt:Date}>`; فقط hash ذخیره، purpose محدود، انقضا 24 ساعت.
- `redeemPatientAccessToken(rawToken,expectedPurpose): Promise<PatientSession|null>`; در transaction یک‌بار مصرف و اتمی.
- `sendN8nSms(input:{phone:string;template:"portal_invite"|"treatment_complete";portalUrl:string}): Promise<{ok:true}|{ok:false;error:...}>`; URL/secret فقط server env (`N8N_SMS_WEBHOOK_URL`, `N8N_SMS_WEBHOOK_SECRET`)، timeout محدود، بدون log توکن.
- دعوت حساب از پروندهٔ انتخاب‌شده توسط منشی؛ تکمیل درمان به‌صورت action صریح و auditشدهٔ پزشک، نه صرف ویرایش چارت/یادداشت.

- [ ] **گام ۱: آزمون توکن معتبر، انقضای ۲۴ ساعته، توکن خراب، مصرف مجدد، purpose اشتباه و عدم افشای token را بنویس**
- [ ] **گام ۲: آزمون sender برای secret/config خالی، timeout و پاسخ شکست را بنویس؛ outbound واقعی را mock کن**
- [ ] **گام ۳: اجرا و شکست‌های مورد انتظار را تأیید کن**
- [ ] **گام ۴: token store/redeem، دعوت SMS و دسترسی لینک پس از ثبت تکمیل درمان را پیاده کن**
- [ ] **گام ۵: خطای SMS را آشکار/قابل تلاش مجدد کن؛ هیچ ایمیل fallback اضافه نکن**
- [ ] **گام ۶: تست‌ها، typecheck، lint، build و commit**

---

### کار ۸: یکپارچه‌سازی و تحویل فاز

**فایل‌ها:**

- تغییر: `IMPLEMENTATION.md`, `PROJECT_STATUS_REPORT.md`
- بررسی: کل `tests/*.test.mjs`, `/portal`, `/appointments`, `/availability`

- [ ] **گام ۱: تست‌های فاز و کل تست‌ها را اجرا کن** — انتظار: همه PASS.
- [ ] **گام ۲: `npx tsc --noEmit`, `npm run lint`, `npm run build` را اجرا کن** — انتظار: exit code صفر.
- [ ] **گام ۳: مرور دستی نقش بیمار/پزشک/منشی در اندازه‌های 390، 768، 1024 و 1440؛ بررسی نبود PII در DOM و پاسخ slotها**
- [ ] **گام ۴: وضعیت فاز و نیازمندی ارائه‌دهندهٔ SMS را در اسناد ثبت کن**
- [ ] **گام ۵: commit نهایی**

---

## وابستگی کارها

- کار ۳ و ۴ به موتور slot در کار ۱ و جدول‌های کار ۲ متکی‌اند.
- کار ۵ و ۶ به جدول‌های حساب و token در کار ۲ نیاز دارند؛ کار ۶ به نشست کار ۵ وابسته است.
- کار ۷ به حساب بیمار کار ۵ و صفحات کار ۶ متصل می‌شود.
- کار ۸ پس از تکمیل همهٔ کارها اجرا می‌شود.
