// Operational probe only: never exchanges a code or sends any identity credentials.
const discoveryUrl='https://accounts.google.com/.well-known/openid-configuration';
const jwksUrl='https://www.googleapis.com/oauth2/v3/certs';
type Check={status:number|null;valid:boolean};
async function check(url:string,validate:(data:Record<string,unknown>)=>boolean,request:typeof fetch):Promise<Check>{
 let status:number|null=null;
 try{
  const response=await request(url,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
  status=response.status;
  if(!response.ok)return {status,valid:false};
  const reader=response.body?.getReader();if(!reader)return {status,valid:false};
  let bytes=0,text='';const decoder=new TextDecoder();
  while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>32768){await reader.cancel();return {status,valid:false}}text+=decoder.decode(value,{stream:true})}
  text+=decoder.decode();const data:unknown=JSON.parse(text);
  return {status,valid:!!data&&typeof data==='object'&&!Array.isArray(data)&&validate(data as Record<string,unknown>)};
 }catch{return {status,valid:false}}
}
export async function googleNetworkPreflight(request:typeof fetch=fetch){
 const [discovery,jwks]=await Promise.all([
  check(discoveryUrl,data=>data.issuer==='https://accounts.google.com'&&data.jwks_uri===jwksUrl,request),
  check(jwksUrl,data=>Array.isArray(data.keys)&&data.keys.some(key=>key&&typeof key==='object'&&key.kty==='RSA'&&typeof key.kid==='string'&&typeof key.n==='string'&&typeof key.e==='string'),request),
 ]);
 return {ready:discovery.valid&&jwks.valid,discovery,jwks};
}
