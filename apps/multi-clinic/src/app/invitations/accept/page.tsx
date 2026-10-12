import Link from "next/link";
import { ApiForm } from "@/components/api-form";

export default function AcceptInvitationPage() {
  return <section className="wrap page-section narrow"><p className="eyebrow">شروع همکاری</p><h1>پذیرش دعوت</h1>
    <p>کد دعوت را همراه ایمیلی که برای آن دعوت شده‌اید وارد کنید. حساب موجود باید ابتدا با همان ایمیل وارد شود؛ گذرواژه واردشده در این فرم فقط برای ساخت حساب تازه استفاده می‌شود.</p>
    <p><Link className="text-link" href="/login">ورود به حساب موجود</Link></p>
    <ApiForm endpoint="/api/staff-invitations/accept" submitLabel="پذیرش دعوت" redirectTo="/workspace" fields={[
      { name: "token", label: "کد دعوت یک‌بارمصرف", required: true, maxLength: 128, direction: "ltr", autoComplete: "off" },
      { name: "email", label: "ایمیل دعوت‌شده", required: true, type: "email", maxLength: 254, direction: "ltr", autoComplete: "email" },
      { name: "displayName", label: "نام نمایشی", required: true, maxLength: 160, autoComplete: "name" },
      { name: "password", label: "گذرواژه حساب تازه (حداقل ۱۲ نویسه؛ برای حساب موجود واردشده خالی بگذارید)", type: "password", minLength: 12, maxLength: 128, autoComplete: "new-password" },
    ]} />
    <p className="quiet">نقش از دعوت معتبر تعیین می‌شود. کد را در نشانی مرورگر یا پیام عمومی قرار ندهید.</p>
  </section>;
}
