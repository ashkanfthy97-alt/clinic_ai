import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, writeFile, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

test('deployment configuration protects clinical secrets and persistent media without exposing PostgreSQL', async (t) => {
  const version = spawnSync('docker', ['compose', 'version'], { encoding: 'utf8' });
  if (version.error?.code === 'ENOENT' || version.status !== 0) {
    t.skip('Docker Compose CLI unavailable; run the documented static configuration check separately');
    return;
  }
  const directory = await mkdtemp(join(tmpdir(), 'multi-clinic-compose-'));
  try {
    const envFile = join(directory, 'validation.env');
    const settings = {
      POSTGRES_PASSWORD: 'validation-only', DATABASE_URL: 'postgresql://validation:validation@db:5432/validation',
      APP_ORIGIN: 'https://validation.invalid', AUTH_TRUST_PROXY: 'false', PATIENT_OTP_PROVIDER: '',
      MEDIA_STORAGE_PATH: '/unexpected-host-path', MULTI_CLINIC_WEB_IMAGE: 'network-health-web:validation',
    };
    for (const name of ['SESSION_SECRET', 'AUTH_RATE_LIMIT_SECRET', 'MFA_ENCRYPTION_KEY', 'PATIENT_PHONE_ENCRYPTION_KEY',
      'PATIENT_PHONE_LOOKUP_SECRET', 'PATIENT_OTP_HASH_SECRET', 'PATIENT_SESSION_SECRET', 'CLINICAL_RECORD_ENCRYPTION_KEY']) {
      settings[name] = '00'.repeat(32);
    }
    await writeFile(envFile, Object.entries(settings).map(([key, value]) => `${key}=${value}`).join('\n'));
    const result = spawnSync('docker', ['compose', '--env-file', envFile, '-f', fileURLToPath(new URL('../compose.yaml', import.meta.url)), '--profile', 'ops', 'config', '--format', 'json'], {
      encoding: 'utf8', env: { ...process.env, ...settings }, timeout: 20_000,
    });
    assert.equal(result.status, 0, result.stderr);
    const config = JSON.parse(result.stdout);
    const { web, db, migrate } = config.services;
    assert.equal(web.environment.CLINICAL_RECORD_ENCRYPTION_KEY, settings.CLINICAL_RECORD_ENCRYPTION_KEY);
    assert.equal(web.environment.MEDIA_STORAGE_PATH, '/app/media');
    assert.ok(web.volumes.some(volume => volume.type === 'volume' && volume.source === 'media_data' && volume.target === '/app/media'));
    assert.ok(db.volumes.some(volume => volume.type === 'volume' && volume.source === 'postgres_data'));
    assert.equal(db.ports, undefined);
    assert.ok(web.ports.every(port => port.host_ip === '127.0.0.1'));
    assert.equal(web.user, '1000:1000');
    assert.equal(migrate.user, '1000:1000');
    assert.equal(migrate.build.target, 'operations');
    assert.match(web.healthcheck.test.join(' '), /\/api\/ready/);
    assert.equal(web.build.args, undefined);
    assert.equal(migrate.build.args, undefined);

    // Missing a required encryption key must stop configuration before startup.
    const missing = spawnSync('docker', ['compose', '--env-file', envFile, '-f', fileURLToPath(new URL('../compose.yaml', import.meta.url)), 'config', '--quiet'], {
      encoding: 'utf8', env: { ...process.env, ...settings, CLINICAL_RECORD_ENCRYPTION_KEY: '' }, timeout: 20_000,
    });
    assert.notEqual(missing.status, 0);
    assert.match(missing.stderr, /CLINICAL_RECORD_ENCRYPTION_KEY/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

// Local database files and private browser artifacts must never enter an image.
test('docker context excludes isolated local data',async()=>{const source=await readFile(new URL('../.dockerignore',import.meta.url),'utf8');assert.match(source,/^\.local-dev$/m);});
