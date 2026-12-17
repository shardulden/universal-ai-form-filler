import { readFile } from "node:fs/promises";
const settings = JSON.parse(
  await readFile("extension/public/cloud.json", "utf8"),
);
if (
  Object.keys(settings).some(
    (k) => !["supabase", "publishableKey", "aiOrigin", "managed"].includes(k),
  ) ||
  (settings.publishableKey &&
    !/^sb_publishable_[A-Za-z0-9_-]+$/.test(settings.publishableKey))
)
  throw Error("Only a Supabase publishable key may be bundled.");
for (const host of [settings.supabase, settings.aiOrigin].filter(Boolean)) {
  const u = new URL(host);
  if (u.protocol !== "https:" || u.origin !== host)
    throw Error(
      "Use HTTPS origins without trailing slash, path or credentials.",
    );
}
import { build } from "vite";
import { writeFile } from "node:fs/promises";
const release = process.argv.includes("--managed");
if (
  release &&
  !(
    settings.managed === true &&
    settings.supabase &&
    settings.publishableKey &&
    settings.aiOrigin
  )
)
  throw Error(
    "Managed release requires public Supabase and FastAPI settings. See docs/platform.md.",
  );
await build({ logLevel: "warn" });
if (!release && !settings.supabase)
  await writeFile(
    "dist/cloud.json",
    JSON.stringify({ ...settings, managed: false }),
  );
await build({
  configFile: false,
  root: "admin",
  base: "/admin/",
  logLevel: "warn",
  build: {
    outDir: "../admin-dist",
    emptyOutDir: true,
    rollupOptions: { output: { entryFileNames: "app.js" } },
  },
});
for (const [name, path] of [
  ["worker", "background/worker"],
  ["content", "content/index"],
]) {
  await build({
    configFile: false,
    publicDir: false,
    logLevel: "warn",
    build: {
      target: "chrome123",
      emptyOutDir: false,
      lib: {
        entry: `extension/src/${path}.js`,
        name,
        formats: ["iife"],
        fileName: () => `${name}.js`,
      },
    },
  });
}
