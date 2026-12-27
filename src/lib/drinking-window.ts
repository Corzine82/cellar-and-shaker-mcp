import { tierLabel, type QualityTier } from "./tiers.js";
import type { DrinkingStatus, DrinkingWindow } from "../types.js";

export interface DrinkingWindowAssessment {
  vintage: number;
  currentYear: number;
  ageYears: number;
  qualityTier: QualityTier;
  qualityTierLabel: string;
  window: DrinkingWindow;
  status: DrinkingStatus;
  summary: string;
}

export function assessDrinkingWindow(
  vintage: number,
  window: DrinkingWindow,
  qualityTier: QualityTier,
  currentYear = new Date().getFullYear(),
): DrinkingWindowAssessment {
  const ageYears = currentYear - vintage;

  let status: DrinkingStatus;
  if (ageYears < window.start) {
    status = "too-young";
  } else if (ageYears < window.peakStart) {
    status = "entering-window";
  } else if (ageYears <= window.peakEnd) {
    status = "peak";
  } else if (ageYears <= window.end) {
    status = "mature";
  } else {
    status = "past-peak";
  }

  const summary = describeStatus(status, ageYears, window, vintage, currentYear);

  return {
    vintage,
    currentYear,
    ageYears,
    qualityTier,
    qualityTierLabel: tierLabel(qualityTier),
    window,
    status,
    summary,
  };
}

function describeStatus(
  status: DrinkingStatus,
  ageYears: number,
  window: DrinkingWindow,
  vintage: number,
  currentYear: number,
): string {
  switch (status) {
    case "too-young":
      return `${vintage} is ${ageYears} year(s) old in ${currentYear}; hold until about ${vintage + window.start}.`;
    case "entering-window":
      return `${vintage} is opening up at ${ageYears} year(s); peak is expected around ${vintage + window.peakStart}–${vintage + window.peakEnd}.`;
    case "peak":
      return `${vintage} is in its peak window at ${ageYears} year(s) old.`;
    case "mature":
      return `${vintage} is mature at ${ageYears} year(s); drink soon, before about ${vintage + window.end}.`;
    case "past-peak":
      return `${vintage} is ${ageYears} year(s) old and likely past peak (window ended around ${vintage + window.end}).`;
  }
}

export function isDrinkingNow(status: DrinkingStatus): boolean {
  return status === "entering-window" || status === "peak" || status === "mature";
}
