import Link from "next/link";
import {redirect} from "next/navigation";
import {getPatientSession} from "@/lib/patient-session";
import {publicCopy as c,t} from "@/lib/i18n";
import {PublicHeader} from "@/components/public/public-header";
import {PublicFooter} from "@/components/public/public-footer";
import {PhoneOtpForm} from "@/components/public/phone-otp-form";
export const metadata={title:c.portalTitle};
export default async function PatientLoginPage(){
 if(await getPatientSession())redirect("/portal");
 return <><PublicHeader/><main className="bg-app px-5 py-16 sm:py-24"><section className="mx-auto max-w-md rounded-card border border-hairline bg-surface p-7 sm:p-9"><h1 className="text-2xl font-semibold">{c.portalTitle}</h1><p className="mb-8 mt-3 text-sm leading-7 text-muted">{c.portalIntro}</p><PhoneOtpForm purpose="portal"/><p className="mt-5 text-center text-sm"><Link href="/portal/forgot-password" className="font-medium text-primary underline-offset-4 hover:underline">{t.passwordRecovery.patientSet}</Link></p></section></main><PublicFooter/></>;
}
