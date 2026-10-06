# ClinicAI Security Remediation Report

## STATUS

**VERIFIED — اصلاح‌ها در دروازهٔ نهایی نرم‌افزاری تأیید شدند؛ بررسی‌های staging/production همچنان باقی‌اند.**

تاریخ: ۶ اکتبر ۲۰۲۶. هیچ ادغام، push، استقرار، استفاده از بیمار واقعی یا فراخوانی سرویس واقعی انجام نشده است. مرحلهٔ بعد، بازبینی مستقل مجدد و تصمیم مالک محصول است.

## BRANCH / COMMIT

- ورک‌تری: `C:\Users\Yashilsystem\AppData\Local\Temp\ClinicAI-phase9-assistant`
- شاخه: `codex/phase9-assistant`
- commit شروع: `abf00c7c946196bdf118c31eeb26a1c51e7c9bd5`
- commit نهایی: ساخته نشده؛ تغییرهای این مأموریت در working tree باقی مانده‌اند.
- main ادغام یا تغییر داده نشده است. فایل مستندات untracked قبلی در checkout اصلی دست‌نخورده باقی مانده است.

## FIXED FINDINGS

تمام ۱۲ مورد در کد شروع **CONFIRMED** بودند. موارد امنیتی فقط از روی گزارش قبلی پذیرفته نشدند؛ تست‌های بازتولید پیش از اصلاح اجرا شدند.

| مورد | اصلاح دقیق و فایل‌های اصلی | تست رگرسیون |
|---|---|---|
| P0 دسترسی ناشناس | احراز هویت پیش از خواندن در `src/lib/queries/patients.ts`, `appointments.ts`, `dashboard.ts`; مالکیت بیمار در `patient-portal.ts`; فهرست پزشکان فقط برای نشست معتبر کارکنان/بیمار | `staff-auth-security.test.mjs`, `protected-http.integration.test.mjs` |
| P1 نشست کارکنان | `src/lib/session.ts`: cookie امضاشدهٔ token تصادفی با issuedAt/expiresAt، ذخیرهٔ hash و انقضا/ابطال در DB، بررسی حساب فعال و fingerprint رمز؛ logout action و `src/app/api/auth/logout/route.ts` هر دو نشست را باطل می‌کنند؛ migration `0004_staff_sessions.sql` | `staff-auth-security.test.mjs`, `auth-db.integration.test.mjs`, HTTP/RSC replay |
| P1 اتصال رزرو | `src/lib/queries/availability.ts` executor دریافت می‌کند؛ `src/app/actions/patient-booking.ts`, `appointments.ts` و ابزار دستیار tx را ارسال می‌کنند؛ timeout اتصال/قفل/statement در `src/db/index.ts` | `booking-db.integration.test.mjs`: ۱۰ رزرو هم‌زمان با pool دو اتصال، یک برنده و بدون اتصال عمومی دوم |
| P1 رقابت تأیید | `src/lib/assistant/tools/writes.ts`: قفل هدف با ترتیب مشترک، خواندن پیش‌نمایش داخل تراکنش serializable، تطبیق hash، مصرف تأیید، mutation و ممیزی در همان تراکنش؛ rollback در شکست | `booking-db.integration.test.mjs`: تغییر درست پیش از شروع تراکنش، شکست عمدی ممیزی، rollback و retry/replay؛ تست‌های تأیید قبلی حفظ شده‌اند |
| P1 عبور از قواعد نوبت | `src/lib/appointment-rules.ts` و `appointment-mutation-policy.ts` سیاست مشترک وضعیت/پذیرش؛ مصرف در UI actions و ابزارهای دستیار | `appointment-rules.test.mjs`, `booking-db.integration.test.mjs`: وضعیت نهایی، پذیرش پس از پیشنهاد، لغو و جابه‌جایی ممنوع |
| P1 چرخهٔ میکروفون | `src/components/assistant/use-assistant-voice.ts`: cleanup هنگام unmount، توقف tracks/context/nodes/playback، abort درخواست، آزادسازی URL و generation guard برای مجوز/پاسخ دیرهنگام | `assistant-voice-lifecycle.test.mjs`: ۱۱ مورد شامل Escape، close، unmount، permission و upload race؛ همگی روی نسخهٔ شروع شکست خوردند |
| P1 سوءاستفاده از ورود | `src/lib/auth-rate-limit.ts` محدودیت اتمیک DB در سطح جریان/حساب و IP مورد اعتماد اختیاری؛ `auth.ts`, `patient-auth.ts` محدودیت طول و تلاش؛ hashing غیرمسدودکننده در `password.ts`; فعال‌سازی در `patient-access-token.ts` اعتبار token را زیر قفل پیش از hashing بررسی می‌کند | `auth-abuse.test.mjs`, `auth-db.integration.test.mjs`: حد مشترک تلاش، صفر hashing برای token نامعتبر، تنها یک hashing/فعال‌سازی در رقابت |
| P2 پایان پیش‌نمایش | `writes.ts` از startAt/endAt همان slot جدید استفاده می‌کند | `booking-db.integration.test.mjs` |
| P2 بازهٔ چند هفته‌ای | `availability.ts` تمام روزهای محلی بازه را تا سقف ۹۰ روز پیمایش می‌کند | `booking-db.integration.test.mjs`: ۱۵ روز و عبور از ماه |
| P2 ورودی اختیاری ابزار | `writes.ts` note/reason حذف‌شده را مطابق قرارداد موجود به مقدار خالی تبدیل می‌کند؛ نوع نامعتبر همچنان رد می‌شود | `assistant-write-tools.test.mjs`: minimum-valid و invalid input |
| P2 مصرف سرویس | `src/lib/assistant/provider-limits.ts` و سه route متن/گفتار: بودجهٔ مشترک کاربر، admission اتمیک DB، سقف جهانی/کاربر، تشخیص تکرار ID/محتوا، lease/expiry، لغو و آزادسازی پس از پایان عملیات؛ migration `0005_assistant_provider_limits.sql` | `assistant-provider-limits.test.mjs`, `assistant-provider-limits-db.test.mjs`: provider ساختگی، قطع درخواست، timeout، ۲۰ admission رقابتی، تکرار و بازیابی lease |
| P3 ساعت تست | `createAssistantWriteTools` ساعت تزریقی می‌پذیرد؛ تست‌های رزرو به زمان واقعی تقویم وابسته نیستند | `assistant-write-tools.test.mjs`: ساعت ثابت ۲۰۳۵ و رد نوبت گذشته نسبت به همان ساعت |

فایل‌های acceptance قبلی صرفاً با قرارداد جدید آماده‌سازی داخل تراکنش هماهنگ شدند؛ assertهای نقش، عدم mutation پیش از تأیید و یک‌بارمصرف بودن تضعیف نشدند.

## AUTHENTICATION SECURITY

- cookie غایب، جعلی، malformed، امضای دست‌کاری‌شده و منقضی اطلاعات محافظت‌شده را دریافت نمی‌کند.
- در build تولیدی، هشت مسیر کارکنان در HTTP و RSC، از جمله body پاسخ redirect، بررسی شدند. ورود معتبر همان اطلاعات ساختگی را نمایش داد و کنترل مثبت بود.
- حساب غیرفعال/حذف‌شده و cookie کپی‌شده پس از HTTP logout رد شدند.
- تغییر رمز، fingerprint نشست قبلی را نامعتبر می‌کند؛ تابع ابطال همهٔ نشست‌های کاربر برای رویداد امنیتی وجود دارد.
- محدودیت تلاش در PostgreSQL بین processها مشترک است. `AUTH_TRUST_PROXY=true` فقط با proxy که X-Forwarded-For را بازنویسی می‌کند مجاز است؛ پیش‌فرض false است.
- rollout نشست جدید نیازمند migration پیش از سرویس و ورود مجدد کارکنان است؛ cookieهای نسخهٔ قدیمی پذیرفته نمی‌شوند.

## DATABASE / BOOKING

- بررسی ظرفیت در تراکنش، از همان اتصال استفاده می‌کند؛ با pool دو اتصال، ده درخواست رقابتی تکمیل شدند و فقط یکی slot مشترک را گرفت.
- سیاست وضعیت نهایی و check-in برای UI و دستیار مشترک است. محدودیت نقش UI تغییر نکرده است.
- mutationهای حساس، پیش‌نمایش جاری را زیر قفل بررسی می‌کنند. تعارض serialization بدون تکرار خودکار mutation رد می‌شود؛ وضعیت متفاوت نیازمند پیشنهاد جدید است.
- شکست ممیزی در PostgreSQL آزمایشی، هم تغییر و هم مصرف تأیید را rollback کرد؛ retry معتبر یک بار اجرا شد.
- migrationهای جدید فقط جدول/ایندکس نشست و محدودیت provider اضافه می‌کنند؛ پرونده‌ها و نوبت‌های موجود را تغییر نمی‌دهند.
- محدودیت جدید روی نوبت‌های موجود اضافه نشده: پیشنهاد دفاع تکمیلی `CHECK(end_at > start_at) NOT VALID` پس از بررسی staging و سپس VALIDATE است. exclusion constraint هم‌پوشانی به بررسی دادهٔ موجود/extension نیاز دارد؛ مهاجرت آن بدون این شواهد ایجاد نشد. مسیرهای برنامه اکنون قفل و بررسی ظرفیت دارند.

## AI SAFETY

- بیمار فقط ابزارهای مجاز خودش را دارد و شناسهٔ بیمار از نشست می‌آید؛ پزشک و منشی دسترسی بالینی تأییدشده را حفظ کرده‌اند.
- تأیید به کاربر، نقش، ابزار و payload متصل است؛ replay، تغییر payload و تأیید قدیمی پذیرفته نمی‌شوند.
- مدل به SQL، دیتابیس مستقیم یا credentials دسترسی ندارد.
- حد پیش‌فرض provider: ۲۰ درخواست کاربر در ۶۰ ثانیه، ۸ عملیات جهانی و ۲ عملیات کاربر؛ تکرار محتوا/ID در ۶۰ ثانیه رد می‌شود. تنظیم‌ها در `.env.example` مستندند.
- lease ۳۵ ثانیه‌ای، لغو قبل از آن و نگه‌داشتن ظرفیت تا پایان cleanup دارد. خطای DB admission مانع فراخوانی provider می‌شود. تنها hashهای محدودیت ذخیره می‌شوند، نه متن/صوت خام.
- سقف پولی نهایی باید در حساب ارائه‌دهنده نیز تنظیم شود.

## VOICE PRIVACY

Escape و بستن پنل هر دو باعث unmount و cleanup hook می‌شوند. مجوز دیرهنگام نمی‌تواند ضبط تازه‌ای در پنل بسته شروع کند؛ لغو هنگام بستن context مانع upload می‌شود. پاسخ دیرهنگام transcription/TTS نادیده گرفته می‌شود و منابع playback آزاد می‌شوند.

تست‌ها hook و callbackهای واقعی را با محیط browser/React ساختگی اجرا کردند؛ میکروفون سخت‌افزاری و گفتار زنده آزمایش نشدند.

## TESTS

- شمار قبلی: ۶۹.
- شمار نهایی در اجرای کامل همراه محیط‌های integration: **۱۴۳ از ۱۴۳ موفق، صفر شکست، صفر skip**.
- تست‌های دیتابیس فقط با `CLINICAI_TEST_DATABASE_URL` برای localhost و نام دیتابیس با پسوند `_test` فعال می‌شوند.
- تست HTTP همچنین به `CLINICAI_TEST_HTTP_URL` محلی و همان SESSION_SECRET ساختگی سرور نیاز دارد. ابتدا build/start محلی با provider/SMS خاموش و migration روی DB مستقل انجام شود، سپس `npm test` اجرا شود.
- بدون این تنظیمات، integrationها عمداً skip می‌شوند؛ موفقیت آن اجرای کوتاه‌تر به‌معنای تأیید integration نیست.

## VERIFICATION

| بررسی | نتیجه |
|---|---|
| TypeScript، بدون incremental | موفق |
| Lint کامل | موفق |
| کل تست‌ها با PostgreSQL/HTTP مستقل | ۱۴۳/۱۴۳ موفق |
| build تولیدی پیش‌فرض Turbopack | موفق با تنظیمات ساختگی |
| HTTP/RSC کارکنان و پرتال بیمار | موفق؛ بدون افشای نشانگرهای اطلاعات ساختگی |
| migration در DB آزمایشی مستقل | موفق |
| Drizzle schema | بدون اختلاف؛ migration جدیدی تولید نشد |

## SECURITY CHECK

### محدودیت بررسی نهایی

در اجرای نهایی پس از هماهنگ‌سازی schema و snapshotها، کل تست‌ها **۱۴۳/۱۴۳ بدون شکست یا skip**، TypeScript، lint و build تولیدی موفق شدند. آزمون HTTP/RSC هم مسیرهای کارکنان و نشست‌های بیمار را با دادهٔ ساختگی بررسی کرد. Drizzle هیچ migration دیگری پیشنهاد نداد؛ `git diff --check` نیز خطایی نداشت و فقط هشدار تبدیل LF به CRLF دیده شد.

این مأموریت commit یا stage ایجاد نکرد. `.env.local` tracked نیست؛ تنها `.env.example` با placeholder/default عمومی tracked است. جست‌وجوی الگوهای کلید واقعی OpenAI/GitHub/private-key در مسیرهای مرتبط نتیجه نداشت. کلید واقعی یا اتصال دیتابیس واقعی وارد تغییرها نشده است؛ تست‌ها فقط از credentials/نشانه‌های ساختگی استفاده کردند.

## REMAINING RISKS

**Code blockers:** در دامنهٔ اصلاح‌شده، مورد P0/P1 حل‌نشده در مرور تکمیلی مشاهده نشد؛ بازبینی مستقل بعدی همچنان شرط تصمیم ادغام است.

**Staging/VPS:** migration روی محیط هدف، backup و آزمون restore، HTTPS، reverse proxy و هدر IP معتبر، پایش، محدودیت شبکه/منابع، پاک‌سازی دوره‌ای نشست‌های منقضی و rollback باقی است. global auth budget می‌تواند هنگام حمله ورود مشروع را موقتاً محدود کند؛ حفاظت proxy نیز لازم است.

**External/manual:** کیفیت فارسی، موبایل/میکروفون واقعی، تأخیر، منطقه و دسترسی حساب، قرارداد پردازش اطلاعات سلامت، نگه‌داری داده و بودجهٔ ارائه‌دهنده هنوز بررسی زنده نشده‌اند. SMS/n8n خاموش می‌ماند. هیچ ادعای آمادگی برای بیمار واقعی وجود ندارد.

## READY FOR INDEPENDENT RE-REVIEW?

**YES.** تغییرها برای بازبینی مجدد آماده‌اند؛ این گزارش مجوز merge، push یا deployment نیست.
