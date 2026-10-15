import { PatientWorkspace } from "@/components/patient-workspace";
import styles from "@/components/supplementary-design.module.css";
export const dynamic = "force-dynamic";
export default function PatientPage() { return <section className={styles.page}><p className="eyebrow">فضای بیمار</p><h1>پیگیری نوبت و درخواست</h1><PatientWorkspace /></section>; }
