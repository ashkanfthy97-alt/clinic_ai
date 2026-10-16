import Link from "next/link";
import {GoogleSignIn} from "@/components/google-sign-in";
import { redirect } from "next/navigation";
import { ApiForm } from "@/components/api-form";
import { getPageUser } from "@/lib/auth/page-user";
export const dynamic = "force-dynamic";
export default async function RegisterPage() {
  if (await getPageUser()) redirect("/workspace");
  return <section className="wrap page-section narrow"><p className="eyebrow">ثبت‌نام پزشک و منشی</p><h1>ساخت حساب جدید</h1><p>پس از ساخت حساب پزشک، اطلاعات مطب را برای بررسی ثبت کنید. منشی از صفحهٔ پذیرش دعوت و با دعوت معتبر مطب حساب می‌سازد.</p><GoogleSignIn roles={["doctor","receptionist"]} label="ثبت‌نام با گوگل"/><div className="auth-divider">یا ثبت‌نام پزشک با ایمیل</div><ApiForm endpoint="/api/auth/register" submitLabel="ساخت حساب پزشک" redirectTo="/workspace" fields={[
    {name:"displayName",label:"نام و نام خانوادگی پزشک",required:true,maxLength:160,autoComplete:"name"},
    {name:"email",label:"ایمیل حساب",type:"email",required:true,maxLength:254,direction:"ltr",autoComplete:"email"},
    {name:"medicalLicenseNumber",label:"شماره نظام پزشکی (۳ تا ۱۲ رقم؛ برای بررسی مدیر)",required:true,minLength:3,maxLength:12,direction:"ltr",pattern:"[0-9۰-۹٠-٩]{3,12}",inputMode:"numeric"},
    {name:"password",label:"رمز عبور (حداقل ۱۲ نویسه)",type:"password",required:true,minLength:12,maxLength:128,autoComplete:"new-password"},
    {name:"consentAccepted",label:"با نگهداری اطلاعات حساب و بررسی مشخصات حرفه‌ای موافقم",type:"checkbox",required:true}
  ]}/><p className="registration-help">ثبت‌نام پزشک با ایمیل به اتصال گوگل یا پیامک نیاز ندارد. شمارهٔ نظام پزشکی باید ۳ تا ۱۲ رقم و گذرواژه حداقل ۱۲ نویسه باشد. دسترسی مطب پس از بررسی مدیر فعال می‌شود.</p><p><Link href="/invitations/accept">منشی هستید؟ پذیرش دعوت مطب</Link></p><p>حساب دارید؟ <Link href="/login">ورود به حساب</Link></p></section>;
}
