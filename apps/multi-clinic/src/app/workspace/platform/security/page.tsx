import { redirect } from "next/navigation";
import { getPageUser } from "@/lib/auth/page-user";
import Link from "next/link";
import { ApiForm } from "@/components/api-form";
import { isMfaEnrolled } from "@/lib/auth/mfa";
import { MfaEnrollment } from "@/components/mfa-enrollment";
export const dynamic = "force-dynamic";
export default async function SecurityPage() {
  const user = await getPageUser();
  if (!user) redirect("/login");
  if (user.platformRole !== "platform_admin") redirect("/access-denied");
  const enrolled = await isMfaEnrolled(user.id);
  return (
    <section className="wrap page-section narrow">
      <h1>امنیت حساب مدیر پلتفرم</h1>
      {enrolled ? (
        <>
          <p>
            این حساب عامل دوم دارد. برای عملیات مدیریتی با کد رمزساز یا کد
            بازیابی وارد شوید.
          </p>
          <Link className="button" href="/login">
            ورود با عامل دوم
          </Link>
          <ApiForm
            endpoint="/api/auth/logout"
            submitLabel="خروج از حساب"
            redirectTo="/login"
          />
        </>
      ) : (
        <MfaEnrollment />
      )}
    </section>
  );
}
