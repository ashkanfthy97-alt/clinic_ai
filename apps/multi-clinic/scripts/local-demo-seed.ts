import { config } from "dotenv";
import { Pool } from "pg";
config({ path: ".env.local", quiet: true });
async function main() {
 const url=new URL(process.env.DATABASE_URL ?? "postgresql://invalid");
 if(process.env.NODE_ENV === "production" || process.env.LOCAL_DEMO_MODE !== "true" || url.hostname !== "127.0.0.1" || url.port !== "55432" || url.pathname !== "/clinicai_local") throw new Error("Demo seed requires the isolated local database.");
 const { hashPassword }=await import("../src/lib/auth/password");
 const { encryptMfaSecret,totpCode }=await import("../src/lib/auth/mfa");
 const { encryptPatientPhone,patientPhoneLookupHash }=await import("../src/lib/patients/phone");
 const pool=new Pool({connectionString:url.href}); const client=await pool.connect();
 try {
 await client.query("BEGIN");
 const password=process.env.LOCAL_DEMO_PASSWORD;
 if(!password) throw new Error("Local demo password missing");
 const hash=await hashPassword(password);
 const addUser=async(email:string,name:string,kind:string,role:string)=> (await client.query("INSERT INTO users(email,display_name,password_hash,account_kind,platform_role,medical_license_number) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(lower(email)) DO UPDATE SET display_name=excluded.display_name RETURNING id",[email,name,hash,kind,role,kind==='doctor'?'DEMO-LOCAL-ONLY':null])).rows[0].id as string;
 const admin=await addUser(process.env.LOCAL_ADMIN_EMAIL||'admin@clinicai.local','مدیر پلتفرم نمایشی','staff','platform_admin');
 const doctor=await addUser('doctor@clinicai.local','دکتر نمایشی','doctor','member');
 const secretary=await addUser('secretary@clinicai.local','منشی نمایشی','staff','member');
 const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
 const raw=process.env.LOCAL_DEMO_MFA_SECRET;if(!raw) throw new Error('Local MFA secret missing');
 const secret=Array.from(raw).map(c=>alphabet[parseInt(c,16)]).join('');
 await client.query('INSERT INTO admin_mfa(user_id,secret_ciphertext,enabled_at,recovery_hashes) VALUES($1,$2,now(),$3) ON CONFLICT(user_id) DO NOTHING',[admin,encryptMfaSecret(secret),JSON.stringify([])]);
 const mobile='+989121234567',lookup=patientPhoneLookupHash(mobile);
 const patient=(await client.query('INSERT INTO patient_identities(phone_ciphertext,phone_lookup_hash) VALUES($1,$2) ON CONFLICT(phone_lookup_hash) DO UPDATE SET phone_lookup_hash=excluded.phone_lookup_hash RETURNING id',[encryptPatientPhone(mobile),lookup])).rows[0].id;
 const categories=[['dentistry','دندان‌پزشکی'],['screening','غربالگری'],['physiotherapy','فیزیوتراپی'],['internal','داخلی']];
 for(const [slug,category] of categories) {
  const clinicDoctor=slug==='dentistry'?doctor:await addUser(`doctor-${slug}@clinicai.local`,`دکتر نمایشی ${category}`,'doctor','member');
  const clinicSecretary=slug==='dentistry'?secretary:await addUser(`secretary-${slug}@clinicai.local`,`منشی نمایشی ${category}`,'staff','member');
  const clinic=(await client.query("INSERT INTO clinics(slug,name,treatment_category,description,public_phone,public_address,status,profile_status) VALUES($1,$2,$3,$4,'02112345678','تهران، نشانی نمایشی','active','published') ON CONFLICT(slug) DO UPDATE SET slug=excluded.slug RETURNING id",[`demo-${slug}`,`مطب نمایشی ${category}`,category,'اطلاعات ساختگی برای بررسی محلی'])).rows[0].id;
  if(slug!=='dentistry') await client.query('UPDATE clinic_memberships SET active=false WHERE clinic_id=$1 AND user_id=ANY($2::uuid[])',[clinic,[doctor,secretary]]);
  await client.query("INSERT INTO clinic_memberships(clinic_id,user_id,role,active) VALUES($1,$2,'doctor',true),($1,$3,'receptionist',true) ON CONFLICT(clinic_id,user_id) DO UPDATE SET active=true",[clinic,clinicDoctor,clinicSecretary]);
  let branch=(await client.query('SELECT id FROM clinic_branches WHERE clinic_id=$1 LIMIT 1',[clinic])).rows[0]?.id;
  if(!branch) branch=(await client.query("INSERT INTO clinic_branches(clinic_id,name,building_name,city,address,is_published,is_profile_branch) VALUES($1,'شعبه اصلی','ساختمان پزشکان نمایشی','تهران','نشانی ساختگی',true,true) RETURNING id",[clinic])).rows[0].id;
  if(slug!=='dentistry') await client.query('UPDATE clinic_practitioners SET user_id=$2 WHERE clinic_id=$1 AND user_id=$3',[clinic,clinicDoctor,doctor]);
  const practitioner=(await client.query('INSERT INTO clinic_practitioners(clinic_id,user_id,display_name,specialty,credential_verified) VALUES($1,$2,$3,$4,true) ON CONFLICT(clinic_id,user_id) DO UPDATE SET specialty=excluded.specialty RETURNING id',[clinic,clinicDoctor,'دکتر نمایشی',category])).rows[0].id;
  let service=(await client.query('SELECT id FROM services WHERE clinic_id=$1 LIMIT 1',[clinic])).rows[0]?.id;
  if(!service) service=(await client.query("INSERT INTO services(clinic_id,name,category,duration_minutes,booking_policy,cancellation_policy,confirmation_mode,status) VALUES($1,$2,$3,30,'رزرو نمایشی','لغو تا ۲۴ ساعت قبل','immediate','published') RETURNING id",[clinic,`ویزیت ${category}`,category])).rows[0].id;
  await client.query('INSERT INTO practitioner_branches VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[clinic,practitioner,branch]);
  await client.query('INSERT INTO service_branches VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[clinic,service,branch]);
  await client.query('INSERT INTO service_practitioners VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[clinic,service,practitioner]);
  const existing=(await client.query('SELECT id FROM weekly_schedules WHERE clinic_id=$1 LIMIT 1',[clinic])).rows.length;
  if(!existing) for(let day=0;day<7;day++) for(const p of [null,practitioner]) await client.query('INSERT INTO weekly_schedules(clinic_id,branch_id,practitioner_id,weekday,start_minute,end_minute) VALUES($1,$2,$3,$4,540,1080)',[clinic,branch,p,day]);
  // Different dates preserve the platform-wide one-patient-per-Tehran-day rule.
  const date=new Date();date.setUTCDate(date.getUTCDate()+categories.findIndex(c=>c[0]===slug));date.setUTCHours(7,0,0,0);
  const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran'}).format(date);
  await client.query("INSERT INTO appointments(clinic_id,branch_id,practitioner_id,service_id,patient_id,patient_lookup_hash,tehran_date,starts_at,ends_at,time_zone,status,idempotency_hash,booking_policy_snapshot,cancellation_policy_snapshot,consent_version,reference_code) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,'Asia/Tehran','confirmed',$10,'رزرو نمایشی','لغو نمایشی','local-demo',$11) ON CONFLICT DO NOTHING",[clinic,branch,practitioner,service,patient,lookup,day,date,new Date(date.getTime()+1800000),`local-demo-${slug}`,`DEMO-${slug}`]);
 }
 await client.query('COMMIT');
 console.log('Local demo ready: admin@clinicai.local, doctor@clinicai.local, secretary@clinicai.local; password from .env.local LOCAL_DEMO_PASSWORD. Patient: 09121234567, OTP shown only in local development.');
 console.log(`Current local administrator MFA code: ${totpCode(secret)} (expires every 30 seconds).`);
 }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();await pool.end();}
}
void main();
