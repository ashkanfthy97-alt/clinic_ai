import test from "node:test";
import assert from "node:assert/strict";
import { resolveTheme, defaultTheme } from "../src/lib/theme.ts";
test("blue is the default and unknown preferences cannot change it", () => {
  assert.equal(defaultTheme, "blue");
  for (const value of [null, undefined, "invalid", "<script>"]) assert.equal(resolveTheme(value), "blue");
  for (const value of ["blue", "green", "dark"]) assert.equal(resolveTheme(value), value);
});
