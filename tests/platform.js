import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const db = new PGlite();
const ids = Array.from({ length: 4 }, () => crypto.randomUUID());
const [owner, a, b, unknown] = ids;
async function act(id) {
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
}
const call = async (op, uid = null) =>
  (await db.query("select platform_admin($1,$2) result", [op, uid])).rows[0]
    .result;
const denied = (promise) => assert.rejects(promise, { code: "42501" });
try {
  await db.exec(`create role authenticated;create role service_role;create role anon;create schema auth;
 create table auth.users(id uuid primary key,email text,created_at timestamptz default now(),email_confirmed_at timestamptz);
 create table auth.sessions(id uuid,user_id uuid,created_at timestamptz default now(),not_after timestamptz);
 create function auth.uid() returns uuid language sql stable as $$select current_setting('request.jwt.claim.sub')::uuid$$;
 create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('session_id',auth.uid())$$;
 grant usage on schema auth to authenticated;`);
  for (const id of ids) {
    await db.query("insert into auth.users(id) values($1)", [id]);
    await db.query("insert into auth.sessions(id,user_id) values($1,$1)", [id]);
  }
  for (const migration of [
    "202612170001_profiles",
    "202612170002_platform",
    "202612170003_professional",
  ])
    await db.exec(
      await readFile(`supabase/migrations/${migration}.sql`, "utf8"),
    );
  await db.query(
    "insert into filler_private.members(uid,owner) values($1,true)",
    [owner],
  );
  await assert.rejects(
    db.query("insert into filler_private.members(uid,owner) values($1,true)", [
      a,
    ]),
    { code: "23505" },
  );
  await db.exec("set role authenticated");
  await act(owner);
  await call("invite", a);
  await call("invite", b);
  assert.equal((await call("overview")).users.length, 2);
  await act(unknown);
  await denied(db.exec("select platform_context()"));
  for (const user of [a, b]) {
    await act(user);
    await denied(call("overview"));
    await denied(call("activate", user));
    await denied(db.exec("update filler_private.members set owner=true"));
    await db.exec(
      `insert into filler_profiles(profile) values ('{"city":"Demo","projects":"Volunteer work","certifications":"Example"}')`,
    );
    assert.equal(
      (await db.query("select owner_id from filler_profiles")).rows[0].owner_id,
      user,
    );
  }
  await act(owner);
  assert.equal(
    (await db.query("select * from filler_profiles")).rows.length,
    0,
  );
  await call("suspend", a);
  await act(a);
  await denied(db.exec("select platform_context()"));
  assert.equal((await db.query("delete from filler_profiles")).affectedRows, 0);
  await act(owner);
  await call("activate", a);
  await act(a);
  await denied(db.exec("select platform_context()"));
  await act(owner);
  await call("revoke", b);
  await act(b);
  await denied(db.exec("select platform_context()"));
  await db.exec(
    "reset role;update auth.sessions set created_at=clock_timestamp();set role authenticated",
  );
  await db.exec("select platform_context()");
  await denied(db.exec("select platform_log('ai')"));
  await db.exec("reset role;set role service_role");
  assert.equal(
    (await db.query("select platform_log('ai',$1) ok", [a])).rows[0].ok,
    false,
  );
  console.log(
    "Managed RLS, singleton owner, membership, session cutoff, suspension and profile isolation passed",
  );
} finally {
  await db.close();
}
