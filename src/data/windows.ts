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
  everyday: DrinkingWindow,
  village: DrinkingWindow,
  reserve: DrinkingWindow,
  grandCru: DrinkingWindow,
): Record<QualityTier, DrinkingWindow> {
  return {
    everyday,
    village,
    reserve,
    "grand-cru": grandCru,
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
