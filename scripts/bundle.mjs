import { chmod } from "node:fs/promises";
import { build } from "esbuild";

await build({
  entryPoints: ["src/index.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  outfile: "plugin/server.js",
  legalComments: "inline",
  minify: false,
  logLevel: "info",
});

await chmod("plugin/server.js", 0o755);
