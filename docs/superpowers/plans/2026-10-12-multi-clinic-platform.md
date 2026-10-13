# برنامهٔ پیاده‌سازی پلتفرم چندکلینیکی

> **برای اجراکنندگان عامل‌محور:** در مرحلهٔ اجرا از مهارت `superpowers:subagent-driven-development` استفاده شود؛ هر وظیفه به یک عامل جدا سپرده و پیش از رفتن به وظیفهٔ بعد بازبینی شود. کارها با چک‌باکس پیگیری می‌شوند.

**هدف:** گسترش اپ مستقل `apps/multi-clinic/` به پلتفرم فارسی چندکلینیکی با جست‌وجوی درمانگاه و ساختمان پزشکان، ثبت و مدیریت کلینیک، عملیات شعبه و پزشک، رزرو آنلاین و درخواست تماس، پنل بیمار و کارکنان، گردش‌کار درمانی و دستیارهای محدود؛ بدون بازنویسی پروژهٔ Clinic AI ریشه.

**معماری:** اپ مستقل فعلی با Next.js 16.3.6، PostgreSQL و Drizzle ادامه پیدا می‌کند. کنترل هویت و مجوز در سرور می‌ماند و هر دادهٔ متعلق به کلینیک در همهٔ خواندن‌ها و نوشتن‌ها tenant scope دارد. پیش‌نمایش Base44 صرفاً مرجع بصری است؛ کد قابل‌استقرار روی VPS در مخزن GitHub و `apps/multi-clinic/` نگهداری می‌شود.

**فناوری:** Next.js 16.3.6، React 19، TypeScript، PostgreSQL 17، Drizzle ORM، Docker Compose و آزمون Node.js با `tsx`.

**مشخصات:**
- [مشخصات کلی محصول](../specs/2026-10-12-clinic-ai-multiclinic-overview.md)
- [ثبت کلینیک و رسانه](../specs/2026-10-12-clinic-ai-onboarding-media.md)
- [عملیات کلینیک](../specs/2026-10-12-clinic-ai-clinic-operations.md)
- [جست‌وجو، نوبت و درخواست تماس](../specs/2026-10-12-clinic-ai-booking.md)

## محدودیت‌های کلی

- فقط `apps/multi-clinic/` تغییر محصولی می‌کند؛ اپ و داده‌های ریشه دست‌نخورده می‌مانند.
- پیش از تغییر کد Next.js، راهنمای نسخهٔ نصب‌شده از `apps/multi-clinic/node_modules/next/dist/docs/` خوانده می‌شود؛ نسخهٔ موجود `16.3.6` است.
- فارسی و RTL زبان پیش‌فرض است؛ تاریخ برای کاربر شمسی نمایش داده می‌شود و لحظه‌ها در پایگاه داده UTC هستند. روز رزرو روز تقویمی `Asia/Tehran` است.
- وب‌اپ باید PWA نصب‌پذیر برای موبایل و دسکتاپ باشد. آفلاین فقط پوستهٔ عمومی و فایل‌های ثابت قابل cache هستند؛ APIهای احراز هویت‌شده، نشست، OTP و دادهٔ بیمار/درمانی هرگز cache نمی‌شوند. جست‌وجو و رزرو آفلاین نیستند و وضعیت قطع اتصال روشن است. اعلان push تا پیکربندی provider فعال نمی‌شود.
- نام نهایی برند و دامنه در این برنامه ثابت نمی‌شود. مبدأ برنامه از `APP_ORIGIN` می‌آید؛ دامنه و Cloudflare را کاربر بعداً تنظیم می‌کند.
- هر بیمار می‌تواند بدون ساخت حساب رزرو را آغاز کند، اما تأیید موبایل با OTP برای نهایی‌سازی لازم است. هر موبایل تأییدشده در کل پلتفرم حداکثر یک رزرو اینترنتی در هر روز تهران دارد.
- هیچ مسیر عمومی نقش ممتاز نمی‌دهد. همهٔ کنترل‌های نقش، مالکیت بیمار و tenant در سمت سرور اجرا می‌شوند.
- دادهٔ ساختگی برای توسعه و نمایش استفاده می‌شود. تا انتخاب سرویس‌دهنده، ارسال واقعی پیامک/ایمیل و اتصال AI غیرفعال است؛ در نبود پیکربندی، مسیرهای وابسته باید fail closed باشند.
- هیچ پروندهٔ بیمار یا دادهٔ درمانی واقعی به مدل بیرونی ارسال نمی‌شود. دستیار AI دسترسی مستقیم به پایگاه داده ندارد و نوشتن فقط پس از تأیید صریح و بررسی مجدد مجوز در سرور انجام می‌شود.
- مهاجرت پایگاه داده افزایشی و بازبینی‌پذیر باشد؛ دادهٔ موجود بدون شواهد و طرح امن بازتخصیص داده نمی‌شود.
- آزمون پایگاه‌داده فقط با `MULTI_CLINIC_TEST_DATABASE_URL` جدا اجرا می‌شود و باید در برابر اتصال تصادفی به محیط توسعهٔ واقعی یا تولید fail closed باشد.
- شمارهٔ تماس بیمار در پایگاه داده با AES-256-GCM و `PATIENT_PHONE_ENCRYPTION_KEY` رمز می‌شود؛ تطبیق/سهمیه با `PATIENT_PHONE_LOOKUP_SECRET` مشتق HMACشده انجام می‌شود. کلیدها server-only و مستقل‌اند و مسیر چرخش کلید مستند می‌شود.
- رازها در فایل نمونه یا کد قرار نمی‌گیرند. پشتیبان باید رمزگذاری‌شده و خارج از سرور باشد؛ هیچ تغییر DNS، Cloudflare یا VPS در این برنامه اجرا نمی‌شود.
- در پایان هر وظیفهٔ پذیرفته‌شده، تغییرات همان وظیفه جداگانه commit می‌شوند؛ push به GitHub پس از تکمیل و بازبینی همهٔ مرحله‌ها انجام می‌شود.

## پنج موردی که در بازبینی ویژه بررسی می‌شوند

1. **جست‌وجوی فارسی و ورودی نامعتبر:** شکل‌های «ی/ي»، «ک/ك»، فاصله و نیم‌فاصله؛ ورودی خالی، طولانی و شامل wildcard/SQL metacharacter. آزمون‌های `search-normalization.test.mjs` و `public-search.integration.test.mjs`.
2. **نشت بین کلینیک‌ها و بین بیماران:** دستکاری UUID، slug و مسیر. آزمون‌های `tenant-access.test.mjs` و `patient-ownership.test.mjs`.
3. **OTP و سوءاستفاده:** کد منقضی/مصرف‌شده، بازپخش، تلاش پرتعداد، درخواست موازی و افشای وجود حساب. آزمون `patient-otp.test.mjs`.
4. **زمان و ظرفیت:** نیمه‌شب تهران، مهلت رزرو، دو درخواست برای آخرین ظرفیت و سقف یک رزرو روزانه در چند کلینیک. آزمون‌های `booking-time.test.mjs` و `booking-concurrency.integration.test.mjs`.
5. **رسانه و دستیار:** MIME جعلی، فایل بزرگ، کلید خصوصی، دادهٔ درمانی در prompt/log، ابزار نوشتن بدون تأیید معتبر. آزمون‌های `clinic-media.test.mjs` و `assistant-safety.test.mjs`.

---

## وظیفهٔ ۱: کادر جست‌وجوی صفحهٔ اول و جست‌وجوی عمومی

**وابستگی:** جداول فعلی کلینیک و queryهای عمومی موجودند؛ این وظیفه یک رکورد شعبهٔ عمومی با نام اختیاری ساختمان پزشکان را ایجاد می‌کند که در وظیفهٔ عملیات گسترش می‌یابد.

**فایل‌ها:**
- تغییر: `apps/multi-clinic/src/db/schema.ts` — افزودن جدول `clinic_branches` با `clinicId`, `name`, `buildingName`, `city`, `address`, `timeZone`, `isPublished`.
- تغییر: `apps/multi-clinic/src/lib/tenancy/public.ts` — query فقط برای کلینیک فعال و شعبهٔ منتشرشده.
- ایجاد: `apps/multi-clinic/src/lib/tenancy/search.ts` — تابع خالص `normalizePublicSearchQuery(input: string): string`.
- تغییر: `apps/multi-clinic/src/app/page.tsx` — فرم جست‌وجوی دسترس‌پذیر و فارسی در بخش اصلی صفحه.
- ایجاد: `apps/multi-clinic/src/app/manifest.ts`, `apps/multi-clinic/public/sw.js` و آیکون‌های PWA؛ ثبت service worker فقط در محیط production و نمایش کنترل نصب/وضعیت آفلاین.
- تغییر: `apps/multi-clinic/src/app/clinics/page.tsx` — خواندن `q` از URL و کارت نتیجه‌ها.
- ایجاد: `apps/multi-clinic/tests/search-normalization.test.mjs` و `apps/multi-clinic/tests/public-search.integration.test.mjs`.
- تغییر: `apps/multi-clinic/package.json` — افزودن `"test": "node --conditions=react-server --import tsx --test"` با استفاده از Node test runner و `tsx` موجود.
- ایجاد: migration افزایشی Drizzle و snapshot متناظر زیر `apps/multi-clinic/src/db/migrations/`.

**رابط‌ها:**
- تولید: `normalizePublicSearchQuery(input: string): string | null`، شکل‌های «ي/ی»، «ك/ک»، نیم‌فاصله و فاصله را برای تطبیق فارسی یکسان می‌کند؛ ورودی بیش از ۱۲۰ نویسه `null` می‌دهد.
- تولید: `listPublicClinicSearchResults(query: string, limit?: number)` فقط نام کلینیک و شعبه/ساختمان، تخصص، نشانی عمومی و وضعیت رزرو را برای کلینیک فعال با پروفایل `published` برمی‌گرداند.
- صفحهٔ اول جست‌وجو را به `/clinics?q=<term>` می‌فرستد؛ جست‌وجوی خالی به فهرست عمومی می‌رود.

- [ ] آزمون شکست‌خورده برای نرمال‌سازی «ي/ی»، «ك/ک»، نیم‌فاصله، رشتهٔ خالی و ورودی بلند بنویس.
- [ ] فرمان `test` را در package.json اپ تعریف کن تا Node test runner با `tsx` آزمون‌های `tests/*.test.mjs` را اجرا کند.
- [ ] آزمون‌های `search-normalization.test.mjs` را با `npm --prefix apps/multi-clinic run test -- --test-name-pattern=search-normalization tests/search-normalization.test.mjs` اجرا کن و شکست اولیه را ثبت کن.
- [ ] migration جدول شعبه و تابع query پارامتری جست‌وجوی نام درمانگاه و نام ساختمان را پیاده کن؛ هیچ query با الحاق رشته ساخته نشود.
- [ ] آزمون integration ثابت کند فقط درمانگاه فعال و شعبهٔ منتشرشده برمی‌گردند، جست‌وجوی ساختمان چند درمانگاه همان ساختمان را می‌آورد و ورودی SQL نتیجهٔ غیرمجاز نمی‌خواند.
- [ ] فرم صفحهٔ اول با label فارسی، ارسال با Enter، focus قابل‌مشاهده، حالت بارگذاری/بدون نتیجه/خطا و کارت دارای نام ساختمان در موبایل پیاده کن.
- [ ] manifest، آیکون‌های نصب و service worker را اضافه کن؛ فقط assetهای ایستا و پوستهٔ عمومی را cache کن و مسیرهای API، ورود، OTP، پنل و دادهٔ خصوصی را صریحاً از cache کنار بگذار. نصب‌پذیری و پاسخ آفلاین را آزمون کن؛ عملیات جست‌وجو/رزرو در آفلاین پیام روشن داشته باشند.
- [ ] آزمون‌ها و `npm --prefix apps/multi-clinic run lint` و `npm --prefix apps/multi-clinic run build` را اجرا کن؛ نتیجهٔ واقعی را ثبت کن.
- [ ] فقط فایل‌های این وظیفه را commit کن: `feat(multi-clinic): search clinics and medical buildings`.

**معیار پذیرش:** جست‌وجوی نام درمانگاه و ساختمان پزشکان از صفحهٔ اول کار می‌کند، نتیجه فقط اطلاعات عمومی کلینیک فعال را نشان می‌دهد و حالت نتیجهٔ خالی روشن است.

## وظیفهٔ ۲: درخواست کلینیک، دعوت مالک و پروفایل/تصویر

**وابستگی:** وظیفهٔ ۱ جدول شعبه را اضافه کرده است. منطق بررسی درخواست، ورود مدیر و دعوت مالک از قبل وجود دارد و باید حفظ شود.

**فایل‌ها:**
- تغییر: `apps/multi-clinic/src/db/schema.ts` و `src/lib/platform/applications.ts` — وضعیت `request_changes`، نام قانونی/عمومی، راه تماس و consent version؛ وضعیت پروفایل جدا از وضعیت فعال‌بودن کلینیک با `draft | pending_review | published | changes_requested | suspended`.
- تغییر: `apps/multi-clinic/src/app/api/clinic-applications/route.ts`، `src/app/api/platform/clinic-applications/[applicationId]/review/route.ts` و صفحه‌های ثبت/مدیریت — اعتبارسنجی فیلدها و فرایند اصلاح.
- تغییر: `apps/multi-clinic/src/app/api/staff-invitations/accept/route.ts` — پذیرش دعوت مالک فقط با ایمیل منطبق و یک‌بارمصرف.
- ایجاد/تغییر: `apps/multi-clinic/src/lib/auth/mfa.ts`, مسیرهای تنظیم عامل دوم برای مدیر پلتفرم و `src/app/api/auth/login/route.ts` — مدیر پلتفرم پیش از عملیات حساس TOTP استاندارد RFC 6238 شش‌رقمی با بازهٔ ۳۰ ثانیه را فعال می‌کند؛ secret رمزگذاری و کدهای بازیابی یک‌بارمصرف hash می‌شوند.
- ایجاد: `apps/multi-clinic/src/lib/auth/password-recovery.ts`, API بازیابی گذرواژهٔ کارکنان و `src/lib/notifications/email-provider.ts` — token بازیابی یک‌بارمصرف/زمان‌دار، پاسخ غیرقابل‌شمارش حساب و provider غیرفعال تا پیکربندی.
- ایجاد: `apps/multi-clinic/src/lib/media/storage.ts`، `src/app/api/clinics/[clinicId]/media/route.ts` و صفحهٔ مدیریت رسانه در workspace؛ تکمیل فیلدهای عمومی معرفی، زبان‌ها، امکانات، FAQ و مشخصه‌های تأییدشده.
- تغییر: `apps/multi-clinic/compose.yaml` و `.env.example` — volume پایدار media و مسیر ذخیره‌سازی قابل‌تنظیم.
- ایجاد: آزمون‌های `clinic-application-flow.test.mjs`, `clinic-media.test.mjs`, `platform-admin-mfa.test.mjs` و `staff-password-recovery.test.mjs` و migrationهای افزایشی.

**رابط‌ها:**
- تولید: `reviewClinicApplication(actor, applicationId, decision)` با مجوز `platform_admin`; تصمیم‌ها `approve | reject | request_changes` هستند.
- تولید: `ClinicMediaStorage` با `put`, `getApprovedPublic`, `delete`؛ پیاده‌سازی پیش‌فرض فایل پایدار محلی و بدون وابستگی به نام دامنه.
- تولید: وضعیت تصویر `pending_review | approved | rejected`؛ فقط `approved` برای کلینیک منتشرشده سرو می‌شود.

- [ ] آزمون شکست‌خورده برای درخواست، تأیید، اصلاح، رد و جلوگیری از ساخت نقش ممتاز با ارسال عمومی بنویس.
- [ ] آزمون دعوت ثابت کند token یک‌بار مصرف، منقضی‌شونده، قابل‌لغو و محدود به ایمیل و نقش مالک است.
- [ ] آزمون MFA مدیر پلتفرم، نبود/کد غلط/کد مصرف‌شده، محدودسازی تلاش و محافظت از secret را ثابت کند؛ آزمون بازیابی گذرواژه نشان دهد پاسخ برای ایمیل موجود و ناموجود یکسان است و token فقط یک بار پذیرفته می‌شود.
- [ ] سرویس رسانه را با سقف ۵ MiB، JPEG/PNG/WebP، تشخیص بر پایهٔ محتوا، نام opaque، حذف EXIF، محدودیت سهمیه، پاکسازی بارگذاری نیمه‌کاره و ثبت ممیزی بدون محتوای فایل بساز.
- [ ] آزمون MIME جعلی، فایل بزرگ، دادهٔ خراب، کلید مستقیم خصوصی، رسانهٔ pending/rejected و شناسهٔ کلینیک دیگر را اضافه کن.
- [ ] پنل مالک انتخاب، پیش‌نمایش/برش، متن جایگزین، حذف/جایگزینی و وضعیت بازبینی را نمایش دهد؛ صفحهٔ عمومی فقط رسانهٔ تأییدشده را ببیند.
- [ ] migration check، آزمون‌های وظیفه، lint و build را اجرا و ثبت کن.
- [ ] commit محلی با پیام `feat(multi-clinic): onboard clinics and manage public media`.

**معیار پذیرش:** درخواست عمومی فقط در انتظار بررسی است؛ مالک فقط پس از دعوت معتبر فعال می‌شود؛ رسانهٔ خصوصی هرگز عمومی نیست و رسانهٔ عمومی فقط پس از تأیید سرو می‌شود.

## وظیفهٔ ۳: شعبه، عضویت کارکنان، پزشک، خدمات و دسترس‌پذیری

**وابستگی:** وظیفهٔ ۲ مالک فعال دارد؛ شعبهٔ اولیه از اطلاعات تأییدشده ساخته می‌شود.

**فایل‌ها:**
- تغییر: `apps/multi-clinic/src/db/schema.ts` — تکمیل `clinic_branches`, افزودن `manager` به enum نقش `clinic_memberships`، `clinic_practitioners`, `services`, `weekly_schedules` و `schedule_exceptions` با clinic scope.
- تغییر: `apps/multi-clinic/src/lib/auth/authorization.ts` و `src/lib/tenancy/queries.ts` — نقش و محدودهٔ شعبه/کلینیک.
- ایجاد: `apps/multi-clinic/src/lib/clinics/operations.ts` و `src/lib/availability/generate.ts`.
- تغییر: `apps/multi-clinic/src/app/api/clinics/[clinicId]/staff-invitations/route.ts` و workspace؛ افزودن صفحه‌های شعبه، پزشک، خدمات و برنامه.
- ایجاد: آزمون‌های `tenant-access.test.mjs`, `availability.test.mjs`, `staff-revocation.test.mjs` و migration.

**رابط‌ها:**
- `requireClinicMembership(clinicId, allowedRoles)` موجود در `src/lib/auth/authorization.ts` گسترش می‌یابد تا نقش‌های جدید را پوشش دهد؛ فقط عضویت فعال و نقش مجاز، `AuthorizedClinicScope` برمی‌گرداند.
- `generateBookableSlots({ branchId, practitionerId, serviceId, from, through })` بازه‌ها را با `Asia/Tehran` محاسبه و به لحظه‌های UTC تبدیل می‌کند.
- خدمت شامل مدت، قیمت اختیاری/استعلام، حداقل پیش‌آگاهی، بافر، شعبه و پزشک‌های مجاز و قاعدهٔ لغو/رزرو است.

- [ ] آزمون‌های شکست‌خورده برای خواندن/ویرایش شعبهٔ دیگر، اعطای نقش نامجاز، غیرفعال‌شدن فوری عضویت، پزشک غیرفعال و خدمت بایگانی‌شده بنویس.
- [ ] جداول و migrationهای شعبه، خدمت، پزشک، برنامهٔ تکرارشونده، استراحت، استثنا/تعطیلی، مرخصی پزشک و عضویت مدیر را افزایشی اضافه کن.
- [ ] دعوت کارکنان را به نقش و کلینیک مشخص محدود کن؛ لغو عضویت، درخواست‌های بعدی را فوراً رد کند.
- [ ] تولید زمان آزاد را با منطقهٔ زمانی شعبه، نیمه‌شب تهران، تعطیلی، مرخصی، مدت خدمت، بافر و حداقل فاصله پیاده کن.
- [ ] آزمون‌های دسترسی و زمان/استثنا را اجرا کن؛ صفحات مالک/پذیرش/پزشک را در حالت خالی، خطا، مجوز ردشده و دادهٔ موجود بساز.
- [ ] migration check، آزمون‌ها، lint و build را اجرا و ثبت کن.
- [ ] commit محلی با پیام `feat(multi-clinic): manage branches and clinic operations`.

**معیار پذیرش:** مالک/مدیر فقط محدودهٔ کلینیک مجاز را می‌بیند؛ پزشک و پذیرش دسترسی‌های جدا دارند؛ زمان آزاد برای برنامه و استثناها درست تولید می‌شود.

## وظیفهٔ ۴: رزرو بدون حساب با OTP، درخواست تماس و پنل بیمار

**وابستگی:** وظیفهٔ ۳ خدمت، پزشک، شعبه و زمان آزاد دارد.

**فایل‌ها:**
- تغییر: `apps/multi-clinic/src/db/schema.ts`, `.env.example` و `compose.yaml` — `patient_identities`, `patient_sessions`, `otp_challenges`, `appointments`, `appointment_requests` و قیود ظرفیت/سقف روزانه؛ شمارهٔ تماس با AES-256-GCM و `PATIENT_PHONE_ENCRYPTION_KEY` رمزگذاری و مقدار HMAC جدا با `PATIENT_PHONE_LOOKUP_SECRET` برای یکتایی/سهمیه نگهداری می‌شود.
- ایجاد: `apps/multi-clinic/src/lib/patients/phone.ts`, `otp.ts`, `session.ts`، `src/lib/notifications/sms-provider.ts` و `src/lib/appointments/booking.ts`.
- ایجاد: `apps/multi-clinic/src/app/api/patient/otp/request/route.ts`, `verify/route.ts`, `apps/multi-clinic/src/app/api/appointments/route.ts`, `appointment-requests/route.ts` و مسیرهای پنل بیمار.
- تغییر: صفحهٔ کلینیک/خدمت و workspace پذیرش برای انتخاب زمان، درخواست تماس و برنامهٔ روز.
- ایجاد: `patient-otp.test.mjs`, `booking-time.test.mjs`, `booking-concurrency.integration.test.mjs`, `patient-ownership.test.mjs` و migrationها.

**رابط‌ها:**
- `normalizeIranianMobile(raw): E164Mobile` شماره را نرمال و اعتبارسنجی می‌کند.
- `requestPatientOtp(mobile, purpose)` فقط HMAC کد را با `PATIENT_OTP_HASH_SECRET` ذخیره می‌کند؛ کد ۶ رقمی، انقضای ۵ دقیقه، مصرف یک‌باره، حداکثر ۵ تلاش در challenge و محدودیت درخواست سروری بر مبنای موبایل و IP مورداعتماد دارد.
- `verifyPatientOtp(mobile, code, purpose)` با compare ثابت‌زمان، challenge را اتمی مصرف و نشست بیمار revocable ایجاد می‌کند.
- `createOnlineBooking(input, verifiedPatient, idempotencyKey)` زمان را در تراکنش بررسی و رزرو می‌کند؛ قید یکتا روز بر اساس موبایل HMACشده و تاریخ `Asia/Tehran` در کل پلتفرم است. رزرو موفق سهمیهٔ همان روز را مصرف می‌کند، حتی اگر بعداً لغو شود. وضعیت‌های نوبت `pending_confirmation | confirmed | arrived | completed | cancelled_by_patient | cancelled_by_clinic | no_show | expired` هستند و هر نوبت timezone، policy، consent version و تاریخچهٔ وضعیت را نگه می‌دارد.
- `createAppointmentRequest(input)` درخواست تماس جدا با وضعیت `new | contacted | slot_proposed | converted | closed` می‌سازد و هیچ ظرفیتی را نگه نمی‌دارد.

- [ ] آزمون شکست‌خورده برای OTP درست/غلط/منقضی/مصرف‌شده، rate limit، replay، پیام غیرقابل‌شمارش حساب، و ساخت نشست قابل‌لغو بنویس.
- [ ] provider رابطی بساز که mock فقط در توسعه/آزمون مجاز باشد؛ در production بدون تنظیم provider، درخواست OTP و رزرو وابسته fail closed شوند. هیچ پیام واقعی ارسال نکن.
- [ ] آزمون شکست‌خورده برای نوبت‌های دو کلینیک در یک روز، عبور نیمه‌شب تهران، حد ظرفیت، idempotency و دو درخواست هم‌زمان برای آخرین slot بنویس. رزرو موفق سهمیهٔ همان روز را مصرف می‌کند حتی اگر بعداً لغو شود.
- [ ] جداول و APIهای بیمار را طوری پیاده کن که موبایل plaintext در log/audit نیاید؛ فقط نشست معتبر OTP می‌تواند نوبت همان بیمار را بخواند یا تغییر دهد.
- [ ] پنل رزرو خلاصهٔ نهایی، OTP، خطای زمان ناموجود، تلاش مجدد و شمارهٔ پیگیری را نمایش دهد؛ درخواست تماس هیچ‌وقت «قطعی» نشان داده نشود.
- [ ] پذیرش بتواند درخواست را ببیند، تماس را پیگیری کند، زمان پیشنهاد کند و فقط با پذیرفتن بیمار آن را به نوبت تبدیل کند.
- [ ] migration check، همهٔ آزمون‌های OTP/رزرو/مالکیت، lint و build را اجرا و ثبت کن.
- [ ] commit محلی با پیام `feat(multi-clinic): add verified patient booking`.

**معیار پذیرش:** رزرو بدون ساخت حساب شروع می‌شود، بدون OTP نهایی نمی‌شود، سقف یک نوبت روزانه در سطح کل سامانه رعایت می‌شود، رقابت slot ظرفیت اضافه نمی‌سازد و درخواست تماس رزرو محسوب نمی‌شود.

## وظیفهٔ ۵: پنل درمانی تخصص‌محور و دستیارهای AI محدود

**وابستگی:** وظایف ۳ و ۴؛ کنترل دسترسی بیمار/پزشک/پذیرش باید آزمون شده باشد.

**فایل‌ها:**
- تغییر: `apps/multi-clinic/src/db/schema.ts` — پرونده و یادداشت درمانی tenant-scoped، تاریخچهٔ تغییر و نوع تخصص؛ دادهٔ چارت دندان‌پزشکی در ماژول تخصصی جدا.
- ایجاد: `apps/multi-clinic/src/lib/clinical/access.ts`, `src/lib/clinical/records.ts`, `src/lib/assistant/policy.ts`, `tools.ts`, `confirmations.ts` و audit امن.
- ایجاد: APIهای پزشک و دستیار برای نقش‌های بیمار/پزشک/پذیرش و UI فارسی در workspaceهای مربوط.
- ایجاد: `clinical-access.test.mjs`, `assistant-safety.test.mjs` و migrationهای افزایشی.

**رابط‌ها:**
- `requireClinicalAccess(actor, patientId, clinicId, action)` فقط حداقل مجوز لازم را برای نوبت/عضویت فعال برمی‌گرداند.
- `getAssistantTools(role)` فقط ابزارهای مجاز همان نقش را عرضه می‌کند؛ مدل هیچ دسترسی مستقیم SQL/DB ندارد.
- عملیات نوشتن AI یک confirmation کوتاه‌عمر، یک‌بارمصرف و متصل به actor، role، tenant و payload hash می‌خواهد؛ سرور هنگام اجرا مجوز و وضعیت را دوباره بررسی می‌کند.

- [ ] آزمون شکست‌خورده ثابت کند بیمار A پروندهٔ بیمار B را نمی‌خواند، پذیرش یادداشت درمانی نمی‌بیند، پزشک فقط بیمار مجاز را می‌بیند و چارت دندان‌پزشکی برای تخصص دیگر نمایش داده نمی‌شود.
- [ ] دادهٔ درمانی را در جدول/endpoint جدا نگه دار و فقط پس از وجود عضویت/نوبت مجاز ارائه کن؛ عملیات مهم با actor، tenant و نوع عملیات ممیزی شوند، نه محتوای یادداشت.
- [ ] آزمون prompt injection، خروجی ابزار نامعتبر، نبود تأیید، confirmation منقضی، تغییر payload و لغو مجوز بین پیشنهاد و اجرا را بنویس.
- [ ] دستیار بیمار فقط خدمات عمومی و زمان خالی را توضیح دهد؛ دستیار پذیرش فقط عملیات مجاز صف/زمان‌بندی را راهنمایی کند؛ دستیار پزشک فقط اطلاعاتی را دریافت کند که پزشک در همان صفحه مجاز به دیدنش است.
- [ ] provider بیرونی بدون کلید server-only خاموش باشد؛ اطلاعات قابل‌شناسایی/بالینی به provider، telemetry یا log فرستاده نشود. هیچ اتصال زنده‌ای در این وظیفه فعال نشود.
- [ ] چک‌لیست آمادگی کلینیک را پیاده کن؛ فهرست عمومی می‌تواند کلینیک را نشان دهد اما رزرو فقط با شعبه، خدمت، پزشک، ساعت و سیاست معتبر فعال شود. مالک/مدیر فقط گزارش‌های تجمیعی کلینیک خود را ببیند.
- [ ] آزمون‌ها، migration check، lint و build را اجرا و ثبت کن.
- [ ] commit محلی با پیام `feat(multi-clinic): add scoped clinical workflows and assistants`.

**معیار پذیرش:** دادهٔ درمانی و چارت فقط در نقش/تخصص مجاز قابل‌دسترسی است؛ هر تغییر AI به تأیید صریح و مجوز تازه نیاز دارد؛ هیچ دادهٔ واقعی بیمار به مدل بیرونی نمی‌رود.

## وظیفهٔ ۶: آماده‌سازی و راهنمای عملیات VPS

**وابستگی:** وظایف کاربردی و migrationها تکمیل و بازبینی شده‌اند.

**فایل‌ها:**
- تغییر: `apps/multi-clinic/README.md`, `.env.example`, `compose.yaml`, `Dockerfile`.
- ایجاد: `apps/multi-clinic/src/app/api/ready/route.ts` برای آمادگی وابسته به DB؛ راهنمای پشتیبان/بازیابی در README باشد و هیچ scriptی بدون درخواست کاربر به VPS وصل نشود.
- تغییر: `apps/multi-clinic/src/db/migrations/` و metadata فقط از طریق Drizzle و پس از review.

- [ ] مستند اجرای محلی، متغیرهای لازم، ساخت مدیر اولیه، migration، پشتیبان/بازیابی، پایش و rollback را فارسی و بدون مقدار راز بنویس.
- [ ] readiness را از liveness جدا کن؛ در پاسخ health هیچ نشانی DB، credential یا جزئیات حساس نده.
- [ ] پایداری و دسترسی media volume، عدم انتشار port پایگاه داده، اجرای non-root و محدودیت secrets در Compose را بررسی کن.
- [ ] build کانتینر و بررسی ایستا را فقط در محیط محلی اجرا کن؛ به VPS یا دامنه وصل نشو.
- [ ] گزارش دقیق checkها و باقیمانده‌ها را در README ثبت و commit محلی کن.

**معیار پذیرش:** اپ به‌صورت مستقل از ریشه قابل اجراست؛ دستورهای VPS، migration و بازیابی روشن هستند؛ هیچ دامنه، DNS، secret یا استقرار واقعی تغییر نمی‌کند.

## بازبینی نهایی کل برنامه

- [ ] هر چهار مشخصات مادر/جزئی با taskهای بالا پوشش دارند؛ موارد حقوقی، ارائه‌دهندهٔ پیامک/ایمیل، storage ابری و برند نهایی به‌عنوان تصمیم‌های باز ثبت می‌شوند.
- [ ] آزمون‌های کل اپ، lint، typecheck، migration check و build در مخزن واقعی اجرا شوند؛ موارد ردشده یا نیازمند DB مجزا دقیق گزارش شوند.
- [ ] بازبینی امنیتی مستقل از عامل دیگر انجام شود؛ برش بین tenantها، دسترسی بیمار، OTP، بارگذاری فایل، AI write confirmation و rate limit بررسی شود.
- [ ] تغییرات فقط در پوشهٔ اپ جدید بمانند؛ سپس branch آمادهٔ بازبینی و push نهایی به GitHub شود. انتشار و تنظیم Cloudflare به اقدام بعدی کاربر موکول است.

## خارج از این برنامه

فعال‌سازی واقعی پیامک/ایمیل/AI، اتصال پرداخت/بیمه/تقویم، انتقال دادهٔ واقعی، ادعای انطباق حقوقی یا FHIR، تغییر VPS/DNS/Cloudflare، انتشار عمومی و استفادهٔ بالینی تا پیکربندی و بازبینی جداگانه انجام نمی‌شوند.
