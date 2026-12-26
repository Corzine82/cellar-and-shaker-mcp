import type { VolumeUnit } from "../types.js";

/** US fluid ounce in milliliters. */
export const ML_PER_OZ = 29.5735295625;

export function toMl(amount: number, unit: VolumeUnit): number {
  return unit === "ml" ? amount : amount * ML_PER_OZ;
}

export function fromMl(amountMl: number, unit: VolumeUnit): number {
  return unit === "ml" ? amountMl : amountMl / ML_PER_OZ;
}

export function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function formatTempRange(min: number, max: number, unit: "F" | "C"): string {
  if (min === max) return `${min}°${unit}`;
  return `${min}–${max}°${unit}`;
}
