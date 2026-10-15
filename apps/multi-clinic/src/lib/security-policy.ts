export function documentPolicy(nonce:string,development:boolean){
 if(!/^[A-Za-z0-9+/=]{20,100}$/.test(nonce))throw new Error('Invalid nonce');
 return ["default-src 'self'",`script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development?" 'unsafe-eval'":''}`,"script-src-attr 'none'","style-src 'self' 'unsafe-inline'","img-src 'self' data: blob:","font-src 'self'","media-src 'self' blob:","worker-src 'self' blob:",`connect-src 'self'${development?' ws: wss:':''}`,"object-src 'none'","base-uri 'self'","form-action 'self'","frame-ancestors 'none'",...(!development?["upgrade-insecure-requests"]:[])].join('; ');
}
