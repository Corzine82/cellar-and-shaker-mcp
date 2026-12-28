import { loadBarIngredients } from "./catalog.js";
import type { IngredientChemistry } from "../types.js";

export const INGREDIENTS: IngredientChemistry[] = loadBarIngredients();

export const INGREDIENT_COUNT = INGREDIENTS.length;
