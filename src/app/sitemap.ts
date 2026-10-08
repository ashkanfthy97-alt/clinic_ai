import type { MetadataRoute } from "next";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { clinics } from "@/db/schema";
import { getPublicOrigin } from "@/lib/public-origin";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = getPublicOrigin(process.env.APP_BASE_URL, process.env.NODE_ENV === "production");
  if (!origin) return [];

  const activeClinics = await db.select({ slug: clinics.slug }).from(clinics)
    .where(eq(clinics.status, "active")).orderBy(asc(clinics.slug));
  return [
    { url: origin, changeFrequency: "weekly", priority: 1 },
    { url: `${origin}/book`, changeFrequency: "weekly", priority: 0.8 },
    ...activeClinics.map(({ slug }) => ({
      url: `${origin}/book/${slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
  ];
}
