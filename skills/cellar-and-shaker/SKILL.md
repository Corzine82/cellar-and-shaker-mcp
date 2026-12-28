---
name: cellar-and-shaker
description: Pair wine with food, look up grape, AVA, and winery details, balance cocktail recipes, swap missing bar ingredients, find cocktails from bar stock, and manage a local wine cellar and home bar with the cellar-and-shaker MCP tools.
---

# Cellar and Shaker

Use this skill when the user asks which wine fits a dish, whether a bottle is ready to drink, what a US AVA is known for, which TTB-permitted winery matches a name or place, how a cocktail is balanced, what can replace a missing bar ingredient, what is already in their cellar or home bar, or which cocktails they can make.

Call the `cellar-and-shaker` MCP tools and use their returned scores, windows, and ratios. The server runs locally with all 281 official TTB US AVAs (48 with curated terroir and varietal profiles), 17,925 TTB-permitted US wineries, 105 bar ingredients, and 63 cocktail recipes, and needs no credentials.

## Tools

### `pair_dish`

Rank wine styles for a dish.

Required: `dishName`, `proteinOrBase`, `sauceOrPrep`, `fat` (1–5), `acid` (1–5), `heat` (0–5), `sweetness` (0–5), `umami` (0–5), `weight` (1–5).

Optional: `limit` (1–10, default 5), `budgetTier` (`value`, `reserve`, `flagship`), `colorPreference` (`red`, `white`, `rose`, `sparkling`, `any`).

Estimate the 1–5 and 0–5 scores from the dish description when the user does not give numbers, then say which scores you used.

### `inspect_varietal`

Look up a grape or classic style such as Pinot Noir, Cab, Riesling, Champagne, Barolo, or Chablis.

Required: `query`.

Optional: `vintage` (year), `qualityTier` (`value`, `reserve`, `flagship`). Pass `vintage` when the user asks whether a bottle is drinking now.

### `inspect_ava`

Look up a US AVA or search all 281 official TTB AVAs.

Optional: `query` (name, id, aka, or CFR section such as `Napa Valley`, `Mendocino Ridge`, `Mount Veeder`, `27 CFR 9.23`), `state`, `county`, `cfrSection`, `macroRegion`, `varietal`, `keyword`, `limit`, `offset`.

A unique match returns official TTB metadata (`ttbId`, `cfrSection`, `states`, `counties`, `established`, `within`, `contains`, `areaSqMi`, `petitioner`, `curated`) and matching TTB wineries when available. The 48 curated AVAs also return climate, elevation, soils, summary, signature styles, linked varietals (`inspectVarietalId` when the grape is in `inspect_varietal`), featured wineries, and notable wines. Broader filters return a paginated AVA list. Multi-state AVAs match any of their `states`.

### `search_wineries`

Search 17,925 US TTB-permitted wineries.

Optional: `query` (name, legal name, or permit number), `city`, `state`, `ava`, `featuredOnly`, `limit` (default 20, max 50), `offset`.

Each hit includes the AVA name when known and any linked notable wines.

### `balance_cocktail`

Compute dilution, ABV, sugar, acid, and sugar-to-acid ratio for a recipe.

Required: `ingredients` (each with `name`, `amount`, and `unit` of `oz`, `ml`, `dash`, or `barspoon`) and `method` (`shaken`, `stirred`, `built`, `blended`).

Optional: `style` (`sour`, `spirit-forward`, `highball`, `tiki`, `daisy`, or aliases such as `daiquiri`, `negroni`, `manhattan`, `old fashioned`, `margarita`, `sidecar`, `gin and tonic`, `collins`, `mai tai`), `servings` (batch size). Per ingredient, `abv`, `sugarPercent`, and `acidPercent` can override the built-in table.

### `swap_bar_ingredient`

Suggest a substitute for a missing bottle.

Required: `ingredient` (for example `Green Chartreuse`, `Campari`, or `Kahlúa`).

Optional: `cocktailContext` (for example `Last Word` or `Negroni`).

### `manage_bar`

Read or update the local bar JSON file.

Required: `action` (`add`, `update`, `remove`, `list`, `low_stock`, `what_can_i_make`).

- `add`: `item` with `name`; optional `brand`, `category`, `sealedCount`, `openFill` (`Full`, `3/4`, `1/2`, `1/4`, `Low`), `quantity`, `bottleSizeMl`, `proof`, `notes`, `defaultPourOz`, `pairedSpiritOz`, `servingsPerBottle`
- Commercial cocktail mixers (Old Fashioned mixer, Manhattan mixer, Espresso martini mixer, Sour mix, Margarita mix, Bloody Mary mix, Piña Colada mix) have catalog pour ratios. When logging a bottled mixer, pass its label pour as `defaultPourOz` (and `pairedSpiritOz`), or pass `bottleSizeMl` plus `servingsPerBottle` so the pour is estimated from the label. Use the returned `effectiveDefaultPourOz` instead of a generic mixer pour.
- `update`: `itemId` plus the fields to change
- `remove`: `itemId`; optional `quantity`
- `list`: optional `category` filter
- `low_stock`: items with 0 sealed backups and an open bottle at `1/4`, `Low`, or empty
- `what_can_i_make`: compatibility alias for cocktail matching; prefer `find_cocktails` for discovery

### `find_cocktails`

Read-only cocktail discovery against 63 recipes.

Optional: `query`, `baseSpirit`, `ingredient`, `maxMissing` (`0` = Ready to Make), `includeRecipe`, `shoppingList`, `barItems`.

Uses saved bar stock unless `barItems` is provided. Shelf bottles can block Ready to Make; pantry items such as citrus, syrup, bitters, and mixers are listed separately and do not block Ready to Make.

### `manage_cellar`

Read or update the local cellar JSON file.

Required: `action` (`add`, `remove`, `list`, `drinking_now`, `recommend_for_dish`).

- `add`: `bottle` with `producer` and `wine`; optional `region`, `vintage`, `quantity`, `notes`, `qualityTier`
- `remove`: `bottleId`; optional `quantity`
- `recommend_for_dish`: `dish` with the same fields as `pair_dish`
- `list` and `drinking_now`: no extra fields

## How to choose a tool

- Dish and wine pairing with no cellar mentioned: `pair_dish`
- Grape profile, serving temperature, glassware, or drinking window: `inspect_varietal`
- US AVA climate, soils, grapes, featured wineries, or AVA search: `inspect_ava`
- Winery name, city, state, AVA, permit number, or featured producers: `search_wineries`
- Recipe math, dilution, or batching: `balance_cocktail`
- Missing liqueur, vermouth, syrup, or bitters: `swap_bar_ingredient`
- Bottles the user owns, adding or finishing a bottle, or pairing from inventory: `manage_cellar`
- Home bar stock, fill levels, or low-stock bottles: `manage_bar`
- Ready cocktails, missing bottles, hypothetical shelves, or a shopping list: `find_cocktails`
