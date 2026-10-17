export function recoveryFragmentToken(fragment:string):string|null {
 const value=new URLSearchParams(fragment.replace(/^#/, '')).get('token');
 return value&&/^[A-Za-z0-9_-]{43}$/.test(value)?value:null;
}
