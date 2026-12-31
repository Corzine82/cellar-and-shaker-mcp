import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "web/.generated");
const compressed = await readFile(join(root, "data/wineries.json.gz"));
const json = gunzipSync(compressed);

await mkdir(outDir, { recursive: true });
await writeFile(join(outDir, "wineries.json"), json);
console.log(`Wrote ${join(outDir, "wineries.json")} (${json.length} bytes)`);
