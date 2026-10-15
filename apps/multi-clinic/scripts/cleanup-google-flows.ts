import {config} from "dotenv";
config({path:".env.local",quiet:true});
async function main(){const {cleanupExpiredGoogleFlows}=await import("../src/lib/auth/google-retention");console.log(await cleanupExpiredGoogleFlows());}
main().catch(()=>{console.error("Temporary identity cleanup failed");process.exitCode=1;}).finally(async()=>{const {pool}=await import("../src/db/client");await pool.end();});
