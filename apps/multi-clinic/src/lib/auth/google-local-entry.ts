import {getRequestSurface} from '@/lib/host-policy';

// The expected development callback uses plain localhost. This entry
// changes the complete browser origin before OAuth; it never moves a session.
export function isLocalGoogleLoginHost(host:string|null) {
 return process.env.NODE_ENV!=='production'&&host?.toLowerCase()==='localhost:3100'&&getRequestSurface(host)==='legacy';
}

export function isManagerLogin(host:string|null,requestedSurface:unknown) {
 return getRequestSurface(host)==='manager'||(isLocalGoogleLoginHost(host)&&requestedSurface==='manager');
}

export function developmentGoogleEntryOrigin(host:string|null) {
 if(!isLocalGoogleLoginHost('localhost:3100')||!host||!['public.localhost:3100','manager.localhost:3100','my.clinic.localhost:3100'].includes(host.toLowerCase())||!getRequestSurface(host))return null;
 return 'http://localhost:3100';
}
