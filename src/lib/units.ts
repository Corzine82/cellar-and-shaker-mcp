import type { VolumeUnit } from "../types.js";

/** US fluid ounce in milliliters. */
export const ML_PER_OZ = 29.5735295625;

/** One dash is treated as 1/32 of a US fluid ounce. */
export const ML_PER_DASH = ML_PER_OZ / 32;

/** One barspoon is treated as 5 ml. */
export const ML_PER_BARSPOON = 5;

export function toMl(amount: number, unit: VolumeUnit): number {
  if (unit === "ml") return amount;
  if (unit === "dash") return amount * ML_PER_DASH;
  if (unit === "barspoon") return amount * ML_PER_BARSPOON;
  return amount * ML_PER_OZ;
}

export function fromMl(amountMl: number, unit: VolumeUnit): number {
  if (unit === "ml") return amountMl;
  if (unit === "dash") return amountMl / ML_PER_DASH;
  if (unit === "barspoon") return amountMl / ML_PER_BARSPOON;
  return amountMl / ML_PER_OZ;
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
