import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const navSource = readFileSync(new URL("../src/components/layout/shell-nav.tsx", import.meta.url), "utf8");
const topbarSource = readFileSync(new URL("../src/components/layout/topbar.tsx", import.meta.url), "utf8");

test("mobile navigation uses a labelled native modal dialog with keyboard dismissal", () => {
  assert.match(navSource, /<dialog[\s\S]*?aria-labelledby="clinicai-mobile-menu-title"/);
  assert.match(navSource, /\.showModal\(\)/);
  assert.match(navSource, /onCancel=\{/);
});

test("mobile navigation opener points to the dialog and exposes expanded state", () => {
  assert.match(topbarSource, /aria-controls="clinicai-mobile-menu"/);
  assert.match(topbarSource, /aria-expanded=\{menuOpen\}/);
});
