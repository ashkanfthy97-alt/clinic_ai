import assert from "node:assert/strict";
import test from "node:test";

test("a visitor can see the dental services and start booking without login", async () => {
  const base = process.env.CLINICAI_TEST_BASE_URL;
  if (!base) return;
  const response = await fetch(base, { redirect: "manual" });
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /href="\/book"/);
  assert.match(html, /id="services"/);
  assert.match(html, /رزرو نوبت/);
});
