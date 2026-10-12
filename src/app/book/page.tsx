import type {Metadata} from "next";
import {PublicHeader} from "@/components/public/public-header";
import {PublicFooter} from "@/components/public/public-footer";
import {BookingForm} from "@/components/public/booking-form";
import {getPublicDoctors} from "@/app/actions/public-booking";
import {publicCopy as c} from "@/lib/i18n";
import {clinicDayRange,shiftClinicDate,toClinicDateTimeLocal} from "@/lib/clinic-time";
import {resolvePublicClinicId} from "@/lib/booking/public-clinic";
import {notFound} from "next/navigation";
import {localBookingDemoOtp} from "@/lib/booking/demo-otp";
export const metadata:Metadata={title:c.book};
export const dynamic="force-dynamic";
export default async function BookingPage({searchParams}:{searchParams:Promise<{service?:string;clinic?:string}>}){
 const params=await searchParams;
 const clinicSlug=params.clinic??"meshgin-clinic";
 const [doctors,clinicId]=await Promise.all([getPublicDoctors(clinicSlug),resolvePublicClinicId(clinicSlug)]);
 if(!clinicId)notFound();
 const day=clinicDayRange().start;
 return <><PublicHeader/><main id="main" className="mx-auto w-full max-w-6xl flex-1 px-5 py-10 sm:px-8 sm:py-14"><p className="text-sm font-medium text-primary">{c.book}</p><h1 className="mt-3 text-3xl font-semibold leading-relaxed">{c.bookingTitle}</h1><p className="mb-8 mt-3 max-w-2xl text-sm leading-7 text-muted">{c.bookingIntro}</p><BookingForm clinicSlug={clinicSlug} doctors={doctors} today={toClinicDateTimeLocal(day).slice(0,10)} maxDate={toClinicDateTimeLocal(shiftClinicDate(day,60)).slice(0,10)} initialService={params.service??"checkup"} demoOtp={localBookingDemoOtp()??undefined}/></main><PublicFooter/></>;
}
