import { chromium } from "playwright";
import { resolve } from "node:path";
export async function browser(path = resolve("dist")) {
  const ctx = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${path}`, `--load-extension=${path}`],
  });
  const worker =
    ctx.serviceWorkers()[0] ||
    (await ctx.waitForEvent("serviceworker", { timeout: 10000 }));
  const base =
    new URL(worker.url()).origin === "null"
      ? worker.url().replace(/worker.js$/, "")
      : new URL(worker.url()).origin + "/";
  return { ctx, worker, base };
}
