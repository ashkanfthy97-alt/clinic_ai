import "server-only";
import {sql} from "drizzle-orm";
import {db} from "@/db/client";
// At most 1,000 expired rows per table/run; never touches persistent account links or medical records.
export async function cleanupExpiredGoogleFlows(now=new Date()){
 const before=new Date(now.getTime()-3600000);
 const attempts=await db.execute(sql`DELETE FROM google_attempts WHERE id IN (SELECT id FROM google_attempts WHERE expires_at < ${before} ORDER BY expires_at LIMIT 1000) RETURNING id`);
 const pending=await db.execute(sql`DELETE FROM google_pending WHERE id IN (SELECT id FROM google_pending WHERE expires_at < ${before} ORDER BY expires_at LIMIT 1000) RETURNING id`);
 return {attempts:attempts.rows.length,pending:pending.rows.length};
}
