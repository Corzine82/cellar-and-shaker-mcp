import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const webRoot = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(webRoot, "..");
const catalogBrowser = resolve(webRoot, "src/catalog-browser.ts");
const barStoreStub = resolve(webRoot, "src/bar-store-stub.ts");

function browserShims(): Plugin {
  return {
    name: "cellar-browser-shims",
    enforce: "pre",
    resolveId(source, importer) {
      if (!importer) return null;
      const from = importer.replace(/\\/g, "/");
      if (source === "./catalog.js" && from.includes("/src/data/")) {
        return catalogBrowser;
      }
      if (source === "../data/catalog.js" || source.endsWith("/data/catalog.js")) {
        return catalogBrowser;
      }
      if (source === "./bar-store.js" || source.endsWith("/engines/bar-store.js")) {
        return barStoreStub;
      }
      return null;
    },
  };
}

export default defineConfig({
  root: webRoot,
  base: "./",
  publicDir: false,
  plugins: [browserShims()],
  build: {
    outDir: resolve(repoRoot, "dist-web"),
    emptyOutDir: true,
    sourcemap: false,
    assetsInlineLimit: 0,
  },
  server: {
    port: 4173,
    strictPort: true,
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
});
