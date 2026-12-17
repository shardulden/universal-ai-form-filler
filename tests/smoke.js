import { browser } from "./browser.js";
const { ctx, worker, base } = await browser();
try {
  console.log(await worker.evaluate(() => chrome.runtime.getManifest().name));
  const page = await ctx.newPage();
  for (const name of ["popup", "dashboard"]) {
    await page.goto(base + name + ".html");
    await page.locator("#root > *").first().waitFor({ timeout: 5000 });
    console.log(name, (await page.locator("body").innerText()).slice(0, 180));
  }
} finally {
  await ctx.close();
}
