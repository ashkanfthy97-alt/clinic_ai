import type { Metadata } from "next";
import {headers} from "next/headers";
import localFont from "next/font/local";
import "./globals.css";
import "./reference-design.css";
import "./auth-design.css";
import { SiteShell } from "@/components/site-shell";

const vazirmatn = localFont({
  src: "../fonts/Vazirmatn-Regular.ttf",
  display: "swap",
  variable: "--font-persian",
});

export const metadata: Metadata = {
  title: { default: "Clinic AI", template: "%s | Clinic AI" },
  description: "راهی روشن برای آشنایی با کلینیک‌ها و خدمات سلامت",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const nonce=(await headers()).get("x-nonce")??undefined;
  return (
    <html lang="fa" dir="rtl" data-scroll-behavior="smooth" className={vazirmatn.variable} suppressHydrationWarning>
      <body>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: "try{var t=localStorage.getItem('clinicai-theme');document.documentElement.dataset.theme=['blue','green','dark'].includes(t)?t:'blue'}catch(e){}" }} />
        <a className="skip-link" href="#main">رفتن به محتوای اصلی</a>
        <SiteShell>{children}</SiteShell>
      </body>
    </html>
  );
}
