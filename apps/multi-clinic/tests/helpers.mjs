import { AsyncLocalStorage } from "node:async_hooks";
globalThis.AsyncLocalStorage = AsyncLocalStorage;
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import assert from "node:assert/strict";
export async function testDatabase() {
  if (!process.env.NODE_ENV) process.env.NODE_ENV = "test";
  assert.equal(process.env.DATABASE_URL, undefined);
  assert.equal(process.env.TEST_DATABASE_URL, undefined);
  const d = new PGlite();
  for (const f of (
    await readdir(new URL("../src/db/migrations/", import.meta.url))
  )
    .filter((f) => f.endsWith(".sql"))
    .sort())
    await d.exec(
      await readFile(
        new URL("../src/db/migrations/" + f, import.meta.url),
        "utf8",
      ),
    );
  const query = async (config, values = []) => {
    const q = typeof config === "string" ? { text: config, values } : config;
    const r = await d.query(q.text, q.values ?? values, { rowMode: q.rowMode });
    return { ...r, rowCount: r.affectedRows ?? r.rows.length, rows: r.rows };
  };
  globalThis.networkHealthPool = {
    query,
    connect: async () => ({ query, release() {} }),
  };
  process.env.SESSION_SECRET = "session-secret-with-more-than-32-characters";
  process.env.AUTH_RATE_LIMIT_SECRET =
    "rate-secret-with-more-than-32-characters";
  process.env.MFA_ENCRYPTION_KEY = "42".repeat(32);
  return d;
}

export function mutation(url, body, cookie = "") {
  return new Request("http://localhost:3100" + url, {
    method: "POST",
    headers: {
      origin: "http://localhost:3100",
      "content-type": "application/json",
      cookie,
    },
    body: JSON.stringify(body),
  });
}
export async function withRequest(request, callback) {
  const { workUnitAsyncStorage } = await import(
    "next/dist/server/app-render/work-unit-async-storage.external.js"
  );
  const { workAsyncStorage } = await import(
    "next/dist/server/app-render/work-async-storage.external.js"
  );
  const { RequestCookies } = await import(
    "next/dist/compiled/@edge-runtime/cookies/index.js"
  );
  return workAsyncStorage.run({ route: "/", isStaticGeneration: false }, () =>
    workUnitAsyncStorage.run(
      {
        type: "request",
        phase: "render",
        cookies: new RequestCookies(request.headers),
      },
      callback,
    ),
  );
}
