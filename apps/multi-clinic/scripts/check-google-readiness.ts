import {config} from 'dotenv';
import {googleNetworkPreflight} from '../src/lib/auth/google-network-preflight';
import {getSurfaceOrigin} from '../src/lib/host-policy';

async function main(){
 config({path:'.env.local',quiet:true});
 const configured={clientId:Boolean(process.env.GOOGLE_CLIENT_ID),clientSecret:Boolean(process.env.GOOGLE_CLIENT_SECRET),sessionSecret:!!process.env.SESSION_SECRET&&process.env.SESSION_SECRET.length>=32};
 // These are application callback URLs only; secrets, identity, token and provider bodies are never printed.
 const expectedCallbacks=process.env.NODE_ENV==='production'?(['public','manager','clinic'] as const).map(surface=>new URL('/api/google/callback',getSurfaceOrigin(surface)).href):['http://localhost:3100/api/google/callback'];
 const network=await googleNetworkPreflight();
 console.log(JSON.stringify({configured,expectedCallbacks,network,registeredCallbacksVerified:false},null,2));
 if(!Object.values(configured).every(Boolean)||!network.ready)process.exitCode=1;
}
main().catch(()=>{console.error('Google preflight could not run: invalid application configuration.');process.exitCode=1});
