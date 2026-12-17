import { mkdtemp, cp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { browser } from "./browser.js";
import assert from "node:assert/strict";
import { createServer } from "vite";
const server = await createServer({
  configFile: false,
  root: "demo",
  server: { host: "127.0.0.1", port: 5191 },
  logLevel: "error",
});
await server.listen();
const url = server.resolvedUrls.local[0];
const dir = await mkdtemp(join(tmpdir(), "uaf-test-"));
await cp("dist", dir, { recursive: true });
const file = join(dir, "manifest.json"),
  manifest = JSON.parse(await readFile(file, "utf8"));
manifest.host_permissions = ["http://127.0.0.1/*"];
await writeFile(file, JSON.stringify(manifest));
const { ctx, worker, base } = await browser(dir);
try {
  const p = await ctx.newPage(),
    ui = await ctx.newPage();
  const profile = {
    fullName: "Jordan Demo",
    email: "demo@example.org",
    phone: "9000011111",
    country: "India",
    postal: "invalid",
    city: "Mumbai",
    degree: "Master",
    year: "2027",
    university: "Example U",
    birth: "2001-05-01",
    custom: [{ label: "Available weekends", value: "Yes" }],
  };
  await worker.evaluate(
    async ({ profile, url }) => {
      await chrome.storage.local.set({ profile });
    },
    { profile, url },
  );
  await p.goto(url);
  const tab = await worker.evaluate(
    async (url) => (await chrome.tabs.query({})).find((t) => t.url === url).id,
    url,
  );
  await ui.goto(base + `dashboard.html?tab=${tab}#review`);
  const run = async (action, extra = {}) => {
    const result = await ui.evaluate((m) => chrome.runtime.sendMessage(m), {
      tab,
      action,
      ...extra,
    });
    if (result.error) throw Error(result.error);
    return result;
  };
  const before = await run("scan");
  assert.equal(before.fields.length, 13);
  const after = await run("fill");
  console.log(after.message);
  for (const [selector, expected] of Object.entries({
    "#z_97": profile.fullName,
    "[type=email]": profile.email,
    "[type=tel]": profile.phone,
    "[type=number]": profile.year,
    select: "IN",
    "#city": "",
    "[type=date]": "",
    "[pattern]": "",
  }))
    assert.equal(await p.locator(selector).inputValue(), expected, selector);
  assert(await p.locator("[value=m]").isChecked());
  assert(await p.locator("[type=checkbox]").first().isChecked());
  assert(!(await p.locator("[type=checkbox]").last().isChecked()));
  assert.equal(
    await p.locator('[value="Existing answer"]').inputValue(),
    "Existing answer",
  );
  const entry = after.fields.find((f) => f.kind === "date");
  await run("apply", { entry, instance: after.instance });
  assert.equal(await p.locator("[type=date]").inputValue(), profile.birth);
  await assert.rejects(run("apply", { entry, instance: after.instance }));
  assert.equal(await p.evaluate(() => !!window.submitted), false);
  console.log(
    "Fill, validation, duplicate, existing, stale review and non-submission checks passed",
  );
  const origin = new URL(url).origin;
  p.setDefaultTimeout(7000);
  await run("site", { origin, enabled: true });
  await p.bringToFront();
  await p.reload();
  await p.waitForFunction(
    () => document.querySelector("#z_97")?.value === "Jordan Demo",
  );
  assert.equal(await p.locator("[type=checkbox]").first().isChecked(), false);
  await p.getByText("Next section").click();
  await p.waitForFunction(
    () => document.querySelector("#uni")?.value === "Example U",
  );
  await p.goto(url + "advanced.html");
  await p.getByText("React state: Example U").waitFor();
  assert.equal(
    await p.getByLabel("Your answer").inputValue(),
    profile.fullName,
  );
  assert.equal(await p.getByLabel("Country").inputValue(), profile.country);
  assert(
    (await run("scan")).fields.some(
      (f) => f.manual && f.label === "Preferred schedule",
    ),
  );
  await run("site", { origin, enabled: false });
  await p.goto(url);
  assert.equal(await p.locator("#z_97").inputValue(), "");
  console.log(
    "Registered automatic fill, new section, second page, React state, Forms-style heading, datalist, manual widget and removal passed",
  );
} finally {
  await ctx.close();
  await server.close();
  await rm(dir, { recursive: true });
}
