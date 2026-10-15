import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db/client";
import { AuthorizationError, assertPlatformAdmin, requirePlatformAdmin, type PlatformAdminContext } from "@/lib/auth/authorization";
import { boundedText, isUuid } from "@/lib/http";

type Transaction=Parameters<Parameters<typeof db.transaction>[0]>[0];
async function lockAdmin(tx:Transaction,actor:PlatformAdminContext) {
 const result=await tx.execute(sql`SELECT u.id FROM users u JOIN sessions s ON s.user_id=u.id JOIN admin_mfa m ON m.user_id=u.id WHERE u.id=${actor.userId} AND s.id=${actor.sessionId} AND u.platform_role='platform_admin' AND u.disabled_at IS NULL AND s.revoked_at IS NULL AND s.expires_at>now() AND s.mfa_verified_at>now()-interval '12 hours' AND m.enabled_at IS NOT NULL FOR UPDATE OF u,s,m`);
 if(!result.rows.length) throw new AuthorizationError();
}
export async function platformOverview(query = "") {
 await requirePlatformAdmin();
 const clinics=await db.execute(sql`SELECT id,name,slug,treatment_category,status,profile_status FROM clinics WHERE ${!query} OR strpos(lower(replace(replace(name || ' ' || slug || ' ' || treatment_category, 'ي', 'ی'), 'ك', 'ک')), ${query}) > 0 ORDER BY name LIMIT 250`);
 const buildings=await db.execute(sql`SELECT b.id,b.name,b.city,b.address,b.active,count(DISTINCT cb.clinic_id)::integer AS clinic_count,string_agg(DISTINCT c.name, '، ') AS clinic_names FROM medical_buildings b LEFT JOIN clinic_branches cb ON cb.building_id=b.id LEFT JOIN clinics c ON c.id=cb.clinic_id GROUP BY b.id ORDER BY b.name LIMIT 250`);
 const branches=await db.execute(sql`SELECT cb.id,cb.name,c.name AS clinic_name FROM clinic_branches cb JOIN clinics c ON c.id=cb.clinic_id ORDER BY c.name,cb.name LIMIT 250`);
 const users=await db.execute(sql`SELECT u.id,u.email,u.display_name,u.platform_role,u.account_kind,u.disabled_at,count(DISTINCT cm.clinic_id)::integer AS clinic_count FROM users u LEFT JOIN clinic_memberships cm ON cm.user_id=u.id AND cm.active=true GROUP BY u.id ORDER BY u.created_at DESC LIMIT 250`);
 const reports=(await db.execute(sql`SELECT (SELECT count(*)::integer FROM clinics) AS clinics,(SELECT count(*)::integer FROM clinic_applications WHERE status='pending') AS pending,(SELECT count(*)::integer FROM appointments) AS appointments,(SELECT count(*)::integer FROM users WHERE disabled_at IS NULL) AS users`)).rows[0];
 return {clinics:clinics.rows,buildings:buildings.rows,branches:branches.rows,users:users.rows,reports};
}
export async function saveBuilding(actor:PlatformAdminContext,input:Record<string,unknown>) {
 await assertPlatformAdmin(actor);
 const name=boundedText(input.name,160),city=boundedText(input.city,100),address=boundedText(input.address,1000);
 if(!name||!city||!address||(input.id&&!isUuid(String(input.id)))) throw new Error('Invalid building');
 return db.transaction(async tx=>{
  await lockAdmin(tx,actor);
  const result=input.id ? await tx.execute(sql`UPDATE medical_buildings SET name=${name},city=${city},address=${address},updated_at=now() WHERE id=${String(input.id)}::uuid RETURNING id`) : await tx.execute(sql`INSERT INTO medical_buildings(name,city,address) VALUES(${name},${city},${address}) RETURNING id`);
  const id=String(result.rows[0]?.id??'');if(!id) throw new Error('Building unavailable');
  await tx.execute(sql`UPDATE clinic_branches SET building_name=${name} WHERE building_id=${id}::uuid`);
  await tx.execute(sql`INSERT INTO audit_events(actor_user_id,action,target_type,target_id) VALUES(${actor.userId},'platform.building.saved','medical_building',${id})`);
  return id;
 });
}
export async function updateClinicStatus(actor:PlatformAdminContext,id:string,status:'active'|'suspended') {
 if(!isUuid(id)||!['active','suspended'].includes(status)) throw new Error('Invalid clinic');
 await assertPlatformAdmin(actor);
 await db.transaction(async tx=>{
  await lockAdmin(tx,actor);
  // Activation never publishes an unreviewed profile or approves credentials.
  const result=await tx.execute(sql`UPDATE clinics SET status=${status}::clinic_status,updated_at=now() WHERE id=${id}::uuid RETURNING id`);
  if(!result.rows.length)throw new Error('Clinic unavailable');
  await tx.execute(sql`INSERT INTO audit_events(actor_user_id,clinic_id,action,target_type,target_id,metadata) VALUES(${actor.userId},${id},'platform.clinic.status','clinic',${id},${JSON.stringify({status})}::jsonb)`);
 });
}
export async function updateUserStatus(actor:PlatformAdminContext,id:string,disabled:boolean) {
 if(!isUuid(id)||typeof disabled!=='boolean') throw new Error('Invalid user');
 await assertPlatformAdmin(actor);
 await db.transaction(async tx=>{
  await lockAdmin(tx,actor);
  const result=await tx.execute(sql`UPDATE users SET disabled_at=${disabled?new Date():null} WHERE id=${id}::uuid AND platform_role<>'platform_admin' RETURNING id`);
  if(!result.rows.length) throw new AuthorizationError();
  if(disabled)await tx.execute(sql`UPDATE sessions SET revoked_at=now() WHERE user_id=${id}::uuid AND revoked_at IS NULL`);
  await tx.execute(sql`INSERT INTO audit_events(actor_user_id,action,target_type,target_id,metadata) VALUES(${actor.userId},'platform.user.status','user',${id},${JSON.stringify({disabled})}::jsonb)`);
 });
}
export async function linkBranchBuilding(actor:PlatformAdminContext,branchId:string,buildingId:string) {
 if(!isUuid(branchId)||!isUuid(buildingId)) throw new Error('Invalid link');
 await assertPlatformAdmin(actor);
 await db.transaction(async tx=>{
  await lockAdmin(tx,actor);
  const result=await tx.execute(sql`UPDATE clinic_branches cb SET building_id=b.id,building_name=b.name FROM medical_buildings b WHERE cb.id=${branchId}::uuid AND b.id=${buildingId}::uuid AND b.active=true RETURNING cb.clinic_id`);
  if(!result.rows.length)throw new Error('Branch unavailable');
  await tx.execute(sql`INSERT INTO audit_events(actor_user_id,clinic_id,action,target_type,target_id) VALUES(${actor.userId},${String(result.rows[0].clinic_id)},'platform.branch.building','clinic_branch',${branchId})`);
 });
}
