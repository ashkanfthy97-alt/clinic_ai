import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "شبکه سلامت", short_name: "شبکه سلامت", description: "جست‌وجوی کلینیک‌ها و ساختمان‌های پزشکان",
    lang: "fa", dir: "rtl", start_url: "/", scope: "/", display: "standalone",
    background_color: "#fafbf7", theme_color: "#176d59",
    icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" }, { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" }],
  };
}
