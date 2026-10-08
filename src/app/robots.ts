import type { MetadataRoute } from "next";
import { getPublicOrigin } from "@/lib/public-origin";

export default function robots(): MetadataRoute.Robots {
  const origin = getPublicOrigin(process.env.APP_BASE_URL, process.env.NODE_ENV === "production");
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/dashboard", "/appointments", "/patients", "/availability", "/portal", "/login", "/register", "/forgot-password"],
    },
    ...(origin ? { sitemap: `${origin}/sitemap.xml` } : {}),
  };
}
