# شبکه سلامت — راهنمای اپ مستقل چندکلینیکی

> **نصب روی VPS تازه:** [راهنمای مرحله‌به‌مرحلهٔ فارسی](docs/manual-vps-install-fa.md) را بخوانید. این راهنما مرجع نصب دستی است؛ گزارش‌های استقرار پایین تاریخی‌اند و به معنای فعال‌بودن VPS قبلی نیستند.

سرور جایگزین در ۱۶ اکتبر نصب و درخواست مطب از خود مرورگر ثبت شد؛ [گزارش نصب و موارد باقی‌مانده](docs/live-deployment-191-2026-10-16-fa.md) را بخوانید. VPS روز قبل حذف شده و [گزارش قبلی](docs/live-deployment-2026-10-15-fa.md) تاریخی است. [راهنمای ثبت‌نام و ورود مدیر](docs/registration-and-admin-access-fa.md) پیش‌نیازهای سرویس‌ها را توضیح می‌دهد.

تمام دستورهای این راهنما از پوشهٔ `apps/multi-clinic/` اجرا می‌شوند. این اپ قفل وابستگی، دیتابیس، build و Compose مستقل دارد؛ پروژهٔ Clinic AI در ریشه برای اجرای آن لازم نیست. زبان پیش‌فرض فارسی و RTL است؛ لحظه‌ها UTC ذخیره و روز رزرو بر مبنای `Asia/Tehran` محاسبه می‌شود.

وضعیت اجرای واقعی VPS آزمایشی در [گزارش استقرار](docs/vps-test-deployment.md) ثبت شده است. جدول بررسی‌های محلی پایین این راهنما مربوط به محیط Windows پیش از استقرار است.

## امکانات و وضعیت ارائه‌دهنده‌ها

جست‌وجوی عمومی کلینیک/ساختمان، درخواست و بررسی کلینیک، دعوت مالک، انتشار پروفایل و رسانهٔ تأییدشده، MFA مدیر پلتفرم، شعبه/کارکنان/پزشک/خدمات/ساعات، رزرو پس از OTP، درخواست تماس و پیشنهاد زمان، پنل بیمار، یادداشت درمانی نسخه‌دار، چارت دندان و گزارش تجمیعی پیاده شده‌اند. کنترل نقش، مالکیت بیمار و محدودهٔ کلینیک در سرور انجام می‌شود. رزرو موفق سقف یک نوبت اینترنتی در روز تهران دارد؛ درخواست تماس نوبت قطعی نیست.

پیامک واقعی، ایمیل، AI بیرونی و push هنوز provider فعال ندارند. OTP تولید در نبود provider غیرفعال است؛ `mock` فقط در توسعه/آزمون کار می‌کند. بازیابی گذرواژهٔ کارکنان پاسخ یکسان برای حساب موجود/ناموجود می‌دهد، اما بدون provider ایمیل واقعی نمی‌فرستد. دستیارها پاسخ‌های محدود/ایمن و پیش‌نویس دارند؛ نوشتن نیازمند تأیید صریح و بررسی دوبارهٔ مجوز سرور است. دادهٔ بیمار یا درمانی را به ابزار بیرونی نفرستید. برند/دامنه، امور حقوقی و انتخاب providerها همچنان تصمیم باز هستند.

PWA با manifest و آیکون نصب‌شدنی است. service worker فقط در تولید ثبت می‌شود؛ cache به `offline.html` و آیکون‌های مجاز محدود است. برای صفحهٔ اول و فهرست کلینیک، قطع شبکه پوستهٔ آفلاین نشان می‌دهد؛ جست‌وجو/رزرو آفلاین غیرفعال‌اند. API، ورود، OTP، پنل، رسانه و اطلاعات بیمار/درمان cache نمی‌شوند. HTTPS برای نصب عمومی لازم است؛ reverse proxy/CDN نیز نباید API و صفحات خصوصی را cache کند.

## مرز MVP و گردش‌کارهای افزوده‌شده در بازبینی نهایی

این تحویل، شش وظیفهٔ برنامهٔ مصوب و اصلاح‌های بازبینی آن را پوشش می‌دهد. جست‌وجوی پیشرفته با فیلترهای شهر/پزشک/زبان/تاریخ، گزارش اطلاعات نادرست و پشتیبانی، درخواست دسترسی/اصلاح/حذف دادهٔ حساب بیمار، ثبت نوبت تلفنی/حضوری توسط کارکنان و تغییر زمان نوبت در backlog هستند. تکمیل کل چشم‌انداز محصول یا آمادگی اجرای تولید تأیید نشده است. ارائه‌دهنده‌های واقعی فعال نشده‌اند. VPS آزمایشی و کانتینرها طبق گزارش استقرار راه‌اندازی شده‌اند؛ خطای Docker انتهای این راهنما مربوط به محیط محلی Windows بود.

از فضای کلینیک، «برنامهٔ روزانه و نوبت‌ها» برای مالک، مدیر، پذیرش و پزشک در دسترس است. روز با منطقهٔ زمانی هر شعبه محاسبه می‌شود؛ پزشک فقط نوبت‌های متصل به خودش را می‌بیند و تغییر می‌دهد. انتقال‌های مجاز: انتظار → تأیید یا لغو کلینیک؛ تأیید → حضور، عدم مراجعه یا لغو کلینیک؛ حضور → تکمیل یا لغو کلینیک. تکمیل فقط برای پزشک همان نوبت مجاز است. وضعیت نهایی دوباره باز نمی‌شود. سابقهٔ وضعیت/عامل و دلیل عملیاتیِ انتخابی لغو ثبت می‌شود؛ هیچ لغوی رکورد سهمیهٔ رزرو اینترنتی روز تهران را حذف نمی‌کند.

محدودسازی ورود کارکنان پیش از کار گذرواژه انجام می‌شود: حداکثر ۵ درخواست برای هر ایمیل و ۱۰۰ درخواست مجموع در پنجرهٔ ثابت ۱۵ دقیقه، و با proxy مورداعتماد ۳۰ درخواست برای هر IP. پذیرش دعوت پیش از خواندن قابلیت حداکثر ۳۰ درخواست مجموع در ۱۵ دقیقه و با proxy مورداعتماد ۱۰ درخواست برای هر IP دارد؛ token تصادفی bucket مستقل نمی‌سازد و قابلیت نامعتبر هیچ scrypt اجرا نمی‌کند. محدودیت مجموع در استقرار بدون IP قابل‌اعتماد عمداً کل اپ را پوشش می‌دهد؛ پرترافیک‌شدن نیازمند تنظیم ظرفیت/پراکسی با بازبینی مستقل است. هیچ شمارنده‌ای پس از ورود موفق پاک نمی‌شود و پنجرهٔ بعد دسترسی را باز می‌کند.

پنل بیمار خروج صریح دارد؛ نشست سرور لغو و cookie منقضی می‌شود و اطلاعات خصوصی رابط پاک می‌شوند. رزرو پس از تأیید موبایل، نشست را برای تلاش دوباره حفظ می‌کند؛ همان انتخاب در همان فرم کلید idempotency یکسان دارد و انتخاب متفاوت کلید تازه می‌گیرد. بازنشانی صفحه این حافظهٔ موقت را حذف می‌کند. ارسال دوبارهٔ کد و تغییر شماره در رزرو و ورود بیمار در دسترس‌اند. درخواست تماس برای شعبهٔ عمومی حتی بدون پزشک/خدمت قابل‌رزرو ممکن است و هیچ ظرفیت نوبتی را نگه نمی‌دارد.

`GET /api/appointments` دو فهرست مستقل دارد: `limit` عدد صحیح ۱ تا ۱۰۰ (پیش‌فرض ۲۰)، `appointmentsCursor` و `requestsCursor`. ترتیب هر فهرست `(created_at DESC, id DESC)` است؛ cursor شامل timestamp دقیق PostgreSQL تا میکروثانیه و UUID در آرایهٔ JSON با base64url است. `pagination.appointments.nextCursor` و `pagination.requests.nextCursor` در پایان هر فهرست `null` می‌شوند. cursor فقط نقطهٔ ادامه است و همهٔ queryها به بیمارِ نشست محدود می‌مانند. تغییرات تازه در صفحهٔ «تازه‌ترین» دیده می‌شوند؛ صفحه‌های تاریخچه snapshot ثابت نیستند. رابط برای هر فهرست قبلی/قدیمی‌تر/تازه‌ترین دارد و یادداشت‌های درمانی کلینیک‌های صفحهٔ نوبت جاری را نشان می‌دهد.

## متغیرهای محیطی و حفاظت رازها

فایل `.env.example` هیچ راز واقعی ندارد. برای اجرای مستقیم آن را به `.env.local` و برای Compose به `.env` کپی کنید و همهٔ مقدارهای لازم را خودتان تنظیم کنید. این فایل‌ها به Git و زمینهٔ build ارسال نمی‌شوند. رازها فقط در سرور باشند؛ پیشوند `NEXT_PUBLIC_` برای آنها ممنوع است.

| متغیر | مقدار لازم و کاربرد |
| --- | --- |
| `POSTGRES_PASSWORD` | رمز تصادفی و مستقل PostgreSQL در Compose؛ حرف و رقم برای پرهیز از خطای URL، حداقل ۳۲ نویسه |
| `DATABASE_URL` | URL دیتابیس هدف؛ در Compose میزبان `db`، نام/کاربر `network_health` و همان رمز بالا؛ در اجرای مستقیم میزبان/پورت PostgreSQL محلی |
| `SESSION_SECRET` | حداقل ۳۲ نویسهٔ تصادفی مستقل برای نشست کارکنان |
| `AUTH_RATE_LIMIT_SECRET` | حداقل ۳۲ نویسهٔ تصادفی مستقل برای محدودسازی درخواست |
| `PATIENT_PHONE_LOOKUP_SECRET` | حداقل ۳۲ نویسهٔ تصادفی مستقل برای HMAC شماره و سهمیه/هویت بیمار |
| `PATIENT_OTP_HASH_SECRET` | حداقل ۳۲ نویسهٔ تصادفی مستقل برای هش OTP |
| `PATIENT_SESSION_SECRET` | حداقل ۳۲ نویسهٔ تصادفی مستقل برای نشست بیمار |
| `MFA_ENCRYPTION_KEY` | کلید مستقل ۳۲ بایتی در قالب ۶۴ نویسهٔ hex برای رمزگذاری TOTP |
| `PATIENT_PHONE_ENCRYPTION_KEY` | کلید مستقل ۳۲ بایتی در قالب ۶۴ نویسهٔ hex برای شمارهٔ بیمار |
| `CLINICAL_RECORD_ENCRYPTION_KEY` | کلید مستقل ۳۲ بایتی در قالب ۶۴ نویسهٔ hex برای یادداشت/چارت درمانی؛ در Compose الزامی است |
| `APP_ORIGIN` | origin دقیق مرورگر با scheme، بدون اسلش پایانی؛ توسعه `http://localhost:3100`، تولید origin HTTPS انتخاب‌شدهٔ شما |
| `AUTH_TRUST_PROXY` | پیش‌فرض `false`؛ فقط پس از اثبات بازنویسی `X-Forwarded-For` توسط proxy مورداعتماد `true` |
| `PATIENT_OTP_PROVIDER` | تولید خالی؛ provider واقعی پیاده نشده است. توسعه می‌تواند `mock` باشد |
| `MEDIA_STORAGE_PATH` | اجرای مستقیم: مسیر مطلق خصوصی و قابل‌نوشتن بیرون `public/`؛ Compose همیشه `/app/media` روی volume پایدار دارد و مقدار فایل را نادیده می‌گیرد |
| `MULTI_CLINIC_WEB_IMAGE` | tag جدید و قابل‌شناسایی برای هر انتشار یا digest تصویر موجود؛ پیش‌فرض توسعه `network-health-web:local` |
| `BOOTSTRAP_ADMIN_EMAIL/PASSWORD/NAME` | فقط موقت هنگام ساخت اولین مدیر؛ گذرواژه ۱۲ تا ۱۲۸ نویسه؛ بعد حذف شوند |

کلیدهای ۶۴ نویسه‌ای را می‌توان با `openssl rand -hex 32` و رازهای متنی مستقل را با `openssl rand -hex 32` برای هر مقدار جداگانه ساخت. خروجی را فقط در فایل محافظت‌شده/مدیر رمز ذخیره کنید؛ هیچ مقدار را در log، گزارش، تاریخچهٔ دستور یا مخزن قرار ندهید. کاراکترهای ویژه در رمز DATABASE_URL نیازمند URL encoding صحیح هستند؛ نمونه از رمز حرف/رقم استفاده می‌کند.

Compose رازها را به محیط کانتینر می‌دهد و secret manager نیست؛ مدیر میزبان و Docker می‌تواند آنها را بخواند. خروجی عادی `docker compose config` ممکن است رازها را چاپ کند؛ برای بررسی واقعی از `config --quiet` استفاده کنید. دسترسی میزبان/Docker و فایل env را محدود کنید. رمزها در build argument قرار ندارند.

## اجرای محلی

Node.js 22 و PostgreSQL 17 توصیه می‌شود. دیتابیس خالی مستقل برای همین اپ بسازید؛ از دیتابیس پروژهٔ ریشه یا تولید استفاده نکنید.

```sh
cd apps/multi-clinic
npm ci
```

در Windows فایل نمونه را با `Copy-Item .env.example .env.local` و در Linux با `cp .env.example .env.local` کپی کنید. `DATABASE_URL` را برای PostgreSQL محلی تنظیم کنید، همهٔ کلیدها را پر کنید، `APP_ORIGIN=http://localhost:3100` بگذارید و `MEDIA_STORAGE_PATH` را به مسیر مطلق یک پوشهٔ خصوصی قابل‌نوشتن تنظیم کنید. مثلاً پوشهٔ `media` همین اپ؛ این پوشه از Git و Docker build حذف شده است. مقدار `/app/media` مخصوص کانتینر است.

```sh
npm run db:migrate
npm run dev
```

مرورگر را روی `http://localhost:3100` باز کنید. bootstrap مدیر مطابق بخش بعدی با `npm run db:bootstrap-admin` انجام می‌شود. برای بررسی build تولید به‌صورت مستقیم `npm run build` و سپس `npm start` اجرا کنید؛ نشست تولید cookie امن HTTPS دارد، بنابراین آزمایش ورود تولید به proxy/TLS محلی مناسب نیاز دارد.

## آماده‌سازی تولید روی VPS

این دستورها راهنمای اجرای آتی برای اپراتور در Linux/Bash هستند؛ هیچ VPS، دامنه، DNS، Cloudflare، firewall یا provider در این مرحله تغییر نکرده است. Docker Engine و Compose جدید نصب باشند؛ برای override نمونهٔ بازیابی حداقل Compose 2.24.4 لازم است. اپ را در مسیر مستقلی مانند `/opt/network-health` قرار دهید و همهٔ دستورها را در همان پوشهٔ اپ اجرا کنید.

1. `.env.example` را به `.env` کپی و با `chmod 600 .env` محافظت کنید. متغیرها را طبق جدول پر کنید، `DATABASE_URL` را روی سرویس داخلی `db` قرار دهید، یک tag انتشار جدید در `MULTI_CLINIC_WEB_IMAGE` انتخاب کنید و `APP_ORIGIN` را origin واقعی HTTPS خودتان بگذارید.
2. پیش از اولین اجرا یا update، پیکربندی و migrationهای ثبت‌شده را بررسی کنید. اجرای migrate خودکار هنگام بالا آمدن web وجود ندارد. برای update ابتدا پشتیبان هماهنگ دیتابیس/رسانه/کلیدها تهیه کنید.

```sh
docker compose --profile ops config --quiet
docker compose build web migrate
docker compose up -d db
docker compose run --rm migrate
```

3. مدیر اولیه را طبق بخش bootstrap بسازید، سپس web را راه‌اندازی و بررسی کنید:

```sh
docker compose up -d --no-build --wait web
docker compose ps
curl --fail http://127.0.0.1:3100/api/health
curl --fail http://127.0.0.1:3100/api/ready
docker compose logs --tail=100 web
```

PostgreSQL پورت میزبان منتشر نمی‌کند. تنها web روی `127.0.0.1:3100` در دسترس است. proxy مانند nginx/Caddy باید TLS و انتقال HTTP به HTTPS، حفظ Host و protocol اصلی و بازنویسی کامل `X-Forwarded-For` با IP معتبر را انجام دهد؛ سپس `AUTH_TRUST_PROXY=true` شود. cache عمومی را صرفاً برای assetهای ثابت فعال کنید. اطلاعات حساس/توکن/بدنهٔ بالینی در log proxy ثبت نشوند. proxy و TLS در این مرحله راه‌اندازی نشده‌اند.

web و migrate با UID/GID `1000:1000` اجرا می‌شوند و capability اضافی ندارند؛ Dockerfile هر دو مرحله را `USER node` می‌کند. دیتابیس entrypoint استاندارد خودش را برای آماده‌سازی volume دارد. `media_data` روی `/app/media` و `postgres_data` روی `/var/lib/postgresql/data` پایدارند. image مسیر media را با مالک node و مجوز `0700` ایجاد می‌کند؛ volume خالی Docker مالکیت اولیهٔ مسیر تصویر را می‌گیرد. فایل‌های runtime در image به node تعلق دارند و عملیات migration فقط فایل‌های خواندنی را لازم دارد.

برای volume قدیمی یا انتقال‌یافته، پیش از بازکردن ترافیک با دادهٔ ساختگی نوشتن را تحت همان UID بررسی کنید:

```sh
docker compose run --rm --no-deps --entrypoint sh web -c 'id && test -w /app/media && test -r /app/media'
```

اگر مالکیت volume قدیمی غلط است، پس از توقف web و تهیهٔ پشتیبان، فقط مسیر مشخص media را یک‌بار با کاربر root تعمیر کنید و دوباره بررسی بالا را اجرا کنید. در این اجرای موقت، `DAC_READ_SEARCH` امکان پیمایش پوشه‌های خصوصی `0700` متعلق به UID قبلی را می‌دهد؛ `CHOWN` و `FOWNER` برای تغییر مالکیت و مجوز هستند. اجرای عادی web و migrate همچنان همهٔ capabilityها را حذف می‌کند:

```sh
docker compose stop web
docker compose run --rm --no-deps --user 0:0 --cap-add CHOWN --cap-add FOWNER --cap-add DAC_READ_SEARCH --entrypoint sh web -c 'chown -R 1000:1000 /app/media && chmod 700 /app/media'
docker compose start --wait web
```

`docker compose down` volumeها را نگه می‌دارد؛ `down -v` آنها را حذف می‌کند و برای تولید مجاز نیست. تغییر نام پروژهٔ Compose، بدون انتقال volumeها، دادهٔ خالی جدید ایجاد می‌کند. نام پروژه را برای هر محیط ثابت نگه دارید. custom مسیر کانتینر در این نسخه پشتیبانی نمی‌شود تا mount و مالکیت با هم منطبق بمانند.

## ساخت مدیر اولیه و راه‌اندازی کلینیک

فقط روی دیتابیس هدف بررسی‌شده، `BOOTSTRAP_ADMIN_EMAIL`، `BOOTSTRAP_ADMIN_PASSWORD` و `BOOTSTRAP_ADMIN_NAME` را موقت در `.env` پر کنید و اجرا کنید:

```sh
docker compose run --rm migrate npm run db:bootstrap-admin
```

در اجرای مستقیم مقدارها در `.env.local` و دستور `npm run db:bootstrap-admin` است. فرمان با قفل تراکنشی اولین مدیر را می‌سازد؛ تکرار برای همان ایمیل idempotent است و مدیر دوم یا هویت موجود را جایگزین نمی‌کند. سه مقدار bootstrap را بلافاصله حذف کنید. ثبت مدیر عمومی وجود ندارد.

اولین ورود مدیر به حالت محدود تنظیم MFA می‌رود. کلید را در authenticator با TOTP شش‌رقمی SHA-1 و دورهٔ ۳۰ ثانیه وارد، کد را تأیید و هشت کد بازیابی یک‌بارمصرف را خصوصی نگه دارید. ورودهای بعدی TOTP/کد بازیابی می‌خواهند. اطلاعات MFA در log قرار نگیرد.

درخواست عمومی کلینیک صرفاً pending است؛ قابلیت خصوصی اصلاح فقط یک‌بار نمایش داده می‌شود و بازیابی ایمیلی آن وجود ندارد. تأیید مدیر دعوت مالک هفت‌روزه و کلینیک pending-setup می‌سازد. دعوت را خصوصی تحویل دهید؛ ایمیل و نقش آن قابل‌تغییر نیست. پذیرش مالک عضویت را فعال می‌کند؛ پروفایل/شعبه/هویت پزشک/تصویر انتشار یا تأیید جدا می‌خواهند. تغییر اطلاعات منتشرشده به بازبینی برمی‌گردد. پزشک به عضویت فعال و اتصال درست شعبه/خدمت نیاز دارد. رسانهٔ خصوصی یا pending/rejected عمومی سرو نمی‌شود؛ تصاویر حداکثر ۵ MiB، quota کلینیک ۲۰ فایل/۵۰ MiB و EXIF حذف‌شده دارند. رسانه در proxy مستقیماً از volume عمومی نشود.

## migration و تغییر کلیدها

توسعه: `npm run db:generate` migration افزایشی و metadata Drizzle می‌سازد؛ SQL و snapshot باید بازبینی و commit شوند. `npx drizzle-kit check` metadata را بررسی می‌کند. تولید فقط migrationهای ثبت‌شدهٔ release را با `docker compose run --rm migrate` اجرا کند؛ از `db:push` یا generate روی تولید استفاده نکنید. URL هدف، نسخهٔ کد و پشتیبان را پیش از اجرا بررسی کنید. در Task 6 schema/migration جدید لازم نبود و هیچ migration تغییر نکرد.

نقش PostgreSQL فعلی هم برای runtime و هم migration استفاده می‌شود و در image رسمی نقش bootstrap دارای دسترسی گسترده است. پیش از دادهٔ درمانی واقعی، تفکیک نقش migration و runtime با حداقل مجوز و کنترل دسترسی شبکه باید با آزمون روی محیط جدا انجام شود؛ آماده‌سازی حاضر این تفکیک را پیاده نکرده است.

چرخش کلیدهای encryption با جایگزینی سادهٔ env امن نیست: ciphertext فعلی فقط یک کلید را می‌پذیرد. برای `PATIENT_PHONE_ENCRYPTION_KEY`، `CLINICAL_RECORD_ENCRYPTION_KEY` و `MFA_ENCRYPTION_KEY` ابتدا پشتیبان/کلید قدیمی، توقف نوشتن و ابزار migration بازبینی‌شدهٔ decrypt با کلید قدیمی و encrypt با کلید جدید در محیط جدا لازم است؛ ابزار چرخش آنلاین هنوز وجود ندارد. تغییر `PATIENT_PHONE_LOOKUP_SECRET` نیازمند بازسازی HMACها و حفظ یکتایی/سهمیهٔ هویت بیمار است. کلیدهای قدیمی را تا پایان دورهٔ نگهداری backupهایی که به آنها وابسته‌اند حذف نکنید.

تغییر `SESSION_SECRET` و `PATIENT_SESSION_SECRET` نشست‌های فعلی را نامعتبر می‌کند؛ تغییر `PATIENT_OTP_HASH_SECRET` OTPهای فعلی و تغییر راز rate-limit پنجره‌های جاری را تحت‌تأثیر می‌گذارد. این تغییرها به برنامهٔ maintenance و اطلاع‌رسانی نیاز دارند. رمز PostgreSQL موجود صرفاً با تغییر `POSTGRES_PASSWORD` در env عوض نمی‌شود؛ نقش موجود باید جداگانه تغییر و `DATABASE_URL` هماهنگ شود.

## پشتیبان رمزگذاری‌شدهٔ هماهنگ

هر backup شامل dump دیتابیس (همراه تاریخچهٔ migration)، رسانه، env/کلیدهای مرتبط و شناسهٔ image/source همان نسخه باشد. از زمان توقف web تا پایان dump/رسانه هیچ writer، migrate یا عملیات دستی DB اجرا نشود. مثال زیر در Bash با `age` و فایل recipient **عمومی** ازپیش‌آماده اجرا می‌شود؛ کلید خصوصی decrypt باید جدا و خارج از VPS نگه داشته شود. مسیرهای `/secure/...` نمونه‌اند و اپراتور آنها را تنظیم می‌کند.

```sh
set -euo pipefail
umask 077
BACKUP_RECIPIENTS_FILE=/secure/backup-recipients.txt
BACKUP_DIR="$PWD/backups/$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$BACKUP_DIR"
docker compose stop web
docker compose exec -T db pg_dump -U network_health -d network_health --format=custom | age -R "$BACKUP_RECIPIENTS_FILE" -o "$BACKUP_DIR/database.dump.age"
docker compose run --rm --no-deps -T --entrypoint sh web -c 'tar -C /app/media -czf - .' | age -R "$BACKUP_RECIPIENTS_FILE" -o "$BACKUP_DIR/media.tar.gz.age"
age -R "$BACKUP_RECIPIENTS_FILE" -o "$BACKUP_DIR/environment.age" .env
docker compose images > "$BACKUP_DIR/images.txt"
(cd "$BACKUP_DIR" && sha256sum ./*.age > SHA256SUMS)
docker compose start --wait web
curl --fail http://127.0.0.1:3100/api/ready
```

`pipefail` خرابی dump/tar/encryption را شکست اعلام می‌کند. اگر مرحله‌ای شکست خورد، backup را کامل حساب نکنید؛ علت را رفع و web را با بررسی readiness دوباره بالا بیاورید. شناسهٔ commit/release، image digest، زمان UTC و نسخهٔ PostgreSQL را کنار پشتیبان ثبت کنید. `SHA256SUMS` سلامت انتقال فایل رمزگذاری‌شده را بررسی می‌کند؛ اثبات بازیابی نیست.

پشتیبان و checksum را با مسیر انتقال تأییدشده به محل **خارج از سرور** منتقل کنید؛ گیرنده/مقصد و دورهٔ نگهداری را خودتان انتخاب کنید. فایل env و کلیدها فقط رمزگذاری‌شده و با دسترسی محدود بمانند. برنامهٔ اولیهٔ قابل‌تنظیم: روزانه backup، ۷ روزانه + ۴ هفتگی + ۳ ماهانه، آزمون restore حداقل ماهانه و قبل از هر update مهم؛ RPO/RTO واقعی را با اپراتور تعیین و مدت restore را ثبت کنید. دستور انتقال یا زمان‌بندی واقعی در این مرحله اجرا نشده است.

## آزمون بازیابی در محیط جدا

بازیابی اول روی پوشه/Compose project و volume **جدید** انجام شود. `DATABASE_URL` فایل بازیابی باید به `db` همان پروژه اشاره کند، نه دیتابیس زنده یا میزبان بیرونی. کد/image release متناظر backup را حاضر کنید؛ کلیدهای encryption و lookup همان backup هستند. برای جلوگیری از تداخل پورت، فایل `compose.restore.yaml` بسازید:

```yaml
services:
  web:
    ports: !override
      - "127.0.0.1:3110:3000"
```

در پوشهٔ جداگانهٔ بازیابی، با Bash و Compose حداقل 2.24.4، مقادیر مسیر backup و کلید خصوصی offline را در متغیرهای زیر تنظیم کنید. `environment.age` را در همان پوشهٔ جدا به `.env` رمزگشایی کنید؛ از روی آن URL داخلی و image موجود را بررسی کنید. این فایل در مخزن ثبت نشود. مثال project جدید `network-health-restore-test` است؛ اگر قبلاً استفاده شده، نام جدید انتخاب کنید تا volume خالی بماند.

```sh
set -euo pipefail
umask 077
BACKUP_DIR=/secure/selected-backup
BACKUP_IDENTITY_FILE=/secure/offline-age-identity.txt
RESTORE_PROJECT=network-health-restore-test
(cd "$BACKUP_DIR" && sha256sum --check SHA256SUMS)
age -d -i "$BACKUP_IDENTITY_FILE" -o .env "$BACKUP_DIR/environment.age"
chmod 600 .env
```

پس از بررسی URL و تطبیق release/image، ادامه دهید. این دستورها فقط روی پروژهٔ تازه اجرا شوند؛ دیتابیس بازیابی باید خالی باشد. dump custom تاریخچهٔ Drizzle را هم برمی‌گرداند؛ پیش از restore روی دیتابیس خالی migration اجرا نکنید.

```sh
docker compose -p "$RESTORE_PROJECT" -f compose.yaml -f compose.restore.yaml --profile ops config --quiet
docker compose -p "$RESTORE_PROJECT" -f compose.yaml -f compose.restore.yaml up -d --wait db
age -d -i "$BACKUP_IDENTITY_FILE" "$BACKUP_DIR/database.dump.age" | docker compose -p "$RESTORE_PROJECT" -f compose.yaml -f compose.restore.yaml exec -T db pg_restore --exit-on-error --single-transaction --no-owner --no-acl -U network_health -d network_health
age -d -i "$BACKUP_IDENTITY_FILE" "$BACKUP_DIR/media.tar.gz.age" | docker compose -p "$RESTORE_PROJECT" -f compose.yaml -f compose.restore.yaml run --rm --no-deps -T --entrypoint sh web -c 'tar -C /app/media -xzf -'
docker compose -p "$RESTORE_PROJECT" -f compose.yaml -f compose.restore.yaml up -d --no-build --wait web
curl --fail http://127.0.0.1:3110/api/ready
```

اگر image نسخهٔ backup موجود نیست، از source دقیق همان release آن را محلی build کنید؛ تصویر جدیدتر را بدون بررسی سازگاری روی backup قدیمی استفاده نکنید. restore هم فایل DB و هم media و هم کلیدها را نیاز دارد. پس از readiness، مالکیت/خواندن رسانه، MFA، ورود و مشاهدهٔ مجاز یادداشت رمزگذاری‌شده و تطبیق تعدادهای غیرحساس را در محیط جدا بررسی کنید؛ آزمون browser تولید به TLS و `APP_ORIGIN` همان محیط نیاز دارد. شماره/یادداشت بیمار را در گزارش restore چاپ نکنید. زمان و نتیجه را ثبت کنید. صرفاً سلامت HTTP به معنای صحت backup یا migration نیست.

برای بازیابی حادثهٔ واقعی، ترافیک و همهٔ writerها را متوقف کنید، از وضعیت خراب هم snapshot/backup نگه دارید، ابتدا همین restore جدا را تأیید و سپس با طرح cutover اپراتور به volumeهای بازیابی‌شده بروید. بازیابی مستقیم روی DB فعال، حذف volume تولید یا rollback خودکار schema در این راهنما تجویز نشده است.

## پایش و rollback

`GET /api/health` زنده‌بودن فرایند web است و حتی هنگام قطع DB پاسخ ۲۰۰ می‌دهد. `GET /api/ready` روی هر درخواست `SELECT 1` اجرا می‌کند: موفقیت ۲۰۰ با `{"status":"ready"}` و هر خطای DB پاسخ ۵۰۳ با `{"status":"unavailable"}` است؛ هیچ نشانی، credential، SQL error یا دادهٔ بیمار برنمی‌گرداند/در log نمی‌نویسد. هر دو `Cache-Control: no-store` دارند و service worker آنها را intercept نمی‌کند. pool مشترک acquisition/connection را به ۲ ثانیه محدود می‌کند و query این probe مهلت ۱٫۵ ثانیه دارد؛ این محدودیت acquisition بر درخواست‌های اپ هم اعمال می‌شود و باید زیر بار هدف سنجیده شود.

Compose readiness را هر ۳۰ ثانیه، با مهلت HTTP ۴٫۵ ثانیه، timeout پنج‌ثانیه و سه شکست بررسی می‌کند. web شروع خود را به healthcheck PostgreSQL وابسته می‌کند. unhealthy فقط علامت است؛ Compose صرف unhealthy شدن را restart نمی‌کند. restart policy فقط توقف فرایند را پوشش می‌دهد. readiness اتصال DB را می‌سنجد؛ migration/schema، provider، فضای media، کلیدهای صحیح و آمادگی تجاری رزرو را تضمین نمی‌کند.

پایش اپراتور: readiness/liveness و زمان پاسخ، وضعیت کانتینر و DB، دیسک/inodeهای DB/media، مصرف RAM/CPU، خطاهای ۵xx، آخرین backup موفق و آزمون restore، اعتبار TLS و فضای خارج‌ازسرور. نمونهٔ عیب‌یابی بدون چاپ env: `docker compose ps`، `docker compose logs --tail=100 web db` و curlهای بالا. بدنهٔ بالینی، OTP، توکن، شمارهٔ بیمار و رازها log نشوند. پاکسازی session/invitation/OTP/rate-limit منقضی نیازمند retention job بازبینی‌شده است و هنوز scheduler عملیاتی تنظیم نشده است؛ برنامهٔ حذف پرونده/ممیزی نیز نیازمند سیاست نگهداری مصوب است.

پیش از update، tag/digest تصویر قبلی و backup هماهنگ را نگه دارید؛ `docker image prune -a` پیش از پایان بازهٔ rollback اجرا نشود. با tag جدید build، migration بررسی‌شده را اجرا و web را با `--no-build` بالا بیاورید. در خرابی صرفاً کد، اگر schema جدید با نسخهٔ قبلی سازگار است، `MULTI_CLINIC_WEB_IMAGE` در `.env` را به تصویر قبلی **موجود** برگردانید:

```sh
docker compose config --quiet
docker compose up -d --no-build --no-deps --wait web
curl --fail http://127.0.0.1:3100/api/ready
```

migration پایین‌رو خودکار وجود ندارد. اگر schema ناسازگار یا داده خراب است، ترافیک متوقف بماند؛ ابتدا backup پیش از update را همراه media/کلیدهای همان زمان در محیط جدا restore و بررسی کنید، سپس cutover اپراتور انجام شود. restore قدیمی نوشتن‌های بعد از backup را از دست می‌دهد؛ فاصلهٔ از‌دست‌رفته را ثبت کنید. rollback تصویر به‌تنهایی داده را برنمی‌گرداند.

## بررسی‌های محلی نهایی و موارد باقی‌مانده

فرمان‌های مستقل اپ برای اجرای مجدد:

```sh
npm test
npm run lint
npx tsc --noEmit
npx drizzle-kit check
npm run build
```

آزمون‌های integration از PGlite جدا با همهٔ migrationهای ثبت‌شده استفاده می‌کنند و `DATABASE_URL`/`TEST_DATABASE_URL` بیرونی را رد می‌کنند؛ هیچ آزمون روی توسعه/تولید اجرا نشود. آزمون operational-health سلامت واقعی DB و خرابی آن را بررسی می‌کند؛ آزمون timeout یک socket محلی بدون PostgreSQL می‌سازد؛ آزمون Compose با مقدارهای صرفاً آزمایشی `config --format json` را اجرا و خروجی راز واقعی را چاپ نمی‌کند. daemon برای بررسی ایستای Compose لازم نیست.

نتیجهٔ محلی در ۲۰۲۶-۱۰-۱۳، Windows با Node `v26.4.0`، Next `16.3.6` و Compose `v5.5.1`:

| بررسی | نتیجهٔ واقعی |
| --- | --- |
| `npm test` | ۶۰ از ۶۰ قبول؛ صفر شکست/skip، شامل محدودسازی پیش از scrypt، نوبت بین شعبه‌ها، اتصال رزرو به هویت تأییدشده، جلوگیری از جایگزینی برنامه با پاسخ قدیمی، انتقال وضعیت/نقش، تاریخچهٔ بیش از ۱۰۰ رکورد، خروج/پاکسازی، handler واقعی دکمه‌های رزرو/پیگیری، readiness، Compose و cache خصوصی PWA |
| `npm run lint` | خروجی موفق، کد خروج ۰ |
| `npx tsc --noEmit` | خروجی موفق، کد خروج ۰ |
| `npx drizzle-kit check` | موفق؛ metadata migration معتبر؛ schema/migration تغییری نکرد |
| `npm run build` | موفق؛ API برنامهٔ کارکنان، خروج بیمار، health و ready و صفحهٔ برنامهٔ روزانه به‌صورت dynamic ثبت شدند |
| Compose static config | موفق با متغیرهای آزمایشی؛ media پایدار/مسیر ثابت، UID 1000، پورت loopback، نبود پورت DB و رد کلید بالینی خالی بررسی شدند |
| `docker build --target runner --tag network-health-task6-check .` | ناموفق پیش از build به‌علت daemon؛ HTTP 500 روی `dockerDesktopLinuxEngine/_ping` |

خطای دقیق build کانتینر: `ERROR: request returned 500 Internal Server Error for API route and version http://%2F%2F.%2Fpipe%2FdockerDesktopLinuxEngine/_ping, check if the server supports the requested API version`. بررسی `docker version` نیز HTTP 500 روی `dockerDesktopLinuxEngine/v1.56/version` داد. CLI نصب است؛ daemon قابل‌استفاده نبود. رفع/راه‌اندازی Docker Desktop در این مرحله انجام نشده و موفقیت container یا Node 22 داخل آن ادعا نمی‌شود.

ساخت کانتینر، start واقعی کانتینر، مالکیت واقعی named volume، بار هدف PostgreSQL، backup/restore end-to-end، reverse proxy/TLS و تجربهٔ browser/PWA در محیط مقصد همچنان به اجرای جدا نیاز دارند؛ هیچ اتصال به VPS یا تغییر دامنه/provider انجام نشده است. آزمون نوبت بین شعبه‌ها رفتار ترتیبی و SQL قفل مشترک را در PGlite بررسی می‌کند؛ رقابت تراکنش‌های مستقل PostgreSQL اثبات نشده است. آزمون رابط handler واقعی component را با harness کنترل‌شده اجرا می‌کند؛ معادل اجرای مرورگر واقعی، نصب PWA یا تجربهٔ موبایل نیست. این راهنما آمادگی عملیاتی را توضیح می‌دهد و تأیید حقوقی/بالینی یا گواهی امنیت تولید نیست.


## ورود گوگل و آماده‌سازی امنیت

راهنمای فارسی [ورود گوگل و پیامک](docs/google-sign-in-fa.md) و [گزارش امنیت](docs/security-release-review-fa.md) را پیش از فعال‌سازی سرویس واقعی بخوانید. دکمهٔ گوگل بدون کلیدهای خصوصی Google Cloud غیرفعال است. اتصال سرویس، تأیید پیامک و عضویت مطب سه شرط مستقل‌اند.

گزارش تغییر مسیر ورود، رزرو و بیمه: [اصلاحات ۱۷ اکتبر](docs/registration-booking-release-fa.md).
