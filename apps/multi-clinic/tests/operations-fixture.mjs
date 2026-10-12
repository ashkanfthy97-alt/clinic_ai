import { testDatabase, mutation, withRequest } from "./helpers.mjs";
export async function fixture() {
  const d = await testDatabase();
  const { createSession, sessionCookieName } =
    await import("../src/lib/auth/session.ts");
  const { requireClinicMembership } =
    await import("../src/lib/auth/authorization.ts");
  const clinic = async (slug) =>
    (
      await d.query(
        "INSERT INTO clinics(slug,name,treatment_category,status,profile_status) VALUES ($1,'کلینیک','عمومی','active','published') RETURNING id",
        [slug],
      )
    ).rows[0].id;
  const a = await clinic("clinic-a"),
    b = await clinic("clinic-b");
  const user = async (role, clinicId = a) => {
    const id = (
      await d.query(
        "INSERT INTO users(email,display_name) VALUES ($1,$2) RETURNING id",
        [`${role}-${clinicId}@test.local`, role],
      )
    ).rows[0].id;
    await d.query(
      "INSERT INTO clinic_memberships(clinic_id,user_id,role) VALUES ($1,$2,$3)",
      [clinicId, id, role],
    );
    const session = await createSession(id);
    const cookie = `${sessionCookieName()}=${session.token}`;
    const request = mutation("/test", {}, cookie);
    const scope = await withRequest(request, () =>
      requireClinicMembership(clinicId, [role]),
    );
    return { id, cookie, scope };
  };
  const owner = await user("owner"),
    manager = await user("manager"),
    doctor = await user("doctor"),
    receptionist = await user("receptionist");
  const branch = async (clinicId) =>
    (
      await d.query(
        "INSERT INTO clinic_branches(clinic_id,name,city,address,is_published,is_profile_branch) VALUES ($1,'مرکزی','تهران','نشانی',true,true) RETURNING id",
        [clinicId],
      )
    ).rows[0].id;
  const branchA = await branch(a),
    branchB = await branch(b);
  const send = async (path, body, actor = owner) => {
    const route =
      await import("../src/app/api/clinics/[clinicId]/operations/[resource]/route.ts");
    const request = mutation(
      `/api/clinics/${a}/operations/${path}`,
      body,
      actor.cookie,
    );
    return withRequest(request, () =>
      route.POST(request, {
        params: Promise.resolve({ clinicId: a, resource: path }),
      }),
    );
  };
  return {
    d,
    a,
    b,
    owner,
    manager,
    doctor,
    receptionist,
    branchA,
    branchB,
    send,
    withRequest,
    mutation,
    requireClinicMembership,
  };
}
