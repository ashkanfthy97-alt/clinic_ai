import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import importedConfig from "../next.config.ts";
import { buildContentSecurityPolicy, routeRequiresPatientSession, routeRequiresPlatformSession, routeRequiresStaffSession } from "../src/lib/security-policy.ts";

const nextConfig = importedConfig.default ?? importedConfig;

test("production responses include baseline browser security headers and HSTS", async () => {
  const oldNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  const groups = await nextConfig.headers();
  if (oldNodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = oldNodeEnv;
  const headers = Object.fromEntries(groups[0].headers.map(({ key, value }) => [key.toLowerCase(), value]));
  assert.equal(headers["x-content-type-options"], "nosniff");
  assert.equal(headers["x-frame-options"], "DENY");
  assert.equal(headers["referrer-policy"], "no-referrer");
  assert.match(headers["permissions-policy"], /microphone=\(self\)/);
  assert.equal(headers["strict-transport-security"], "max-age=31536000");
});

test("CSP binds executable scripts to a fresh nonce and denies embeds", () => {
  const policy = buildContentSecurityPolicy("random-nonce-1234567890", false);
  assert.match(policy, /script-src 'self' 'nonce-random-nonce-1234567890' 'strict-dynamic'/);
  assert.match(policy, /object-src 'none'/);
  assert.match(policy, /base-uri 'self'/);
  assert.match(policy, /form-action 'self'/);
  assert.match(policy, /frame-ancestors 'none'/);
  assert.match(policy, /connect-src 'self'/);
  assert.doesNotMatch(policy, /unsafe-eval/);
});

test("CSP allows microphone only for same-origin clinic voice and development HMR", () => {
  const production = buildContentSecurityPolicy("random-nonce-1234567890", false);
  const development = buildContentSecurityPolicy("random-nonce-1234567890", true);
  assert.match(production, /media-src 'self' blob:/);
  assert.match(development, /connect-src 'self' ws: wss:/);
  assert.match(development, /unsafe-eval/);
  assert.doesNotMatch(production, /microphone=\(\)/);
});

test("security middleware protects private workspaces while keeping public flows public", () => {
  for (const path of ["/", "/login", "/register", "/forgot-password", "/book", "/book/meshgin-clinic", "/portal/login", "/portal/forgot-password"]) {
    assert.equal(routeRequiresStaffSession(path), false, `${path} must remain public`);
    assert.equal(routeRequiresPatientSession(path), false, `${path} must remain public`);
    assert.equal(routeRequiresPlatformSession(path), false, `${path} must remain public`);
  }
  for (const path of ["/dashboard", "/appointments", "/patients/42", "/availability", "/team"]) {
    assert.equal(routeRequiresStaffSession(path), true, `${path} must require staff authentication`);
  }
  for (const path of ["/portal", "/portal/calendar", "/portal/appointments"]) {
    assert.equal(routeRequiresPatientSession(path), true, `${path} must require patient authentication`);
  }
  assert.equal(routeRequiresPlatformSession("/platform/login"), false);
  for (const path of ["/platform", "/platform/access/1"]) assert.equal(routeRequiresPlatformSession(path), true);
});

test("global styles respect the operating system reduced-motion preference", async () => {
  const styles = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  assert.match(styles, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  assert.match(styles, /animation-duration:\s*0\.01ms\s*!important/);
  assert.match(styles, /transition-duration:\s*0\.01ms\s*!important/);
});
