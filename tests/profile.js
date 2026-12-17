import { browser } from "./browser.js";
import assert from "node:assert/strict";
const { ctx, base } = await browser();
try {
  const p = await ctx.newPage();
  p.setDefaultTimeout(4000);
  await p.goto(base + "dashboard.html");
  const name = p.getByLabel("Full name");
  await name.fill("Jordan Demo");
  await p.getByText("Add answer").click();
  await p.getByLabel("Question").fill("Available weekends");
  await p.getByLabel("Answer", { exact: true }).fill("Yes");
  for (const value of ["Jordan Demo", "Updated Demo"]) {
    await name.fill(value);
    await p.getByText("Save profile").click();
    await p.getByText("Profile saved", { exact: false }).waitFor();
    await p.reload();
    assert.equal(await name.inputValue(), value);
    assert.equal(
      await p.getByLabel("Answer", { exact: true }).inputValue(),
      "Yes",
    );
  }
  p.once("dialog", (d) => d.accept());
  await Promise.all([
    p.waitForEvent("load"),
    p.getByText("Delete profile").click(),
  ]);
  assert.equal(await name.inputValue(), "");
  assert.equal(await p.getByLabel("Question").count(), 0);
  console.log("Profile save, edit, custom answers, reload and deletion passed");
} finally {
  await ctx.close();
}
