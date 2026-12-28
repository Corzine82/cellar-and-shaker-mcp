import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import type { BarFile } from "../types.js";

export function defaultBarPath(): string {
  return process.env.BAR_PATH ?? join(homedir(), ".cellar-and-shaker-mcp", "bar.json");
}

export async function readBar(barPath: string): Promise<BarFile> {
  try {
    const raw = await readFile(barPath, "utf8");
    const parsed = JSON.parse(raw) as Partial<BarFile>;
    if (!parsed || !Array.isArray(parsed.items)) {
      return { version: 1, items: [] };
    }
    return { version: 1, items: parsed.items };
  } catch (error) {
    if (isNotFound(error)) {
      return { version: 1, items: [] };
    }
    throw error;
  }
}

export async function writeBar(barPath: string, bar: BarFile): Promise<void> {
  await mkdir(dirname(barPath), { recursive: true });
  const tempPath = `${barPath}.${process.pid}.${Date.now()}.tmp`;
  const payload = `${JSON.stringify(bar, null, 2)}\n`;
  await writeFile(tempPath, payload, "utf8");
  await rename(tempPath, barPath);
}

function isNotFound(error: unknown): boolean {
  return Boolean(
    error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code?: string }).code === "ENOENT",
  );
}
