import type { DrinkingWindow, QualityTier, ServingTemp } from "../types.js";

export function temp(minF: number, maxF: number): ServingTemp {
  return {
    minF,
    maxF,
    minC: Math.round(((minF - 32) * 5) / 9),
    maxC: Math.round(((maxF - 32) * 5) / 9),
  };
}

export function windows(
  value: DrinkingWindow,
  reserve: DrinkingWindow,
  flagship: DrinkingWindow,
): Record<QualityTier, DrinkingWindow> {
  return {
    value,
    reserve,
    flagship,
  };
}

export function window(
  start: number,
  peakStart: number,
  peakEnd: number,
  end: number,
): DrinkingWindow {
  return { start, peakStart, peakEnd, end };
}
