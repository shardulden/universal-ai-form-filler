import { chromium } from "playwright";
import { build } from "vite";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const result = await build({
  configFile: false,
  logLevel: "warn",
  build: {
    write: false,
    lib: {
      entry: resolve("extension/src/content/scan.js"),
      formats: ["iife"],
      name: "scanner",
    },
  },
});
const browser = await chromium.launch({ channel: "chromium" });
try {
  const p = await browser.newPage();
  await p.goto(
    (await import("node:url")).pathToFileURL(resolve("demo/index.html")).href,
  );
  await p.addScriptTag({ content: result[0].output[0].code });
  const labels = await p.evaluate(() => {
    scanner.observe(() => (window.count = scanner.scan().fields.length));
    return scanner.scan().fields.map((f) => f.label);
  });
  console.log(labels);
  assert.deepEqual(labels, [
    "Name as per official records",
    "Email",
    "Mobile number",
    "Date of birth",
    "Graduation year",
    "Country",
    "Degree",
    "Available weekends",
    "Resume",
    "City",
    "City",
    "What are your career goals?",
    "Postal code",
  ]);
  await p.getByText("Next section").click();
  await p.waitForFunction(() => window.count === 14, null, { timeout: 2000 });
  const sample = await p.evaluate(() => {
    document.body.innerHTML =
      '<form><input type="password"><input aria-label="Email"></form><input aria-label="PIN"><input name="otp"><input disabled><input aria-label="Email" style="opacity:0">';
    const blocked = scanner.scan().fields.length;
    document.body.innerHTML = Array.from(
      { length: 150 },
      (_, i) => `<label>Question ${i}<input></label>`,
    ).join("");
    const start = performance.now(),
      count = scanner.scan().fields.length;
    return { blocked, count, ms: performance.now() - start };
  });
  console.log(sample);
  assert.equal(sample.blocked, 0);
  assert.equal(sample.count, 150);
  assert(sample.ms < 1500);
} finally {
  await browser.close();
}
