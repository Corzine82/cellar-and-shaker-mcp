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

export const inspectAvaSchema = z.object({
  query: z
    .string()
    .min(1)
    .optional()
    .describe("AVA name, id, aka, or CFR section, e.g. Napa Valley, Mendocino Ridge, 27 CFR 9.23"),
  state: z.string().min(1).optional().describe("US state code or name, e.g. CA, Oregon, WA"),
  county: z.string().min(1).optional().describe("County name, e.g. Napa, Ashtabula"),
  cfrSection: z.string().min(1).optional().describe("CFR section, e.g. 27 CFR 9.23 or 9.302"),
  macroRegion: z
    .string()
    .min(1)
    .optional()
    .describe("Macro region, e.g. North Coast, Central Coast, Pacific Northwest"),
  varietal: z.string().min(1).optional().describe("Varietal name or id, e.g. Pinot Noir, cabernet-sauvignon"),
  keyword: z
    .string()
    .min(1)
    .optional()
    .describe("Keyword matched against AVA name, aka, counties, climate, soils, summary, and notes"),
  limit: z.number().int().min(1).max(281).optional().describe("Search page size (default 20)"),
  offset: z.number().int().min(0).optional().describe("Search offset (default 0)"),
});

export const searchWineriesSchema = z.object({
  query: z
    .string()
    .min(1)
    .optional()
    .describe("Winery name, legal name, or TTB permit number, e.g. Ridge, CA-W-1234"),
  city: z.string().min(1).optional(),
  state: z.string().min(1).optional().describe("US state code or name, e.g. CA, Oregon"),
  ava: z.string().min(1).optional().describe("AVA id or name, e.g. napa-valley, Willamette Valley"),
  featuredOnly: z.boolean().optional().describe("When true, return only featured wineries"),
  limit: z.number().int().min(1).max(50).optional().describe("Page size (default 20, max 50)"),
  offset: z.number().int().min(0).optional().describe("Result offset (default 0)"),
});

export const cocktailIngredientSchema = z.object({
  name: z.string().min(1).describe("Ingredient name, e.g. gin, lemon juice, simple syrup (1:1)"),
  amount: z.number().positive(),
  unit: z.enum(["oz", "ml", "dash", "barspoon"]),
  abv: z.number().min(0).max(80).optional().describe("Override ABV percent"),
  sugarPercent: z.number().min(0).max(100).optional().describe("Override sugar grams per 100 ml"),
  acidPercent: z.number().min(0).max(20).optional().describe("Override titratable acid grams per 100 ml"),
});

const cocktailStyleSchema = z
  .string()
  .min(1)
  .describe(
    "Style or alias: sour, spirit-forward, highball, tiki, daisy, daiquiri, negroni, manhattan, old fashioned, margarita, sidecar, gin and tonic, collins, mai tai",
  );

export const balanceCocktailSchema = z.object({
  ingredients: z.array(cocktailIngredientSchema).min(1),
  method: z.enum(["shaken", "stirred", "built", "blended"]),
  style: cocktailStyleSchema.optional(),
  servings: z.number().positive().optional().describe("Batch size; values above 1 add scaled measurements"),
});

export const swapBarIngredientSchema = z.object({
  ingredient: z.string().min(1).describe("Missing bottle or ingredient, e.g. Green Chartreuse, Campari"),
  cocktailContext: z.string().optional().describe("Optional drink name or context, e.g. Last Word"),
});

const barCategorySchema = z.enum([
  "spirit",
  "liqueur",
  "vermouth",
  "amaro",
  "bitters",
  "syrup",
  "mixer",
  "juice",
  "wine",
  "other",
  "citrus",
  "garnish",
]);

const barOpenFillSchema = z.enum(["Full", "3/4", "1/2", "1/4", "Low"]);

export const manageBarSchema = z.object({
  action: z.enum(["add", "update", "remove", "list", "low_stock", "what_can_i_make"]),
  item: z
    .object({
      name: z.string().min(1).optional().describe("Bottle or ingredient name, e.g. gin, Campari, lime juice"),
      category: barCategorySchema.optional(),
      brand: z.string().optional(),
      abv: z.number().min(0).max(80).optional(),
      proof: z.number().min(0).max(160).optional(),
      quantity: z.number().int().nonnegative().optional(),
      sealedCount: z.number().int().nonnegative().optional(),
      openFill: barOpenFillSchema.optional(),
      bottleSizeMl: z.number().positive().optional(),
      defaultPourOz: z
        .number()
        .positive()
        .optional()
        .describe(
          "Pour of this bottle per cocktail, in oz. For commercial mixers, use the label pour (e.g. 0.5 for an Old Fashioned mixer). Overrides the bottleSizeMl / servingsPerBottle estimate and the catalog default.",
        ),
      pairedSpiritOz: z
        .number()
        .positive()
        .optional()
        .describe("Typical spirit pour this mixer is paired with, in oz (e.g. 2)"),
      servingsPerBottle: z
        .number()
        .positive()
        .optional()
        .describe(
          "Cocktails the bottle makes, from the label (e.g. 25). With bottleSizeMl and no defaultPourOz, the pour per cocktail is estimated as bottle size / servings.",
        ),
      notes: z.string().optional(),
    })
    .optional(),
  itemId: z.string().optional(),
  quantity: z.number().int().positive().optional().describe("Units to remove"),
  category: barCategorySchema.optional().describe("Optional list filter"),
});

export const findCocktailsSchema = z.object({
  query: z.string().min(1).optional().describe("Cocktail name, family, or style"),
  baseSpirit: z.string().min(1).optional().describe("Base spirit filter, e.g. Gin, Bourbon, Rum"),
  ingredient: z.string().min(1).optional().describe("Require a recipe ingredient, e.g. Campari, lime juice"),
  maxMissing: z.number().int().min(0).optional().describe("0 = Ready to Make, 1 = missing one shelf bottle"),
  includeRecipe: z.boolean().optional().describe("Include recipe ingredient amounts (default true)"),
  shoppingList: z.boolean().optional().describe("Rank missing shelf bottles by how many cocktails each unlocks"),
  barItems: z
    .array(
      z.object({
        name: z.string().min(1),
        brand: z.string().optional(),
        category: z.string().optional(),
      }),
    )
    .optional()
    .describe("Optional inventory override; does not write bar.json"),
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
