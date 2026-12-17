import { browser } from "./browser.js";
import assert from "node:assert/strict";
const { ctx, base } = await browser();
try {
  const p = await ctx.newPage();
  p.setDefaultTimeout(4000);
  await p.goto(base + "dashboard.html");
  await p.getByText("Add answer").click();
  await p.getByLabel("Question").fill("My favourite subject");
  await p.getByLabel("Remove").click();
  await p.getByText("Settings", { exact: true }).click();
  await p.getByLabel("Theme").selectOption("dark");
  await p.waitForSelector("html[data-theme=dark]");
  for (const width of [380, 1280]) {
    await p.setViewportSize({ width, height: 720 });
    assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  }
  console.log("Navigation, custom rows, theme and settings widths passed");
} finally {
  await ctx.close();
}
