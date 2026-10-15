import {GoogleVerification} from '@/components/google-verification';
export const dynamic='force-dynamic';
export default async function VerifyGoogle({searchParams}:{searchParams:Promise<{error?:string}>}){const query=await searchParams;return <GoogleVerification failed={Boolean(query.error)}/>}
