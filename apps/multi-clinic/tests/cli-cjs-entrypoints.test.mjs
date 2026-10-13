import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { transform } from "esbuild";

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("deployment CLI entrypoints can be transformed to CommonJS", async () => {
  for (const entrypoint of ["src/db/migrate.ts", "scripts/bootstrap-platform-admin.ts"]) {
    const source = await readFile(path.join(appRoot, entrypoint), "utf8");
    await assert.doesNotReject(
      transform(source, {
        loader: "ts",
        format: "cjs",
        target: "node22",
        sourcefile: entrypoint,
      }),
      `${entrypoint} must not use top-level await in a CommonJS transform`,
    );
  }
});
