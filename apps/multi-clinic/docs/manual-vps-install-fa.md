# نصب دستی Clinic AI روی VPS

این راهنما برای **نصب تازه روی Ubuntu 24.04 LTS شصت‌وچهاربیتی** است. به IP یا VPS قبلی وابسته نیست. برای Debian یا سیستم‌های دیگر، نصب Docker و Caddy را از مستندات رسمی همان سیستم انجام دهید؛ بخش اجرای برنامه با Docker Compose یکسان است. این متن دستور اجراست، نه گزارش نصب روی سرور فعلی.

کد سایت در `apps/multi-clinic` است؛ پروژهٔ ریشه را اجرا نکنید. دستورهای سرور در **Bash لینوکس** و با حساب `root` نوشته شده‌اند؛ با حساب عادی ابتدا `sudo -i` بزنید. فقط دستور SSH مرحلهٔ اول در PowerShell رایانه اجرا می‌شود.

## ۱. پیش‌نیاز و اتصال

برای آزمایش با build روی خود سرور، پیشنهاد عملی: ۴ هسته، ۸ گیگابایت RAM و دست‌کم ۴۰ گیگابایت SSD؛ این پیشنهاد تضمین ظرفیت تعداد خاصی کاربر نیست. اینترنت سرور باید به GitHub، مخزن بسته‌ها، رجیستری Docker، npm و سرویس‌های انتخاب‌شده دسترسی داشته باشد. دامنه، دسترسی SSH، کلیدهای خصوصی سرویس‌های اختیاری و محل نگهداری پشتیبان خارج از VPS را آماده کنید.

روی رایانه، `YOUR_VPS_IP` را عوض کنید؛ اثرانگشت سرور تازه را با پنل شرکت میزبان تطبیق دهید:

```powershell
ssh -i "$env:USERPROFILE\.ssh\clinicai_vps_new" -o StrictHostKeyChecking=ask root@YOUR_VPS_IP
```

در ادامه همهٔ دستورها داخل همان SSH هستند. قبل از تغییر firewall یک نشست SSH دوم باز نگه دارید.

## ۲. دامنه‌ها

در Cloudflare یا پنل DNS رکوردهای زیر را به **IP جدید** اشاره دهید:

| نوع | نام در zone `ashkan9011.sbs` | کاربرد |
| --- | --- | --- |
| A | `clinicai` | سایت عمومی |
| A | `manager` | مدیر پلتفرم |
| A | `my.clinic` | داشبورد مطب |

برای نصب اولیه حالت **DNS only** باشد. رکورد AAAA قدیمی را فقط در صورتی نگه دارید که IPv6 واقعاً به همین سرور برسد. نام‌های سفارشی را در DNS، فایل env، Caddy و Google Cloud هم‌زمان جایگزین کنید. برای صدور و تمدید گواهی، پورت‌های ورودی ۸۰ و ۴۴۳ در firewall سرور و پنل میزبان باز باشند.

## ۳. نصب ابزارها روی Ubuntu تازه

اگر سرور از قبل Docker، وب‌سرور یا سایت دیگری دارد، این بخش را بدون بررسی سرویس‌های موجود اجرا نکنید. مراحل مخزن رسمی Docker و Caddy در [مستندات Docker](https://docs.docker.com/engine/install/ubuntu/) و [مستندات Caddy](https://caddyserver.com/docs/install#debian-ubuntu-raspbian) آمده است.

```bash
apt-get update
apt-get install -y ca-certificates curl git gnupg nano ufw age debian-keyring debian-archive-keyring apt-transport-https
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
cat > /etc/apt/sources.list.d/docker.sources <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}")
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF
apt-get update
apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt -o /etc/apt/sources.list.d/caddy-stable.list
chmod a+r /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list
apt-get update
apt-get install -y caddy
systemctl enable --now docker caddy
docker compose version
docker run --rm hello-world
```

در صورت شکست هر دستور، ادامه ندهید. Compose برای مثال بازیابی این پروژه حداقل نسخهٔ `2.24.4` لازم دارد. Node و PostgreSQL جدا روی میزبان لازم نیست؛ داخل imageها هستند.

اگر SSH روی پورت ۲۲ است، firewall را این‌گونه تنظیم کنید؛ برای SSH سفارشی ابتدا همان پورت واقعی را مجاز کنید:

```bash
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw enable
ufw status
```

پورت ۳۱۰۰ فقط روی loopback منتشر می‌شود و PostgreSQL پورت میزبان ندارد؛ آنها را عمومی نکنید. Docker می‌تواند بعضی قوانین UFW را دور بزند، پس همین محدودیت‌های Compose را حفظ کنید.

## ۴. دریافت نسخهٔ پروژه

```bash
install -d -m 700 /opt/clinicai
git clone --branch codex/network-health-platform --single-branch https://github.com/ashkanfthy97-alt/clinic_ai.git /opt/clinicai/repo
cd /opt/clinicai/repo/apps/multi-clinic
git rev-parse HEAD
```

مسیر clone باید خالی و نصب تازه باشد. اگر مخزن خصوصی است، با روش ورود مجاز GitHub یا deploy key فقط‌خواندنی وارد شوید؛ token را در URL دستور نگذارید. شناسهٔ commit را برای انتشار و بازیابی ثبت کنید. clone فقط نسخه‌های commit/push‌شده را می‌گیرد، نه تغییرات محلی منتشرنشده.

## ۵. فایل تنظیمات و کلیدها

**نصب تازه:**

```bash
umask 077
cp .env.example .env
chmod 600 .env
nano .env
```

**انتقال سایت قبلی:** فایل env و کلیدهای همان سایت را از پشتیبان امن برگردانید؛ کلیدهای تازه نسازید. تولید دوبارهٔ کلیدهای رمزگذاری می‌تواند پرونده‌ها، شماره‌ها و MFA موجود را غیرقابل‌خواندن کند.

برای هر مورد زیر یک مقدار **مستقل** با `openssl rand -hex 32` تولید و در فایل خصوصی وارد کنید. از رمز حساب یا رمز SSH استفاده نکنید:

```text
POSTGRES_PASSWORD
SESSION_SECRET
AUTH_RATE_LIMIT_SECRET
PATIENT_PHONE_LOOKUP_SECRET
PATIENT_OTP_HASH_SECRET
PATIENT_SESSION_SECRET
MFA_ENCRYPTION_KEY
PATIENT_PHONE_ENCRYPTION_KEY
CLINICAL_RECORD_ENCRYPTION_KEY
```

هر خروجی این دستور ۶۴ نویسهٔ hex است و برای این فیلدها مناسب است. مقدار `DATABASE_URL` باید رمز دقیق همان `POSTGRES_PASSWORD` را داشته باشد:

```dotenv
DATABASE_URL=postgresql://network_health:REPLACE_WITH_POSTGRES_PASSWORD@db:5432/network_health
APP_ORIGIN=https://clinicai.ashkan9011.sbs
PUBLIC_APP_ORIGIN=https://clinicai.ashkan9011.sbs
MANAGER_APP_ORIGIN=https://manager.ashkan9011.sbs
CLINIC_APP_ORIGIN=https://my.clinic.ashkan9011.sbs
AUTH_TRUST_PROXY=true
MULTI_CLINIC_WEB_IMAGE=clinicai-web:initial
```

`REPLACE_WITH_POSTGRES_PASSWORD` نمونه است، نه رمز آماده. برای هر انتشار tag تصویر جدید انتخاب کنید. `AUTH_TRUST_PROXY=true` در این راهنما فقط با Caddy مرحلهٔ ۸ و بازنویسی هدر IP معتبر است؛ با proxy دیگری ابتدا تنظیم اعتماد را بررسی کنید. مسیر رسانه در Compose به volume خصوصی `/app/media` ثابت است.

برای نصب آزمایشی بدون پیامک/AI، این موارد خالی بمانند:

```dotenv
PATIENT_OTP_PROVIDER=
KAVENEGAR_API_KEY=
KAVENEGAR_OTP_TEMPLATE=
PUBLIC_CHAT_PROVIDER=
PUBLIC_CHAT_ENDPOINT=
PUBLIC_CHAT_ALLOWED_HOST=
PUBLIC_CHAT_API_KEY=
PUBLIC_CHAT_MODEL=
ASSISTANT_SPEECH_PROVIDER=
AZURE_SPEECH_KEY=
AZURE_SPEECH_REGION=
```

بدون provider، گفت‌وگوی مدل واقعی و پردازش صوت فعال نمی‌شوند. OTP بیمار/رزرو نیازمند سرویس پیامک است؛ `mock` را در تولید نگذارید. استقلال ثبت مطب از پیامک به وجود اصلاح مربوط در نسخهٔ نصب‌شده وابسته است؛ این اصلاح در زمان نگارش هنوز محلی است و انتشار مستندات آن را منتشر نمی‌کند. قبل از نصب، commit انتخابی و مسیر ثبت مطب را بررسی کنید. خاموش‌بودن پیامک نباید با حذف کنترل مجوزها یا دورزدن OTP بیمار جبران شود.

ایمیل و گوگل اختیاری‌اند؛ فعال‌سازی دقیق در مرحلهٔ ۱۰ آمده است. تمام فایل‌های `.env`، رمزها و کلیدهای پشتیبان خصوصی‌اند و نباید به GitHub بروند. `docker compose config` بدون `--quiet` می‌تواند رازها را چاپ کند.

## ۶. ساخت برنامه و دیتابیس

همهٔ دستورهای Compose این راهنما باید در همین پوشه و با نام پروژهٔ ثابت `clinicai` اجرا شوند؛ تغییر نام، volumeهای تازه می‌سازد:

```bash
cd /opt/clinicai/repo/apps/multi-clinic
docker compose -p clinicai --profile ops config --quiet
docker compose -p clinicai build web migrate
docker compose -p clinicai up -d --wait db
docker compose -p clinicai run --rm migrate
```

اگر build یا migration شکست خورد، ادامه ندهید و خطا را بررسی کنید. برای دیتابیس بازیابی‌شده ابتدا دستور restore اجرا می‌شود؛ ترتیب نصب خالی را روی آن تکرار نکنید. روی تولید `db:push` یا ساخت migration جدید اجرا نکنید.

## ۷. ساخت اولین مدیر و اجرای سایت

سه متغیر زیر را **موقتاً** با `nano .env` پر کنید:

```dotenv
BOOTSTRAP_ADMIN_EMAIL=YOUR_ADMIN_EMAIL
BOOTSTRAP_ADMIN_PASSWORD=YOUR_UNIQUE_PASSWORD
BOOTSTRAP_ADMIN_NAME=مدیر پلتفرم
```

رمز ۱۲ تا ۱۲۸ نویسه باشد؛ برای مقادیر دارای فاصله یا کاراکترهای خاص، قواعد نقل‌قول فایل dotenv را رعایت کنید. رمز واقعی را در خود دستور یا گزارش ننویسید.

```bash
docker compose -p clinicai run --rm migrate npm run db:bootstrap-admin
```

پس از پیام موفقیت، سه مقدار bootstrap را از `.env` پاک/خالی کنید. این دستور برای نصب خالی است و رمز مدیر موجود را تغییر نمی‌دهد. سپس:

```bash
docker compose -p clinicai up -d --no-build --wait web
docker compose -p clinicai ps
curl --fail http://127.0.0.1:3100/api/health
curl --fail http://127.0.0.1:3100/api/ready
```

خروجی readiness باید `{"status":"ready"}` باشد. ورود مرورگر را پس از فعال‌شدن HTTPS انجام دهید؛ کوکی تولید امن است.

## ۸. HTTPS خودکار با Caddy

روی سرور تازه، نمونه را کپی کنید؛ روی سرور دارای سایت دیگر، آن را با تنظیم موجود ادغام کنید و فایل را کورکورانه جایگزین نکنید:

```bash
cp deploy/Caddyfile.test /etc/caddy/Caddyfile
nano /etc/caddy/Caddyfile
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
systemctl reload caddy
systemctl status caddy --no-pager
```

خط اول نمونه همان سه دامنهٔ این پروژه است؛ در صورت تغییر دامنه آن را اصلاح کنید. Caddy ترافیک را به `127.0.0.1:3100` می‌فرستد، IP دریافتی را بازنویسی و مسیرهای خصوصی را `no-store` می‌کند. با DNS صحیح و پورت‌های باز، گواهی را خودکار می‌گیرد و تمدید می‌کند. cache عمومی برای API، ورود و داشبورد فعال نکنید. در صورت استفادهٔ بعدی از Cloudflare proxy، حالت TLS را Full (strict) بگذارید و زنجیرهٔ اعتماد IP را جدا بررسی کنید.

```bash
curl --fail https://clinicai.ashkan9011.sbs/api/ready
curl --fail https://manager.ashkan9011.sbs/api/ready
curl --fail https://my.clinic.ashkan9011.sbs/api/ready
```

## ۹. اولین ورود و آزمایش دستی

| کار | نشانی |
| --- | --- |
| صفحهٔ عمومی | `https://clinicai.ashkan9011.sbs` |
| ورود مدیر | `https://manager.ashkan9011.sbs/login` |
| ورود مطب | `https://my.clinic.ashkan9011.sbs/login` |
| ثبت‌نام پزشک | `https://my.clinic.ashkan9011.sbs/register` |

مدیر با ایمیل و رمز مرحلهٔ ۷ وارد می‌شود، رمزساز Authenticator را خودش ثبت می‌کند و کدهای بازیابی را خصوصی نگه می‌دارد. کد شش‌رقمی این صفحه **رمزساز** است، نه پیامک یا ایمیل. برای حساب مدیر موجود، اطلاعات پشتیبان MFA لازم است؛ bootstrap جایگزین بازیابی حساب نیست.

سپس با حساب پزشک جدا ثبت‌نام کنید، از داشبورد او درخواست مطب بفرستید، از پنل مدیر آن را بررسی کنید و دسترسی همان مطب را از حساب پزشک آزمایش کنید. ارسال درخواست به معنای تأیید یا انتشار نیست. دامنه‌های جدا، دید منشی، دسترسی محدود بیمار، آپلود تصویر و رزرو را هم بررسی کنید؛ پاسخ readiness فقط اتصال دیتابیس را می‌سنجد و اثبات صحت همهٔ این مسیرها نیست.

## ۱۰. اتصال سرویس‌ها

### ورود گوگل

در همان کلاینت وب Google Cloud که ID/secret آن در `.env` است، این سه مقدار را دقیقاً به **Authorized redirect URIs** اضافه و Save کنید:

```text
https://clinicai.ashkan9011.sbs/api/google/callback
https://manager.ashkan9011.sbs/api/google/callback
https://my.clinic.ashkan9011.sbs/api/google/callback
```

سپس `GOOGLE_CLIENT_ID` و `GOOGLE_CLIENT_SECRET` را خصوصی در `.env` پر کنید. برای توسعهٔ محلی callback جدا `http://localhost:3100/api/google/callback` است. تفاوت دامنه، scheme، مسیر یا اسلش پایانی می‌تواند `redirect_uri_mismatch` بدهد؛ [قواعد رسمی Google](https://developers.google.com/identity/protocols/oauth2/web-server#uri-validation) و [راهنمای پروژه](google-sign-in-fa.md) را ببینید.

از **خود VPS** دریافت کلیدهای عمومی رسمی را بررسی کنید:

```bash
curl --fail --max-time 20 https://www.googleapis.com/oauth2/v3/certs -o /dev/null
```

خطای ۴۰۳ در این مرحله مشکل خروجی شبکهٔ سرور است و با بازشدن لینک روی رایانه اثباتاً رفع نمی‌شود. پشتیبانی میزبان باید آن را بررسی کند؛ بررسی امضای توکن را غیرفعال نکنید. ورود گوگل مدیر فقط برای هویت مدیر مجاز است و MFA را حذف نمی‌کند.

### ایمیل بازیابی با Resend

دامنهٔ فرستنده را در Resend اضافه کنید، رکوردهای DNS اعلام‌شدهٔ آن را ثبت کنید و تا وضعیت Verified صبر کنید. سپس:

```dotenv
EMAIL_PROVIDER=resend
RESEND_API_KEY=YOUR_PRIVATE_RESEND_KEY
EMAIL_FROM="Clinic AI <auth@mail.ashkan9011.sbs>"
```

آدرس From باید متعلق به دامنهٔ تأییدشدهٔ خودتان باشد. بدون کلید/دامنهٔ معتبر، پاسخ عمومی درخواست بازیابی تضمین ارسال نیست. Inbox و Spam را با ارسال آزمایشی بررسی کنید؛ رسیدن همهٔ پیام‌ها به Inbox تضمین‌پذیر نیست. ایمیل بازیابی جدید باید به دامنهٔ HTTPS همین محیط برگردد.

### پیامک کاوه‌نگار — پس از تأیید پنل و قالب

```dotenv
PATIENT_OTP_PROVIDER=kavenegar
KAVENEGAR_API_KEY=YOUR_PRIVATE_KAVENEGAR_KEY
KAVENEGAR_OTP_TEMPLATE=YOUR_APPROVED_TEMPLATE_NAME
```

حساب احرازشده، اعتبار کافی و قالب تأییدشدهٔ OTP با پارامتر `token` لازم است. وضعیت ۴۳۰ احراز هویت پنل را از پشتیبانی کاوه‌نگار پیگیری کنید. تا آماده‌شدن، این مقادیر خالی بمانند و OTP بیمار فعال فرض نشود.

پس از هر تغییر env، صرف `restart` کافی نیست؛ کانتینر را بازسازی کنید:

```bash
docker compose -p clinicai up -d --no-build --force-recreate --wait web
```

### n8n — اختیاری و مستقل

سایت اصلی برای بالا آمدن به n8n نیاز ندارد. تنظیم مستقل در `deploy/n8n/compose.yml` و [راهنمای n8n](n8n-vps-141-fa.md) است؛ گزارش قبلی حاوی IP/تاریخ تاریخی است. نصب آن مرحلهٔ جداست: DNS دامنهٔ n8n، env و کلید رمزگذاری مستقل، volume با مالکیت UID 1000، proxy HTTPS به پورت loopback ۵۶۷۸ و ساخت امن حساب مالک لازم دارد. صرف ساخت رکورد DNS یا اجرای Compose اصلی، n8n یا اتصال AI/پیامک را فعال نمی‌کند. نسخهٔ pin‌شدهٔ آن را پیش از انتشار تازه از نظر به‌روزرسانی امنیتی بررسی کنید؛ کلید یا دادهٔ بیمار را وارد workflow عمومی نکنید.

## ۱۱. پشتیبان‌گیری قبل از حذف VPS یا به‌روزرسانی

GitHub کد را نگه می‌دارد؛ **بیماران، مطب‌های ثبت‌شده، تصاویر و env داخل Git نیستند**. پیش از حذف سرور، dump دیتابیس، رسانه و کلیدهای متناظر را رمزگذاری و خارج از سرور نگهداری و بازیابی را آزمایش کنید. بدون کلیدهای همان env، بعضی داده‌ها قابل‌بازیابی نیستند.

دستورهای کامل در بخش «پشتیبان رمزگذاری‌شدهٔ هماهنگ» و «آزمون بازیابی در محیط جدا» در [README اپ](../README.md) هستند. آن مثال‌ها `docker compose` بدون `-p` دارند؛ **برای نصب این راهنما در همهٔ آنها `docker compose -p clinicai` استفاده کنید**. فقط آزمون restore باید نام پروژهٔ تازهٔ خودش را داشته باشد. مسیرهای `/secure/...` را با محل واقعی کلید و پشتیبان تنظیم کنید. کلید خصوصی age را جدا از پشتیبان و خارج از VPS نگه دارید. مثال backup، زمان‌بندی خودکار روزانه ایجاد نمی‌کند.

برای بررسی آرشیو، checksum و سپس restore در دیتابیس/volume جدا لازم است. restore را روی دیتابیس فعال انجام ندهید. `docker compose down -v` و پاک‌کردن volumeها داده را حذف می‌کند؛ برای توقف عادی فقط `stop` کافی است. تغییر `POSTGRES_PASSWORD` در env رمز دیتابیس موجود را خودکار عوض نمی‌کند.

## ۱۲. به‌روزرسانی و بازگشت

ابتدا backup هماهنگ و شناسهٔ commit و تصویر قبلی را نگه دارید. سپس تغییرات محلی را بررسی کنید؛ اگر `git status` تمیز نیست، بدون رسیدگی به آن update نکنید:

```bash
cd /opt/clinicai/repo/apps/multi-clinic
git status --short
git rev-parse HEAD
git pull --ff-only origin codex/network-health-platform
nano .env
```

در `.env` فقط tag جدید `MULTI_CLINIC_WEB_IMAGE` را برای این انتشار انتخاب کنید؛ کلیدهای پایدار را تغییر ندهید. سپس:

```bash
docker compose -p clinicai --profile ops config --quiet
docker compose -p clinicai build web migrate
docker compose -p clinicai stop web
docker compose -p clinicai run --rm migrate
docker compose -p clinicai up -d --no-build --wait web
curl --fail https://clinicai.ashkan9011.sbs/api/ready
```

در خطای migration، سرویس را کورکورانه باز نکنید؛ علت و سازگاری نسخه را بررسی کنید. برای خرابی صرفاً کد و schema سازگار، tag تصویر قبلی **موجود** را در env بگذارید و اجرا کنید:

```bash
docker compose -p clinicai up -d --no-build --no-deps --wait web
```

این دستور schema یا داده را عقب نمی‌برد. schema ناسازگار نیازمند طرح بازیابی با backup و کلیدهای همان نسخه است؛ migration پایین‌رو خودکار وجود ندارد. تصویرها و source نسخهٔ قبلی را تا پایان بازهٔ بازگشت نگه دارید.

## ۱۳. عیب‌یابی کوتاه

```bash
cd /opt/clinicai/repo/apps/multi-clinic
docker compose -p clinicai ps
docker compose -p clinicai logs --tail=80 web db
journalctl -u caddy --since '15 minutes ago' --no-pager
df -h
free -h
```

| نشانه | بررسی |
| --- | --- |
| ۵۰۲ دامنه | web و readiness محلی؛ مقصد proxy روی ۳۱۰۰ |
| گواهی صادر نمی‌شود | رکورد A/AAAA، پورت‌های ۸۰/۴۴۳ و log Caddy |
| health موفق، ready ناموفق | وضعیت db، رمز و URL دیتابیس؛ migration را جدا بررسی کنید |
| گوگل خطای mismatch | callback دقیق در همان OAuth client تنظیم‌شده در env |
| گوگل تأیید نمی‌شود | دسترسی HTTPS خود VPS به سرویس‌های رسمی گوگل، ساعت و تنظیم کلاینت |
| ایمیل نمی‌رسد | Resend logs، فرستندهٔ Verified، Inbox/Spam و تنظیمات تازهٔ کانتینر |
| بعد انتقال داده خالی است | نام پروژهٔ Compose و volumeها؛ نصب تازه با restore فرق دارد |
| آپلود تصویر شکست می‌خورد | فضای دیسک و قابلیت نوشتن UID 1000 در `/app/media`؛ رسانه را عمومی نکنید |

قبل از اشتراک log، رازها، توکن‌ها، ایمیل/شماره و اطلاعات درمانی را حذف کنید. موفقیت build و health به‌تنهایی اعلام آمادگی بهره‌برداری درمانی نیست؛ مسیرهای کاربر، سرویس‌های واقعی، بازیابی پشتیبان و ظرفیت محیط مقصد باید جدا بررسی شوند.
