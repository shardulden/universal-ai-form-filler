import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const db = new PGlite();
const a = crypto.randomUUID(),
  b = crypto.randomUUID();
const act = (uid) =>
  db.query("select set_config('request.jwt.claim.sub',$1,false)", [uid]);
const read = async () => (await db.query("select * from filler_profiles")).rows;
try {
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key); insert into auth.users values ('${a}'),('${b}');
    create function auth.uid() returns uuid language sql stable as $$ select current_setting('request.jwt.claim.sub')::uuid $$;
    grant usage on schema auth to authenticated;`);
  await db.exec(
    await readFile("supabase/migrations/202612170001_profiles.sql", "utf8"),
  );
  await db.exec("set role anon");
  await assert.rejects(read(), { code: "42501" });
  await db.exec("set role authenticated");
  await act(a);
  await db.exec(
    `insert into filler_profiles(profile) values ('{"fullName":"Taylor","custom":[{"label":"Languages","value":"Tamil"}]}')`,
  );
  const [first] = await read();
  assert.equal(first.owner_id, a);
  await act(b);
  assert.deepEqual(await read(), []);
  assert.equal(
    (await db.query("update filler_profiles set theme='dark'")).affectedRows,
    0,
  );
  assert.equal((await db.query("delete from filler_profiles")).affectedRows, 0);
  await assert.rejects(
    db.query("insert into filler_profiles(owner_id) values ($1)", [a]),
    { code: "42501" },
  );
  for (const p of [
    { password: "forbidden" },
    { custom: [{ label: "OTP", value: "123456" }] },
    { phone: "1234567890123456" },
    { fullName: {} },
  ])
    await assert.rejects(
      db.query("insert into filler_profiles(profile) values ($1)", [
        JSON.stringify(p),
      ]),
      { code: "23514" },
    );
  await db.exec("insert into filler_profiles default values");
  await act(a);
  assert.deepEqual(await read(), [first]);
  const update = () =>
    db.query("update filler_profiles set theme='dark' where revision=$1", [
      first.revision,
    ]);
  assert.equal((await update()).affectedRows, 1);
  assert.equal((await update()).affectedRows, 0);
  await db.exec("delete from filler_profiles");
  await act(b);
  assert.equal((await read())[0].owner_id, b);
  console.log(
    "PostgreSQL RLS, validation, owner isolation, stale writes and deletion passed",
  );
} finally {
  await db.close();
}
