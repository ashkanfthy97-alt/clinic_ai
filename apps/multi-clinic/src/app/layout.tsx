import type { Metadata } from "next";
import localFont from "next/font/local";
import Link from "next/link";
import "./globals.css";
import { PwaControls } from "@/components/public-search";

const vazirmatn = localFont({
  src: "../fonts/Vazirmatn-Regular.ttf",
  display: "swap",
  variable: "--font-persian",
});

export const metadata: Metadata = {
  title: { default: "شبکه سلامت", template: "%s | شبکه سلامت" },
  description: "راهی روشن برای آشنایی با کلینیک‌ها و خدمات سلامت",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl" className={vazirmatn.variable}>
      <body>
        <a className="skip-link" href="#main">رفتن به محتوای اصلی</a>
        <header className="site-header wrap">
          <Link className="brand" href="/" aria-label="شبکه سلامت، صفحه اصلی"><span className="brand-mark" aria-hidden="true">✦</span>شبکه سلامت</Link>
          <nav aria-label="راهبری اصلی"><Link href="/clinics">کلینیک‌ها</Link><Link href="/patient">پیگیری نوبت</Link><Link href="/clinic-application">عضویت کلینیک</Link><Link href="/workspace">فضای همکاری</Link></nav>
          <Link className="button small" href="/login">ورود</Link>
        </header>
        <PwaControls /><main id="main">{children}</main>
        <footer className="site-footer wrap"><span className="brand">شبکه سلامت</span><p>همراه شما در مسیر شناخت خدمات سلامت</p><span>شمارهٔ همراه برای احراز هویت و هماهنگی نوبت ثبت و رمزگذاری می‌شود؛ دسترسی به اطلاعات بیمار و یادداشت‌های رمزگذاری‌شده محدود به افراد مجاز است.</span><Link href="/privacy">حریم خصوصی</Link></footer>
      </body>
    </html>
  );
}
