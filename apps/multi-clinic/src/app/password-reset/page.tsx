import Link from "next/link";
import { ApiForm } from "@/components/api-form";
import {RecoveryTokenField} from '@/components/recovery-token-field';

export default function PasswordResetPage() {
  return <section className="wrap page-section narrow">
    <p className="eyebrow">بازیابی دسترسی</p>
    <h1>ثبت گذرواژهٔ جدید</h1>
    <p>کد خصوصی دریافت‌شده و گذرواژهٔ جدید خود را وارد کنید.</p>
    <ApiForm endpoint="/api/auth/password-recovery/complete" redirectTo="/login" extraFieldNames={['token']} submitLabel="ذخیرهٔ گذرواژهٔ جدید" successMessage="گذرواژه تغییر کرد. در حال انتقال به صفحهٔ ورود…" fields={[
      {name:"password",label:"گذرواژهٔ جدید (حداقل ۱۲ نویسه)",type:"password",required:true,minLength:12,maxLength:128,autoComplete:"new-password"},
    ]}><RecoveryTokenField/></ApiForm>
    <Link className="text-link" href="/login">رفتن به صفحهٔ ورود</Link>
    <p className="auth-footer-link">کد ندارید؟ <Link href="/password-recovery">درخواست بازیابی</Link></p>
  </section>;
}
