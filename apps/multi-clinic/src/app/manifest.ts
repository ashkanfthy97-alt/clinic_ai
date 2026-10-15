import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Clinic AI | کلینیک ای‌آی", short_name: "Clinic AI", description: "جست‌وجوی کلینیک‌ها و ساختمان‌های پزشکان",
    lang: "fa", dir: "rtl", start_url: "/", scope: "/", display: "standalone",
    background_color: "#f4f7fc", theme_color: "#2864db",
    icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" }, { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" }],
  };
}
