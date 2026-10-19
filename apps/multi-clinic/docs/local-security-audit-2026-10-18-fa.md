# بررسی امنیتی محلی — ۱۸ اکتبر ۲۰۲۶

دامنهٔ این بررسی کد برنامه و تست‌های محلی جداشده در PGlite بود. به سرویس زنده حمله‌ای نشد و ایمیل یا پیامک واقعی ارسال نشد. هیچ بسته‌ای نصب یا ارتقا داده نشد.

## یافته‌های اصلاح‌شده

### ۱. رشد بی‌حد سطل‌های محدودسازی بازیابی رمز با تغییر ایمیل — شدت متوسط

سرویس درخواست بازیابی فقط سهمیهٔ هر ایمیل را کنترل می‌کرد. تغییر ایمیل در هر درخواست باعث ایجاد رکورد جدید محدودسازی و جست‌وجوی حساب می‌شد. تست با ۱۱۱ ایمیل ساختگی، ۱۱۱ جست‌وجوی حساب را قبل از اصلاح ثبت کرد؛ انتظار سقف ۱۰۰ باعث شکست تست شد. این یافته مربوط به مصرف منابع و امکان سوءاستفاده از ارسال بازیابی برای چندین حساب است؛ دسترسی به حساب اثبات نشد.

اصلاح: سهمیهٔ مجموع ۱۰۰ درخواست در ۱۵ دقیقه پیش از ساخت سطل ایمیل و جست‌وجوی حساب، به‌اضافهٔ سهمیهٔ ۱۰ درخواست برای IP در حالت پراکسی مورد اعتماد. سقف سه ارسال برای هر ایمیل و پاسخ عمومی یکسان حفظ شده است. بدون پراکسی مورد اعتماد، هدر ساختگی IP سهمیهٔ جدید نمی‌سازد. سقف عمومی می‌تواند هنگام حمله دسترسی کاربران واقعی را هم موقتاً محدود کند؛ برای استقرار باید با ظرفیت و پایش هماهنگ شود.

فایل‌ها:

- `src/lib/auth/password-recovery.ts`
- `src/app/api/auth/password-recovery/route.ts`
- `tests/password-recovery-request-budget.test.mjs`

### ۲. صدور نشست دارای MFA پس از ابطال نشست مبدأ حین فعال‌سازی — شدت متوسط

مسیر فعال‌سازی MFA ابتدا نشست را می‌خواند، تأیید MFA را در تراکنشی جدا انجام می‌داد و سپس بدون بررسی مجدد نشست مبدأ، نشست ارتقایافته می‌ساخت. تست پس از خواندن هویت و پیش از تراکنش تأیید، نشست را مانند خروج یا بازیابی رمز باطل کرد. پیش از اصلاح پاسخ ۲۰۰ و نشست جدید صادر شد؛ تست با انتظار ۴۰۰ شکست خورد. سوءاستفاده نیازمند نشست مدیر در فرایند فعال‌سازی و کد معتبر همان راه‌اندازی است.

اصلاح: بررسی فعال‌بودن و انقضای نشست مبدأ با قفل آن، فعال‌سازی MFA، صدور نشست جدید و ابطال نشست قبلی اکنون در یک تراکنش انجام می‌شود. ترتیب قفل کاربر، نشست، MFA با جریان بازیابی رمز سازگار است. امضای قبلی `confirmMfaEnrollment(userId, code)` برای فراخوان‌های موجود حفظ شده است.

فایل‌ها:

- `src/lib/auth/mfa.ts`
- `src/app/api/auth/mfa/route.ts`
- `tests/mfa-enrollment-session-revocation.test.mjs`

## شواهد آزمون

همهٔ فرمان‌ها از پوشهٔ `apps/multi-clinic` اجرا شدند:

```powershell
node --conditions=react-server --import tsx --test tests/password-recovery-request-budget.test.mjs tests/staff-password-recovery.test.mjs tests/password-reset-abuse.integration.test.mjs
```

نتیجه: ۳ موفق، صفر شکست، صفر ردشده. تست جدید پیش از اصلاح با ۱۱۱ به‌جای ۱۰۰ جست‌وجو شکست خورد.

```powershell
node --conditions=react-server --import tsx --test tests/mfa-enrollment-session-revocation.test.mjs tests/platform-admin-mfa.test.mjs tests/mfa-lock-order.integration.test.mjs tests/login-issuance.test.mjs
```

نتیجه: ۴ موفق، صفر شکست، صفر ردشده. تست جدید پیش از اصلاح با پاسخ ۲۰۰ به‌جای ۴۰۰ شکست خورد. تست قبلی MFA مسیر موفق، کد یک‌بارمصرف و بازیابی را نیز پوشش می‌دهد.

```powershell
node --conditions=react-server --import tsx --test tests/host-policy.test.mjs tests/security-policy.test.mjs tests/security-headers.test.mjs tests/tenant-access.test.mjs tests/staff-revocation.test.mjs tests/google-protocol.test.mjs tests/clinic-media.test.mjs tests/auth-request-gates.test.mjs tests/pwa.test.mjs
```

نتیجه: ۱۴ موفق، صفر شکست، صفر ردشده. پوشش شامل مرز کلینیک و نقش، ابطال مجوز، Origin میزبان‌های هم‌سایت، سیاست nonce، هدرها، JWT گوگل، محتوای رسانهٔ نامعتبر، سهمیهٔ ورود و کش سرویس‌ورکر بود.

## وابستگی‌ها و ریسک باقی‌مانده

`npm audit --omit=dev --json`: صفر هشدار شناخته‌شده برای وابستگی‌های تولید در زمان بررسی.

`npm audit --json`: پنج بسته با شدت high گزارش شدند که همگی از یک هشدار ریشه‌ای `braces <=3.0.3` در زنجیرهٔ ابزار توسعهٔ `eslint-config-next → @next/eslint-plugin-next → fast-glob → micromatch → braces` ناشی می‌شوند. طبق [هشدار رسمی GitHub GHSA-vfj7-8cjw-p6xm](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm)، نسخهٔ اصلاح‌شده‌ای هنگام بررسی منتشر نشده است. مسیر بهره‌برداری از ورودی HTTP برنامه به این ابزار توسعه اثبات نشد. پیشنهاد خودکار npm برای تنزل پیکربندی lint به Next 14 اعمال نشد.

راهنمای مبنا: [OWASP Forgot Password Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html) برای محدودسازی درخواست و حفظ پاسخ عمومی، و مستندات Route Handlers همراه نسخهٔ نصب‌شدهٔ Next.

این بررسی ممیزی جامع، آزمون نفوذ مستقل یا اثبات نبود آسیب‌پذیری نیست. رفتار قفل‌ها در PostgreSQL واقعی، تنظیم پراکسی در محیط عملیاتی، تحویل واقعی OAuth/ایمیل/پیامک، TLS عملیاتی، و آزمون فشار شبکه در این بخش اجرا نشدند. تست‌های PGlite شاهد محلی برای ترتیب عملیات و بازبینی اختیار هستند؛ جای آزمون هم‌زمانی PostgreSQL واقعی را نمی‌گیرند.

## پیگیری: هم‌زمانی MFA در PostgreSQL واقعی

محدودیت ذکرشده دربارهٔ قفل‌های واقعی، برای مسیر جدید تأیید MFA با اجرای فایل `tests/mfa-enrollment-postgres-concurrency.test.mjs` رفع شد. هر اجرا نام اتصال محلی با نشانگر صریح `/clinicai_concurrency_test` را کنترل می‌کند، دیتابیس موقت مستقلی با نام تصادفی `clinicai_mfa_test_…` می‌سازد، migrationها را همان‌جا اعمال و در پایان همان دیتابیس را حذف می‌کند. دیتابیس برنامه هدف تست یا حذف نبوده است.

چهار سناریو روی اتصال‌های مستقل PostgreSQL اجرا شدند:

- ابطال نشست مبدأ در تراکنشی که قفل آن را نگه داشته است؛ انتظار واقعی تأیید MFA روی قفل نشست از `pg_stat_activity` دیده می‌شود. پس از commit ابطال، تأیید رد می‌شود؛ MFA فعال نمی‌شود و نشست ارتقایافته یا رویداد فعال‌سازی ساخته نمی‌شود.
- منقضی‌شدن نشست هنگام همین انتظار؛ تأیید پس از commit رد می‌شود. دادهٔ ساختگی زمان ایجاد نیز با قید `expires_at > created_at` سازگار است.
- دو تأیید هم‌زمان برای یک نشست معتبر؛ انتظار تأیید اول روی نشست و انتظار تأیید دوم روی کاربر مشاهده می‌شود. فقط یکی موفق می‌شود، دقیقاً یک نشست دارای MFA و یک رویداد فعال‌سازی ساخته می‌شود و نشست قبلی باطل می‌شود. اجرای این سناریو بدون deadlock تمام شد.
- خطای عمدی هنگام آخرین مرحلهٔ ابطال نشست قبلی، با trigger مخصوص همان دیتابیس موقت؛ فعال‌سازی MFA، رویداد audit و نشست جدید همگی rollback می‌شوند و نشست قبلی فعال می‌ماند.

فرمان اجرای هدفمند با بارگذاری خصوصی اتصال از فایل محلی و بدون چاپ آن:

```powershell
node --input-type=module -e 'import {config} from "dotenv"; import {spawnSync} from "node:child_process"; config({path:".env.local",quiet:true}); const target=new URL(process.env.DATABASE_URL); target.pathname="/clinicai_concurrency_test"; const result=spawnSync(process.execPath,["--conditions=react-server","--import","tsx","--test","--test-concurrency=1","tests/mfa-enrollment-postgres-concurrency.test.mjs"],{env:{...process.env,DATABASE_URL:undefined,LOCAL_TEST_DATABASE_URL:target.href},stdio:"inherit"}); process.exitCode=result.status;'
```

نتیجهٔ اجرای نهایی: **۵ تست TAP موفق** شامل یک تست والد و چهار سناریوی داخلی؛ صفر شکست و صفر ردشده، exit code برابر صفر. بررسی جداگانهٔ `pg_database` پس از اجرا تعداد دیتابیس‌های باقی‌مانده با پیشوند این fixture را صفر گزارش کرد. دو تلاش اولیه فقط به ناسازگاری fixture با قید یک مدیر پلتفرم و قید زمان انقضای نشست برخورد کردند؛ دادهٔ تست اصلاح شد و تغییری در کد محصول لازم نبود.

در این پیگیری فقط فایل تست جدید و این گزارش تغییر کردند. تست فشار طولانی، تمامی درهم‌تنیدگی‌های تراکنش، پراکسی/TLS عملیاتی و تحویل واقعی سرویس‌های خارجی همچنان پوشش داده نشده‌اند. نبود deadlock در سناریوهای اجراشده، اثبات نبود آن در تمامی شرایط نیست.
