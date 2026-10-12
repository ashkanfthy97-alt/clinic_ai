import assert from "node:assert/strict";
import test from "node:test";
import { t } from "../src/lib/i18n.ts";

test("authenticated assistant tells users not to share clinical data and discloses provider processing", () => {
  assert.match(t.assistant.intro, /پرونده|اطلاعات.*درمانی/);
  assert.match(t.assistant.intro, /ارائه‌دهنده|هوش مصنوعی/);
});
