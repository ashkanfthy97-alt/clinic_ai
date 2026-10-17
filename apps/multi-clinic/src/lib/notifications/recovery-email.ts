export function recoveryEmail(token:string,origin:string) {
 if(!/^[A-Za-z0-9_-]{43}$/.test(token))throw new Error('Invalid recovery token');
 const url=new URL('/password-reset',origin);url.hash='token='+token;
 const escape=(value:string)=>value.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]!));
 const link=escape(url.href);
 return {
  subject:'بازیابی گذرواژه حساب Clinic AI',
  text:`Clinic AI | بازیابی دسترسی\n\nدرخواست تغییر گذرواژهٔ حساب شما دریافت شد. برای انتخاب گذرواژهٔ جدید، این نشانی را باز کنید:\n${url.href}\n\nکد جایگزین بازیابی:\n${token}\n\nاین درخواست فقط ۳۰ دقیقه اعتبار دارد و یک‌بارمصرف است. اگر شما درخواست نداده‌اید، نیازی به اقدام نیست؛ گذرواژهٔ فعلی تغییر نکرده است. کد و پیوند را در اختیار دیگران نگذارید.`,
  html:`<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>بازیابی دسترسی Clinic AI</title></head>
<body style="margin:0;padding:0;background:#eff5fb;color:#122d52;font-family:Tahoma,Arial,sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">برای حساب شما درخواست تغییر گذرواژه ثبت شده است؛ اعتبار درخواست ۳۰ دقیقه است.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eff5fb;"><tr><td align="center" style="padding:40px 16px;">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;background:#ffffff;border:1px solid #dce7f4;border-radius:20px;overflow:hidden;">
<tr><td style="padding:28px 32px;background:#0c2b52;border-bottom:4px solid #21b4ce;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;table-layout:fixed;"><tr><td width="50%" style="width:50%;color:#ffffff;font-size:25px;font-weight:bold;" dir="ltr" align="left">Clinic <span style="color:#6fd9ed;">AI</span></td><td width="50%" align="right" style="width:50%;color:#bed3eb;font-size:12px;">امنیت حساب شما</td></tr></table></td></tr>
<tr><td dir="rtl" align="right" style="padding:34px 32px 12px;"><p style="margin:0 0 10px;color:#2270ad;font-size:12px;">بازیابی دسترسی</p><h1 style="margin:0 0 18px;font-size:24px;line-height:1.6;color:#0c2b52;">گذرواژهٔ تازه، دسترسی دوباره</h1><p style="margin:0;font-size:14px;line-height:2.1;color:#52677f;">درخواست تغییر گذرواژهٔ حساب شما دریافت شد. با دکمهٔ زیر، گذرواژهٔ جدیدتان را انتخاب کنید.</p></td></tr>
<tr><td align="center" style="padding:20px 32px 12px;"><a href="${link}" style="display:inline-block;background:#1268b7;border:1px solid #1268b7;border-radius:10px;padding:15px 30px;color:#ffffff;text-decoration:none;font-size:15px;font-weight:bold;">انتخاب گذرواژهٔ جدید</a><p style="margin:16px 0 0;font-size:12px;color:#6c7f96;">اعتبار درخواست: ۳۰ دقیقه · فقط یک بار استفاده</p></td></tr>
<tr><td dir="rtl" align="right" style="padding:20px 32px;"><table role="presentation" width="100%" style="border:1px solid #dce7f4;border-radius:12px;background:#f6f9fd;"><tr><td style="padding:18px;"><p style="margin:0 0 12px;font-size:12px;line-height:1.9;color:#52677f;">دکمه باز نمی‌شود؟ کد زیر را در صفحهٔ «ثبت گذرواژهٔ جدید» وارد کنید:</p><div dir="ltr" style="direction:ltr;text-align:center;font-family:Consolas,monospace;font-size:13px;line-height:1.9;word-break:break-all;color:#0c2b52;">${token}</div></td></tr></table></td></tr>
<tr><td dir="rtl" align="right" style="padding:0 32px 30px;font-size:12px;line-height:2;color:#6c7f96;">اگر این درخواست را ثبت نکرده‌اید، نیازی به اقدام نیست؛ گذرواژهٔ فعلی شما تغییر نکرده است. کد و پیوند بازیابی را در اختیار دیگران نگذارید.</td></tr>
<tr><td align="center" style="padding:18px;background:#f6f9fd;border-top:1px solid #e5edf7;color:#60758d;font-size:11px;line-height:1.9;">Clinic AI · همراه شما در مدیریت مطب و مراقبت از بیماران<br>این پیام برای امنیت حساب شما ارسال شده است.</td></tr>
</table></td></tr></table></body></html>`
 };
}
