import assert from "node:assert/strict";
import test from "node:test";
import { getPublicOrigin } from "../src/lib/public-origin.ts";

test("canonical public origin accepts an HTTPS origin and removes a trailing slash", () => {
  assert.equal(getPublicOrigin("https://clinic.example/", true), "https://clinic.example");
});

test("production public origin rejects HTTP, paths, query strings and credentials", () => {
  for (const value of ["http://clinic.example", "https://clinic.example/path", "https://clinic.example/?x=1", "https://user:pass@clinic.example"]) {
    assert.equal(getPublicOrigin(value, true), null);
  }
});

test("local public origin permits loopback HTTP but rejects arbitrary cleartext hosts", () => {
  assert.equal(getPublicOrigin("http://localhost:3000", false), "http://localhost:3000");
  assert.equal(getPublicOrigin("http://clinic.example", false), null);
});
