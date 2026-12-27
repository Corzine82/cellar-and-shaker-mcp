import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { pairDish } from "./engines/pairing.js";
import { inspectVarietal, VarietalLookupError } from "./engines/varietal.js";
import { balanceCocktail, CocktailLookupError } from "./engines/cocktail.js";
import { swapBarIngredient } from "./engines/swap.js";
import { defaultCellarPath, manageCellar } from "./engines/cellar.js";
import { errorResult, jsonResult } from "./lib/result.js";
import {
  balanceCocktailSchema,
  inspectVarietalSchema,
  manageCellarSchema,
  pairDishSchema,
  swapBarIngredientSchema,
} from "./schemas.js";
import { normalizeTier } from "./lib/tiers.js";
import type { DishInput } from "./types.js";

export const SERVER_NAME = "cellar-and-shaker-mcp";
export const SERVER_VERSION = "0.1.0";

export interface CreateServerOptions {
  cellarPath?: string;
  currentYear?: number;
}

export function createServer(options: CreateServerOptions = {}): McpServer {
  const cellarPath = options.cellarPath ?? defaultCellarPath();
  const server = new McpServer({
    name: SERVER_NAME,
    version: SERVER_VERSION,
  });

  server.registerTool(
    "pair_dish",
    {
      title: "Pair a dish with wine styles",
      description:
        "Score curated wine styles against a dish using enology pairing rules: acidity, tannin, sweetness, body, oak, and aromatics. Returns ranked matches, clash warnings, serving temperature, and glassware.",
      inputSchema: pairDishSchema,
    },
    async (args) => {
      const dish = toDish(args);
      return jsonResult(pairDish(dish, args.limit ?? 5));
    },
  );

  server.registerTool(
    "inspect_varietal",
    {
      title: "Inspect a grape or classic wine style",
      description:
        "Look up a grape varietal or classic style with fuzzy alias matching. Optionally compute drinking-window status from vintage and quality tier.",
      inputSchema: inspectVarietalSchema,
    },
    async (args) => {
      try {
        return jsonResult(
          inspectVarietal({
            query: args.query,
            vintage: args.vintage,
            qualityTier: args.qualityTier,
            currentYear: options.currentYear,
          }),
        );
      } catch (error) {
        if (error instanceof VarietalLookupError) {
          return errorResult(error.message, { suggestions: error.suggestions });
        }
        throw error;
      }
    },
  );

  server.registerTool(
    "balance_cocktail",
    {
      title: "Balance a cocktail recipe",
      description:
        "Compute cocktail chemistry: dilution by method, final ABV, sugar, titratable acid, and sugar-to-acid ratio. Compare against style targets and scale batches.",
      inputSchema: balanceCocktailSchema,
    },
    async (args) => {
      try {
        return jsonResult(
          balanceCocktail({
            ingredients: args.ingredients,
            method: args.method,
            style: args.style,
            servings: args.servings,
          }),
        );
      } catch (error) {
        if (error instanceof CocktailLookupError) {
          return errorResult(error.message, { suggestions: error.suggestions });
        }
        if (error instanceof Error) {
          return errorResult(error.message);
        }
        throw error;
      }
    },
  );

  server.registerTool(
    "swap_bar_ingredient",
    {
      title: "Swap a missing bar ingredient",
      description:
        "Find practical substitutions for commonly missing bar bottles, with ratio adjustments, proof and sweetness deltas, flavor tradeoffs, and bartender tips.",
      inputSchema: swapBarIngredientSchema,
    },
    async (args) => jsonResult(swapBarIngredient(args)),
  );

  server.registerTool(
    "manage_cellar",
    {
      title: "Manage a local wine cellar",
      description:
        "Add, remove, or list bottles in a local JSON cellar, flag bottles that are drinking now, and recommend bottles from the cellar for a dish.",
      inputSchema: manageCellarSchema,
    },
    async (args) => {
      try {
        const dish = args.dish ? toDish(args.dish) : undefined;
        return jsonResult(
          await manageCellar(
            {
              action: args.action,
              bottle: args.bottle,
              bottleId: args.bottleId,
              quantity: args.quantity,
              dish,
              currentYear: options.currentYear,
            },
            cellarPath,
          ),
        );
      } catch (error) {
        if (error instanceof Error) {
          return errorResult(error.message);
        }
        throw error;
      }
    },
  );

  return server;
}

function toDish(args: {
  dishName: string;
  proteinOrBase: string;
  sauceOrPrep: string;
  fat: number;
  acid: number;
  heat: number;
  sweetness: number;
  umami: number;
  weight: number;
  budgetTier?: DishInput["budgetTier"] | string;
  colorPreference?: DishInput["colorPreference"];
}): DishInput {
  const dish: DishInput = {
    dishName: args.dishName,
    proteinOrBase: args.proteinOrBase,
    sauceOrPrep: args.sauceOrPrep,
    fat: args.fat,
    acid: args.acid,
    heat: args.heat,
    sweetness: args.sweetness,
    umami: args.umami,
    weight: args.weight,
  };
  const budgetTier = typeof args.budgetTier === "string" ? normalizeTier(args.budgetTier) : args.budgetTier;
  if (budgetTier) dish.budgetTier = budgetTier;
  if (args.colorPreference) dish.colorPreference = args.colorPreference;
  return dish;
}
