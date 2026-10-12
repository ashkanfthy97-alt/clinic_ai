import { PatientWorkspace } from "@/components/patient-workspace";
export const dynamic = "force-dynamic";
export default function PatientPage() { return <section className="wrap page-section"><p className="eyebrow">فضای بیمار</p><h1>پیگیری نوبت و درخواست</h1><PatientWorkspace /></section>; }
