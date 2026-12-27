import { z } from "zod";
import { normalizeTier } from "./lib/tiers.js";

const tierSchema = z.preprocess((value) => {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string") return value;
  return normalizeTier(value) ?? value.trim();
}, z.enum(["value", "reserve", "flagship"])).describe(
  "Tier: value, reserve, or flagship. Legacy aliases everyday, village, mid, grand-cru, grandCru, and premium are accepted.",
);

const oneToFive = z.number().int().min(1).max(5);
const zeroToFive = z.number().int().min(0).max(5);

export const dishSchema = z.object({
  dishName: z.string().min(1).describe("Name of the dish, e.g. 'spicy Thai green curry'"),
  proteinOrBase: z.string().min(1).describe("Primary protein or base, e.g. chicken, tofu, pasta"),
  sauceOrPrep: z.string().min(1).describe("Sauce or preparation, e.g. grilled, cream sauce, chili oil"),
  fat: oneToFive.describe("Fat level from 1 (lean) to 5 (rich)"),
  acid: oneToFive.describe("Acidity from 1 (low) to 5 (bright/tart)"),
  heat: zeroToFive.describe("Chili heat from 0 (none) to 5 (very spicy)"),
  sweetness: zeroToFive.describe("Dish sweetness from 0 to 5"),
  umami: zeroToFive.describe("Umami intensity from 0 to 5"),
  weight: oneToFive.describe("Overall weight/body of the dish from 1 (delicate) to 5 (heavy)"),
  budgetTier: tierSchema.optional(),
  colorPreference: z.enum(["red", "white", "rose", "sparkling", "any"]).optional(),
});

export const pairDishSchema = dishSchema.extend({
  limit: z.number().int().min(1).max(10).optional().describe("How many matches to return (default 5)"),
});

export const inspectVarietalSchema = z.object({
  query: z
    .string()
    .min(1)
    .describe("Varietal or classic style, e.g. Pinot Noir, Cab, Riesling, Champagne, Barolo, Chablis"),
  vintage: z.number().int().min(1900).max(2100).optional(),
  qualityTier: tierSchema.optional(),
});

export const cocktailIngredientSchema = z.object({
  name: z.string().min(1).describe("Ingredient name, e.g. gin, lemon juice, simple syrup (1:1)"),
  amount: z.number().positive(),
  unit: z.enum(["oz", "ml"]),
  abv: z.number().min(0).max(80).optional().describe("Override ABV percent"),
  sugarPercent: z.number().min(0).max(100).optional().describe("Override sugar grams per 100 ml"),
  acidPercent: z.number().min(0).max(20).optional().describe("Override titratable acid grams per 100 ml"),
});

export const balanceCocktailSchema = z.object({
  ingredients: z.array(cocktailIngredientSchema).min(1),
  method: z.enum(["shaken", "stirred", "built", "blended"]),
  style: z.enum(["sour", "spirit-forward", "highball", "tiki", "daisy"]).optional(),
  servings: z.number().positive().optional().describe("Batch size; values above 1 add scaled measurements"),
});

export const swapBarIngredientSchema = z.object({
  ingredient: z.string().min(1).describe("Missing bottle or ingredient, e.g. Green Chartreuse, Campari"),
  cocktailContext: z.string().optional().describe("Optional drink name or context, e.g. Last Word"),
});

export const manageCellarSchema = z.object({
  action: z.enum(["add", "remove", "list", "recommend_for_dish", "drinking_now"]),
  bottle: z
    .object({
      producer: z.string().min(1),
      wine: z.string().min(1).describe("Wine or varietal name, e.g. Barolo, Riesling"),
      region: z.string().optional(),
      vintage: z.number().int().min(1900).max(2100).optional(),
      quantity: z.number().int().positive().optional(),
      notes: z.string().optional(),
      qualityTier: tierSchema.optional(),
    })
    .optional(),
  bottleId: z.string().optional(),
  quantity: z.number().int().positive().optional().describe("Bottles to consume when removing"),
  dish: dishSchema.optional(),
});
