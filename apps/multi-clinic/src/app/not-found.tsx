import Link from "next/link";
export default function NotFound() {
  return <section className="wrap page-section narrow"><h1>صفحه در دسترس نیست</h1><p>صفحه مورد نظر پیدا نشد یا کلینیک فعال نیست.</p><Link className="button" href="/clinics">مشاهده کلینیک‌ها</Link></section>;
}
