import Link from "next/link";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { clinicBranches, clinics } from "@/db/schema";
import {
  requireClinicMembership,
  type AuthorizedClinicScope,
} from "@/lib/auth/authorization";
import { listOwnerMedia } from "@/lib/media/storage";
import { ClinicMediaManager } from "@/components/clinic-media-manager";
import { ClinicProfileEditor } from "@/components/clinic-profile-editor";
export const dynamic = "force-dynamic";
export default async function MediaPage({
  params,
}: {
  params: Promise<{ clinicId: string }>;
}) {
  const { clinicId } = await params;
  let scope;
  try {
    scope = await requireClinicMembership(clinicId, ["owner", "doctor"]);
  } catch {
    redirect("/access-denied");
  }
  const { profile, branch, items } = await load(scope, clinicId);
  return (
    <section className="wrap page-section">
      <h1>پروفایل و تصویرهای {profile.name}</h1>
      <Link className="text-link" href={`/workspace/clinics/${clinicId}`}>
        بازگشت به فضای کلینیک
      </Link>
      <div className="card-grid">
        <ClinicProfileEditor
          clinicId={clinicId}
          profile={{
            insuranceContracts: profile.insuranceContracts,
            name: profile.name,
            description: profile.description,
            publicPhone: profile.publicPhone,
            publicAddress: profile.publicAddress,
            languages: profile.languages,
            amenities: profile.amenities,
            faq: profile.faq,
            profileStatus: profile.profileStatus,
            profileReviewReason: profile.profileReviewReason,
          }}
          branch={
            branch
              ? {
                  name: branch.name,
                  city: branch.city,
                  address: branch.address,
                }
              : null
          }
        />
        <ClinicMediaManager clinicId={clinicId} items={items} />
      </div>
    </section>
  );
}
async function load(scope: AuthorizedClinicScope, clinicId: string) {
  try {
    const [profile] = await db
      .select()
      .from(clinics)
      .where(eq(clinics.id, clinicId))
      .limit(1);
    if (!profile) throw new Error("Unavailable");
    const [branch] = await db
      .select()
      .from(clinicBranches)
      .where(
        and(
          eq(clinicBranches.clinicId, clinicId),
          eq(clinicBranches.isProfileBranch, true),
        ),
      )
      .limit(1);
    const items = await listOwnerMedia(scope);
    return { profile, branch, items };
  } catch {
    throw new Error("Clinic workspace unavailable");
  }
}
