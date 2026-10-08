# گزارش تکمیل قابلیت‌های باز و دروازه‌های امنیتی ClinicAI

**تاریخ:** ۸ اکتبر ۲۰۲۶
**شاخه:** `codex/public-patient-booking`
**مبنای کار:** commit `110712ee2d0012e44903054fba64ebfb5bb44125`
**دامنه:** تکمیل فازهای مأموریت ClinicAI؛ بدون seed/reset مخرب، بدون دسترسی به DB اصلی یا دادهٔ واقعی بیمار، بدون deploy.

## خلاصهٔ فازها

| فاز | وضعیت | شواهد | Commit |
|---|---|---|---|
| ۱. امنیت چندکلینیکی | **PARTIAL — گیت فعال‌سازی بسته است** | آزمون دو کلینیک برای خواندن پروفایل، نوشتن نمودار، دستیار، زمان‌بندی، تعویض کلینیک و ابطال نشست با عضویت/کلینیک معلق سبز شد. ممیزی سرتاسری همهٔ endpointها و constraints دیتابیس محیط مقصد تکمیل نشده؛ `CLINICAI_TENANT_ENFORCEMENT_READY=false` باقی ماند. | `76a75e1` |
| ۲. دعوت پزشک/منشی | **PARTIAL — منطق/آزمون سبز، تحویل زنده مسدود** | دعوت owner-only، توکن تصادفی single-use با ذخیرهٔ hash، انقضا/ابطال، تطبیق ایمیل، پذیرش حساب موجود/ساخت حساب جدید، عضویت اتمیک، جلوگیری از replay و UI فارسی RTL. ایمیل فقط به webhook پیکربندی‌شده ارسال می‌شود؛ تحویل واقعی تأیید نشده. | `76a75e1` |
| ۳. سوپرادمین | **PARTIAL — مدیریت پلتفرم با دامنهٔ محدود** | نشست جدا و قابل‌ابطال، کنترل server-side نقش، `/platform`، فهرست کلینیک/کارکنان/عضویت و رخدادهای امنیتی، تعلیق کلینیک و ابطال نشست‌ها، bootstrap یک‌بارهٔ CLI. خلاصهٔ پشتیبانی فقط metadata/count دارد و پروندهٔ بیمار را نشان نمی‌دهد؛ دسترسی درمانی/impersonation پیاده نشده است. | `76a75e1` |
| ۴. OTP/بازیابی/n8n | **MOCK VERIFIED / LIVE BLOCKED** | آزمون‌های موجود و کامل‌شدهٔ OTP و بازیابی ایمیلی کارکنان/پیامکی بیماران سبز؛ rate limit، انقضا، تلاش محدود، مصرف یک‌باره و ابطال نشست‌ها بررسی شد. هیچ پیام واقعی ارسال نشد؛ credential/webhook زنده موجود یا آزمایش نشد. | `76a75e1` |
| ۵. امنیت وابستگی | **PARTIAL** | Next.js و eslint-config-next به 16.3.8 ارتقا یافتند؛ advisory رسمی آن را شامل اصلاحات امنیتی می‌داند. `npm audit --omit=dev --audit-level=high`: صفر آسیب‌پذیری. کل audit: ۹ هشدار وابستگی‌های توسعه‌ای/انتقالی (۵ High، ۴ Moderate)؛ برای جلوگیری از downgrade ناسازگار اعمال `audit fix --force` نشد. | `76a75e1` |
| ۶. حریم خصوصی و عملیات | **PARTIAL — چک‌لیست اضافه شد** | ممیزی امنیت به‌روز و [چک‌لیست عملیاتی](docs/operational-readiness-fa-IR.md) برای backup/restore، نگه‌داری/حذف، پایش/رخداد، providerها و گیت‌های production افزوده شد. تصمیم‌های مالک/زیرساخت باز هستند. | `76a75e1` |
| ۷. پذیرش نهایی | **VERIFIED WITH LIMITATIONS** | TypeScript، ESLint، build، migration/schema checks و suite کامل سبز؛ browser/mobile/manual accessibility و تست HTTP زنده اجرا نشده‌اند. | `76a75e1` |

## فایل‌ها و تغییرهای اصلی

- افزودن migration افزایشی `0015_platform_sessions.sql`، schema، snapshot و journal؛ روی DB محلی آزمایشی جدا اجرا شد.
- افزودن نشست مستقل سوپرادمین، ورود جدا، bootstrap یک‌باره با ایمیل صریح اپراتور و ابطال نشست هنگام reset رمز کارکنان.
- افزودن مدیریت دعوت کارکنان، ارسال fail-closed ایمیل از n8n، صفحهٔ `/team` و پذیرش دعوت از `/join`.
- افزودن داشبورد `/platform`، مسیر خلاصهٔ پشتیبانی فقط‌خواندنی `/platform/access/[clinicId]`، سیاست مسیر و آزمون دسترسی.
- افزودن آزمون جداسازی دو کلینیک و اصلاح fixtureهای integration قبلی تا مطابق tenant context فعال باشند.
- به‌روزرسانی ممیزی استانداردهای وب و افزودن راهنمای آمادگی عملیاتی فارسی.
- ارتقای manifest و lockfile برای Next.js 16.3.8 و ابزار lint هم‌نسخه.

## نتایج تأیید

- `npm test`: **۱۸۵ passed، ۰ failed، ۱ skipped**. تنها skip آزمون HTTP/RSC است که نیازمند سرور محلی مستقل است.
- `npm run lint`: موفق.
- `npx tsc --noEmit`: موفق.
- `npm run build`: موفق؛ مسیرهای `/platform`, `/platform/login`, `/platform/access/[clinicId]`, `/team`, `/join` تولید شدند.
- `npx drizzle-kit check`: موفق.
- `npm run db:migrate`: موفق روی `clinic_ai_codex_test` محلیِ جدا؛ داده‌ها synthetic بودند.
- `npm audit --omit=dev --audit-level=high`: **۰ آسیب‌پذیری production**.
- `npm audit`: ۹ هشدار در زنجیرهٔ توسعه/انتقالی؛ باید جداگانه و بدون downgrade نسخه‌های عمده triage شوند.
- migrationهای 0015 و تغییرها روی دیتابیس اصلی/تولید اعمال نشدند. seed مخرب، reset، push اجباری و deploy اجرا نشد.

## وضعیت پذیرش

| کنترل | نتیجه |
|---|---|
| جداسازی tenant | **PARTIAL** — تست‌های دو کلینیک سبز؛ فعال‌سازی tenant همچنان ممنوع تا ممیزی کامل endpointها و constraints مقصد. |
| دعوت کارکنان | **PARTIAL** — چرخهٔ کد و integration تأیید؛ ارسال واقعی ایمیل نیازمند webhook معتبر و آزمون owner است. |
| سوپرادمین | **PARTIAL** — سطح مدیریت metadata تکمیل؛ هیچ دسترسی پنهان به دادهٔ درمانی داده نمی‌شود. bootstrap عملیاتی عمداً اجرا نشده است. |
| OTP/n8n | **MOCK VERIFIED / LIVE BLOCKED** — پیام واقعی ارسال نشده است. |
| وابستگی‌ها | **PARTIAL** — production audit پاک؛ آسیب‌پذیری‌های dev باقی‌اند. |
| آمادگی deploy | **NO** — tenancy خاموش؛ پیام‌رسانی زنده، backup/restore، retention، مانیتورینگ، تست HTTP/browser و بررسی حریم خصوصی/provider باز است. |

## تصمیم‌ها و گام‌های باز

1. مالک پیش از اجرا، backup رمزگذاری‌شده، retention و زمان‌بندی حذف/restore را برای محیط مقصد تعیین و تمرین کند.
2. بعد از ممیزی همهٔ route/action و طرح constraints چندکلینیکی، migrationها روی clone مقصد با مالکیت دادهٔ تأییدشده تمرین شوند؛ سپس دربارهٔ بازکردن flag تصمیم گرفته شود.
3. اپراتور credentials و قرارداد webhook n8n را در secret manager تنظیم کند و ارسال آزمایشی بدون دادهٔ سلامت را ثبت کند.
4. زنجیرهٔ هشدارهای `eslint-config-next`/`fast-glob`/`micromatch` و `drizzle-kit`/`esbuild` با نسخه‌های سازگار اصلاح یا در backlog امنیت ثبت شود.
5. bootstrap سوپرادمین را اپراتور فقط با ایمیل صریح حساب owner فعال از خط فرمان اجرا کند.

**خلاصهٔ فایل ممیزی:** [docs/standards-audit-fa-IR.md](docs/standards-audit-fa-IR.md)
**خلاصهٔ عملیات:** [docs/operational-readiness-fa-IR.md](docs/operational-readiness-fa-IR.md)


