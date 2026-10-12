import type { Metadata } from "next";
import { Markazi_Text } from "next/font/google";
import localFont from "next/font/local";
import { t } from "@/lib/i18n";
import { getPublicOrigin } from "@/lib/public-origin";
import "./globals.css";

// UI text — Persian + Latin, variable weight, self-hosted (next/font/local)
const vazirmatn = localFont({
  src: [
    { path: "../fonts/Vazirmatn-Regular.ttf", weight: "400", style: "normal" },
    { path: "../fonts/Vazirmatn-Medium.ttf", weight: "500", style: "normal" },
    { path: "../fonts/Vazirmatn-SemiBold.ttf", weight: "600", style: "normal" },
    { path: "../fonts/Vazirmatn-Bold.ttf",  weight: "700", style: "normal" },
  ],
  variable: "--font-vazirmatn",
  display: "swap",
});

// Display serif for brand moments only (DESIGN.md §3): greeting, login,
// empty-state headlines. Serves Arabic script; self-hosted at build.
const markazi = Markazi_Text({
  variable: "--font-markazi",
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: (() => {
    const origin = getPublicOrigin(process.env.APP_BASE_URL, process.env.NODE_ENV === "production");
    return origin ? new URL(origin) : undefined;
  })(),
  title: {
    template: "%s · مشگین کلینیک",
    default: "مشگین کلینیک",
  },
  description: "سامانهٔ رزرو و پیگیری نوبت دندان‌پزشکی مشگین کلینیک",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="fa"
      dir="rtl"
      className={`${vazirmatn.variable} ${markazi.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-app text-ink font-sans">
        <a
          href="#main"
          className="sr-only fixed start-4 top-4 z-[100] rounded-md bg-primary px-4 py-3 text-white focus:not-sr-only focus:outline-2 focus:outline-offset-2 focus:outline-primary"
        >
          {t.a11y.mainContent}
        </a>
        {children}
      </body>
    </html>
  );
}
