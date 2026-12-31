import type { BarFile } from "../../src/types.js";

export function defaultBarPath(): string {
  return "localStorage:cellar-and-shaker.bar";
}

export async function readBar(_barPath: string): Promise<BarFile> {
  return { version: 1, items: [] };
}

export async function writeBar(_barPath: string, _bar: BarFile): Promise<void> {
  throw new Error("The browser demo keeps bar inventory in localStorage.");
}
