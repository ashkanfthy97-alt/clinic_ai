import {GoogleVerification} from '@/components/google-verification';
import {headers} from 'next/headers';
import {getRequestSurface} from '@/lib/host-policy';
export const dynamic='force-dynamic';
export default async function VerifyGoogle({searchParams}:{searchParams:Promise<{error?:string}>}){
 const query=await searchParams;
 const surface=getRequestSurface((await headers()).get('host'));
 return <GoogleVerification failed={Boolean(query.error)} failureCode={query.error} retryHref={surface==='public'?'/patient':'/login'}/>;
}
