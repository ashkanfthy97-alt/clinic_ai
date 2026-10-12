import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { PgDialect } from "drizzle-orm/pg-core";
import { readFile, readdir } from "node:fs/promises";

test("public-search: published branches of active clinics only; shared building and literal hostile input", async () => {
  assert.equal(
    process.env.DATABASE_URL,
    undefined,
    "integration test refuses an external DATABASE_URL",
  );
  assert.equal(
    process.env.TEST_DATABASE_URL,
    undefined,
    "integration test refuses an external TEST_DATABASE_URL",
  );
  const production = await import("../src/lib/tenancy/public.ts");
  assert.equal(
    typeof production.buildPublicClinicSearchSql,
    "function",
    "parameterized production search query must exist",
  );
  const database = new PGlite();
  try {
    for (const file of (
      await readdir(new URL("../src/db/migrations/", import.meta.url))
    )
      .filter((name) => name.endsWith(".sql"))
      .sort()) {
      await database.exec(
        await readFile(
          new URL(`../src/db/migrations/${file}`, import.meta.url),
          "utf8",
        ),
      );
    }
    for (const [i, name, status] of [
      [1, "كلينيك\u200cياس", "active"],
      [2, "درمانگاه امید", "active"],
      [3, "پنهان", "suspended"],
      [4, "در انتظار", "pending_setup"],
    ]) {
      const id = `00000000-0000-0000-0000-${String(i).padStart(12, "0")}`;
      await database.query(
        "INSERT INTO clinics (id,slug,name,treatment_category,status,profile_status) VALUES ($1,$2,$3,$4,$5,'published')",
        [id, `clinic-${i}`, name, "عمومی", status],
      );
      await database.query(
        "INSERT INTO clinic_branches (clinic_id,name,building_name,city,address,is_published) VALUES ($1,$2,$3,$4,$5,$6)",
        [id, "مرکزی", "ساختمان پزشكان\u200cبهار", "تهران", "نشانی عمومی", true],
      );
    }
    await database.exec(
      "INSERT INTO clinic_branches (clinic_id,name,building_name,city,address,is_published) VALUES ('00000000-0000-0000-0000-000000000001','خصوصی','ساختمان مخفی','تهران','نشانی مخفی',false)",
    );
    const search = async (term, limit) => {
      const query = new PgDialect().sqlToQuery(
        production.buildPublicClinicSearchSql(term, limit),
      );
      return (await database.query(query.sql, query.params)).rows;
    };
    assert.deepEqual((await search("")).map((row) => row.slug).sort(), [
      "clinic-1",
      "clinic-2",
    ]);
    assert.equal((await search("کلینیک یاس")).length, 1);
    assert.equal((await search("پزشکان بهار")).length, 2);
    assert.equal((await search("مخفی")).length, 0);
    assert.equal((await search("' OR 1=1 --")).length, 0);
    assert.equal((await search("%")).length, 0);
    assert.equal((await search("_")).length, 0);
    assert.equal((await search("ی".repeat(121))).length, 0);
    assert.equal((await search("", 1)).length, 1);
    await database.exec(
      "INSERT INTO clinics (slug,name,treatment_category,status,profile_status) VALUES ('draft','Draft','General','active','draft')",
    );
    await database.exec(
      "INSERT INTO clinic_branches(clinic_id,name,city,address,is_published) SELECT id,'Draft','City','Address',true FROM clinics WHERE slug='draft'",
    );
    assert.equal((await search("Draft")).length, 0);
    const row = (await search("یاس"))[0];
    assert.equal(row.buildingName, "ساختمان پزشكان\u200cبهار");
    assert.equal(row.address, "نشانی عمومی");
    assert.equal("publicPhone" in row, false);
    assert.equal("status" in row, false);
  } finally {
    await database.close();
  }
});
