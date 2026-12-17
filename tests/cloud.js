// Two independent extension installations; an in-memory Auth/PostgREST contract fixture.
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdtemp, cp, readFile, writeFile, rm } from "node:fs/promises";
import { browser } from "./browser.js";
import { createServer } from "node:http";
const accounts = new Map(),
  sessions = new Map(),
  records = new Map(),
  clients = [];
let offline = false,
  revoked = false;
const managed = process.argv.includes("--managed");
const operations = [];
const options = {
  provider: "openai",
  ai: true,
  custom: true,
  automatic: true,
  google: true,
  announcement: "Demo",
};
const server = createServer(async (req, res) => {
  if (req.url === "/form") {
    res.writeHead(200, { "Content-Type": "text/html" });
    return res.end("<label>Full name<input></label>");
  }
  const url = new URL(req.url, "http://localhost"),
    path = url.pathname;
  const send = (body, status = 200) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  };
  let raw = "";
  for await (const part of req) raw += part;
  const body = JSON.parse(raw || "{}");
  if (offline) return send({}, 503);
  const login = (user) => {
    const access_token = crypto.randomUUID(),
      refresh_token = crypto.randomUUID();
    sessions.set(access_token, user);
    sessions.set(refresh_token, user);
    send({ user, access_token, refresh_token, expires_in: 3600 });
  };
  if (
    path === "/auth/v1/verify" &&
    body.type === "invite" &&
    body.token === "654321" &&
    managed
  ) {
    const user = { email: body.email, id: crypto.randomUUID() };
    accounts.set(user.email, { user });
    return login(user);
  }
  if (path === "/auth/v1/signup") {
    const user = { email: body.email, id: crypto.randomUUID() };
    accounts.set(body.email, { user, password: body.password });
    return login(user);
  }
  if (path === "/auth/v1/token") {
    if (body.refresh_token) return login(sessions.get(body.refresh_token));
    const a = accounts.get(body.email);
    return a && a.password === body.password ? login(a.user) : send({}, 400);
  }
  if (path === "/auth/v1/recover") return send({});
  if (
    path === "/auth/v1/verify" &&
    body.type === "recovery" &&
    body.token === "123456"
  )
    return login(accounts.get(body.email).user);
  const user = sessions.get(req.headers.authorization?.slice(7));
  if (!user) return send({}, 401);
  if (path === "/access")
    return revoked
      ? send({}, 403)
      : send({ owner: false, uid: user.id, options, usage: [] });
  if (path.startsWith("/events/")) {
    operations.push([path, body]);
    return send({ ok: true });
  }
  if (path === "/auth/v1/user" && req.method === "PUT") {
    accounts.get(user.email).password = body.password;
    return send(user);
  }
  if (path === "/auth/v1/logout") return send({});
  if (path === "/suggest") return send({ key: "Skills", draft: "" });
  if (path !== "/rest/v1/filler_profiles") return send({}, 404);
  const row = records.get(user.id);
  if (req.method === "GET") return send(row ? [row] : []);
  if (req.method === "POST" && row) return send({}, 409);
  if (
    req.method === "PATCH" &&
    url.searchParams.get("revision") !== "eq." + row.revision
  )
    return send([]);
  const next = {
    profile: {},
    theme: "system",
    ...row,
    ...body,
    revision: crypto.randomUUID(),
  };
  records.set(user.id, next);
  send([next]);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const root = await mkdtemp(join(tmpdir(), "uaf-cloud-"));
async function device(name) {
  const dir = join(root, name);
  await cp("dist", dir, { recursive: true });
  const file = join(dir, "manifest.json"),
    manifest = JSON.parse(await readFile(file, "utf8"));
  manifest.host_permissions = ["http://127.0.0.1/*", "https://example.test/*"];
  await writeFile(file, JSON.stringify(manifest));
  await writeFile(
    join(dir, "cloud.json"),
    JSON.stringify({
      managed,
      supabase: "https://example.test",
      publishableKey: "sb_publishable_fixture",
      aiOrigin: "https://example.test",
    }),
  );
  const workerFile = join(dir, "worker.js");
  const shim = `const realFetch=globalThis.fetch.bind(globalThis);globalThis.fetch=(u,o)=>realFetch(String(u).replace('https://example.test','http://127.0.0.1:${server.address().port}'),o);`;
  await writeFile(workerFile, shim + (await readFile(workerFile, "utf8")));
  const { ctx, base, worker } = await browser(dir);
  clients.push(ctx);
  const page = await ctx.newPage();
  page.setDefaultTimeout(6000);
  await page.goto(base + "dashboard.html#account");
  const run = async (action, params = {}) => {
    const value = await page.evaluate((m) => chrome.runtime.sendMessage(m), {
      action,
      ...params,
    });
    if (value.error) throw Error(value.error);
    return value;
  };
  const storage = () =>
    worker.evaluate(async () => ({
      local: await chrome.storage.local.get(null),
      ram: await chrome.storage.session.get(null),
    }));
  const button = (n) => page.getByRole("button", { name: n, exact: true });
  async function login(
    register = false,
    trusted = false,
    password = "Demo-testing-123",
  ) {
    if (managed && register) {
      await button("Accept invitation").click();
      assert.equal(await button("Register").count(), 0);
      await page.getByLabel("Account email").fill("demo@example.test");
      await page.getByLabel("New password").fill(password);
      await page.getByLabel("Invitation code").fill("654321");
      await button("Accept invitation").click();
      await page.getByText("Invitation accepted. Sign in.").waitFor();
      register = false;
    }
    if (register) await button("Register").click();
    await page.getByLabel("Account email").fill("demo@example.test");
    await page.getByLabel("Password", { exact: true }).fill(password);
    if (trusted) await page.getByLabel("Remember me", { exact: false }).check();
    await button(register ? "Register" : "Sign in").click();
    await button("Sign out & clear cache").waitFor();
  }
  return { page, run, storage, login, button, worker };
}
try {
  const a = await device("one"),
    b = await device("two");
  await a.login(true, true);
  await a.page.getByText("My profile", { exact: true }).click();
  await a.page.getByLabel("Full name").fill("Taylor Demo");
  await a.button("Add answer").click();
  await a.page.getByLabel("Question").fill("Languages");
  await a.page.getByLabel("Answer", { exact: true }).fill("Tamil");
  await a.button("Save profile").click();
  await a.page.getByText("Profile saved to cloud").waitFor();
  const first = await a.run("workspace");
  assert.equal(first.profile.fullName, "Taylor Demo");
  await a.run("theme", {
    id: first.id,
    revision: first.revision,
    theme: "dark",
  });
  await b.login();
  let second = await b.run("workspace");
  if (managed) {
    const pref = await a.run("workspace");
    await a.run("preference", {
      id: pref.id,
      revision: pref.revision,
      reviewOnly: true,
    });
    second = await b.run("workspace", { force: true });
    assert.equal(second.reviewOnly, true);
    second = await b.run("preference", {
      id: second.id,
      revision: second.revision,
      reviewOnly: false,
    });
    await a.run("workspace", { force: true });
  }
  assert.equal(second.profile.custom[0].value, "Tamil");
  assert.equal(second.theme, "dark");
  assert.equal(second.temporary, true);
  const origin = `http://127.0.0.1:${server.address().port}`;
  await assert.rejects(
    b.run("site", { origin, enabled: true, id: second.id }),
    /manual fill/,
  );
  const form = await b.page.context().newPage();
  await form.goto(origin + "/form");
  const tab = await b.worker.evaluate(
    async (url) => (await chrome.tabs.query({})).find((t) => t.url === url).id,
    form.url(),
  );
  await b.run("fill", { origin, tab, id: second.id });
  assert.equal(await form.getByLabel("Full name").inputValue(), "Taylor Demo");
  if (managed) {
    assert.deepEqual(
      operations.find(([path]) => path === "/events/fill"),
      ["/events/fill", {}],
    );
    await form.evaluate(() => {
      document.body.innerHTML = '<input type="password">';
    });
    const unsupported = await b.run("scan", { origin, tab, id: second.id });
    assert.equal(unsupported.fields.length, 0);
    assert.match(unsupported.message, /No supported fields/);
  }
  await form.close();
  await a.run("site", { origin, enabled: true, id: first.id });
  assert(!(await a.storage()).local.sites?.includes(origin));
  assert.deepEqual((await a.run("workspace")).sites, [origin]);
  await a.run("site", { origin, enabled: false, id: first.id });
  assert.deepEqual((await a.run("workspace")).sites, []);
  const stored = await b.storage();
  assert(!stored.local.sealed && !stored.local.profile);
  await b.run("save", {
    id: second.id,
    revision: second.revision,
    profile: { skills: "Python", fullName: "Edited" },
  });
  const updated = await a.run("workspace", { force: true });
  assert.equal(updated.profile.fullName, "Edited");
  await assert.rejects(
    a.run("save", {
      id: first.id,
      revision: second.revision,
      profile: { city: "Old" },
    }),
    /changed elsewhere/,
  );
  assert.equal(
    (
      await b.run("draft", {
        id: second.id,
        provider: "openai",
        question: "What do you use?",
        context: { Skills: "Python" },
      })
    ).answer,
    "Python",
  );
  offline = true;
  await assert.rejects(b.run("workspace", { force: true }));
  offline = false;
  await b.button("Sign out & clear cache").click();
  await b.button("Sign in").waitFor();
  const clean = await b.storage();
  for (const key of ["session", "snapshot", "ai", "allowedSites"])
    assert(!clean.ram[key]);
  assert(!clean.local.profile && !clean.local.sealed);
  const trusted = await a.storage();
  assert(trusted.local.sealed && !trusted.local.profile);
  await Promise.all([
    a.page.waitForEvent("load"),
    a.worker.evaluate(() => chrome.storage.session.clear()),
  ]);
  await a.page.getByLabel("Full name").waitFor();
  const restored = await a.run("workspace");
  assert.equal(restored.profile.fullName, "Edited");
  const empty = await a.run("erase", {
    id: restored.id,
    revision: restored.revision,
  });
  assert(!empty.profile.fullName);
  await a.page.getByText("Account", { exact: true }).click();
  await a.button("Sign out & clear cache").click();
  await a.button("Sign in").waitFor();
  assert(!(await a.storage()).local.sealed);
  await b.run("recover", { email: "demo@example.test" });
  await b.run("reset", {
    email: "demo@example.test",
    code: "123456",
    password: "Updated-demo-123",
  });
  await assert.rejects(
    b.run("login", {
      email: "demo@example.test",
      password: "Demo-testing-123",
    }),
  );
  if (managed) {
    await b.login(false, false, "Updated-demo-123");
    revoked = true;
    await b.page.reload();
    await b.button("Sign in").waitFor();
    assert(!(await b.storage()).ram.snapshot);
    await assert.rejects(b.run("fill", { origin, tab }), /Sign in/);
    await assert.rejects(b.run("register", {}), /invitation/);
    console.log(
      "Invitation, shared preference, anonymous event body, unsupported form, revocation and cache cleanup passed",
    );
  }
  console.log(
    "Two installations: registration, login, sync, conflict, cloud AI, offline failure, logout, persistence, deletion and recovery passed (simulated HTTP service)",
  );
} catch (e) {
  for (const c of clients)
    console.log(
      (await c.pages().at(-1).locator("body").innerText()).slice(0, 450),
    );
  throw e;
} finally {
  await Promise.all(clients.map((c) => c.close()));
  server.close();
  await rm(root, { recursive: true, force: true });
}
