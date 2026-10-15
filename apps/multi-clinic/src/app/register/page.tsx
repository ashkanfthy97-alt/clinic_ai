import Link from "next/link";
import {GoogleSignIn} from "@/components/google-sign-in";
import { redirect } from "next/navigation";
import { ApiForm } from "@/components/api-form";
import { getPageUser } from "@/lib/auth/page-user";
export const dynamic = "force-dynamic";
export default async function RegisterPage() {
  if (await getPageUser()) redirect("/workspace");
  return <section className="wrap page-section narrow"><p className="eyebrow">ثبت‌نام پزشک و منشی</p><h1>ساخت حساب جدید</h1><p>پس از ساخت حساب پزشک، اطلاعات مطب را برای بررسی ثبت کنید. منشی با حساب گوگل و دعوت مطب همکاری را آغاز می‌کند.</p><GoogleSignIn roles={["doctor","receptionist"]} label="ثبت‌نام با گوگل"/><div className="auth-divider">یا ثبت‌نام پزشک با ایمیل</div><ApiForm endpoint="/api/auth/register" submitLabel="ساخت حساب پزشک" redirectTo="/workspace" fields={[
    {name:"displayName",label:"نام و نام خانوادگی پزشک",required:true,maxLength:160,autoComplete:"name"},
    {name:"email",label:"ایمیل حساب",type:"email",required:true,maxLength:254,direction:"ltr",autoComplete:"email"},
    {name:"medicalLicenseNumber",label:"شماره نظام پزشکی (برای بررسی مدیر)",required:true,maxLength:12,direction:"ltr"},
    {name:"password",label:"رمز عبور (حداقل ۱۲ نویسه)",type:"password",required:true,minLength:12,maxLength:128,autoComplete:"new-password"},
    {name:"consentAccepted",label:"با نگهداری اطلاعات حساب و بررسی مشخصات حرفه‌ای موافقم",type:"checkbox",required:true}
  ]}/><p>حساب دارید؟ <Link href="/login">ورود به حساب</Link></p></section>;
}
