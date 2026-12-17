import { resolve } from "node:path";
export default {
  root: "extension",
  build: {
    target: "chrome123",
    outDir: resolve("dist"),
    emptyOutDir: true,
    rollupOptions: {
      input: ["popup", "dashboard"].map((name) =>
        resolve(`extension/${name}.html`),
      ),
    },
  },
};
