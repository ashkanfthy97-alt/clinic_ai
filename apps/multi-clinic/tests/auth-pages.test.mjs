import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isPathAllowed} from '../src/lib/host-policy.ts';
const read = path => readFileSync(new URL('../'+path, import.meta.url),'utf8');

test('authentication pages keep login, registration, recovery and reset forms separate',()=>{
  const pages = {
    login: ['/api/auth/login','/api/auth/register','/api/auth/password-recovery'],
    register: ['/api/auth/register','/api/auth/login','/api/auth/password-recovery'],
    'password-recovery': ['/api/auth/password-recovery','/api/auth/login','/api/auth/password-recovery/complete'],
    'password-reset': ['/api/auth/password-recovery/complete','/api/auth/login','/api/auth/register'],
  };
  for(const [page,[own,...others]] of Object.entries(pages)){
    const source=read(`src/app/${page}/page.tsx`);
    assert.ok(page==='login'?read('src/components/login-form.tsx').includes(`fetch('${own}'`):source.includes(`endpoint="${own}"`),page);
    for(const other of others) assert.ok(!source.includes(`endpoint="${other}"`),`${page} must not embed ${other}`);
    assert.ok(read('src/components/site-shell.tsx').includes(`'/${page}'`),`${page} uses auth layout`);
  }
  assert.ok(read('src/app/password-recovery/page.tsx').includes('href="/password-reset"'));
  for(const surface of ['clinic','manager']) assert.equal(isPathAllowed(surface,'/password-reset'),true);
  assert.equal(isPathAllowed('public','/password-reset'),false);
});

test('brand uses the transparent 3D raster at its original ratio and removes generated auth wordmark',async()=>{
  const { default: sharp } = await import('sharp');
  const image = await sharp(readFileSync(new URL('../public/brand/clinic-ai-logo-3d.webp',import.meta.url))).metadata();
  assert.equal(image.width,976);
  assert.equal(image.height,840);
  assert.equal(image.hasAlpha,true);
  const component = read('src/components/ui-icon.tsx');
  assert.ok(component.includes('/brand/clinic-ai-logo-3d.webp'));
  assert.ok(component.includes('width={976} height={840}'));
  assert.ok(read('src/app/auth-design.css').includes('object-fit:contain'));
  assert.ok(read('src/app/auth-design.css').includes('.auth-main:after{content:none;display:none}'));
});
