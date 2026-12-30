# cellar-and-shaker-mcp

**Live interactive demo:** [https://corzine82.github.io/cellar-and-shaker-mcp/](https://corzine82.github.io/cellar-and-shaker-mcp/)

A local [Model Context Protocol](https://modelcontextprotocol.io) server for wine pairing and cocktail chemistry. Ask for a bottle that fits tonight's dinner, check whether a Barolo is ready, or see why a Daiquiri tastes sweet — all from curated data and deterministic math, with no API keys and no network calls.

The server speaks MCP over **stdio**, so Grok Build, Cursor, Claude Desktop, and other MCP hosts can launch it as a child process. It runs 100% locally, makes zero external network calls, and requires zero credentials.

## Why this exists

Most "AI sommelier" tools improvise. This one does not. Every tool runs a real lookup or a real calculation:

- **Wine pairing** scores curated styles against dish fat, acid, heat, sweetness, umami, and weight.
- **Varietal lookup** returns structured profiles and drinking-window math from the vintage year.
- **AVA lookup** covers all 281 official TTB US AVAs, including 48 with curated climate, soils, linked grapes, featured wineries, and notable wines.
- **Winery search** covers 17,925 US TTB-permitted wineries by name, place, AVA, or permit number.
- **Cocktail balance** estimates dilution, ABV, sugar, titratable acid, and sugar-to-acid ratio.
- **Bar swaps** give ratio-aware substitutions for bottles people actually run out of.
- **Cellar management** keeps a local JSON inventory and scores the bottles you already own.
- **Bar management** keeps a local JSON home-bar inventory with fill levels and low-stock flags.
- **Cocktail discovery** matches 63 recipes against saved bar stock or a hypothetical `barItems` list.

## Tools

### `pair_dish`

Ranks wine styles for a dish. Inputs include `dishName`, `proteinOrBase`, `sauceOrPrep`, and 1–5 / 0–5 scores for fat, acid, heat, sweetness, umami, and weight. Optional `budgetTier` (`value`, `reserve`, `flagship`) and `colorPreference` narrow the field.

The engine applies classic enology rules:

- Acidity matches or cuts acid and fat.
- High tannin plus chili heat, or high tannin plus intense umami, triggers bitter/metallic clash warnings.
- Wine sweetness must meet or exceed dish sweetness.
- Body should sit near the dish weight.
- Oak and aromatics should harmonize with delicate, roasted, or spicy plates.

Each match includes a numeric fit score, a short "why it works" note, clash warnings, serving temperature in °F and °C, and glassware.

### `inspect_varietal`

Looks up about 80 grapes and classic styles with fuzzy alias matching (`Cab`, `Shiraz`, `Albariño`, `Petit Verdot`, `CdP`, `Champagne`, `Barolo`, `Chablis`). Minor typos resolve when the match is close; otherwise the tool returns the nearest catalog names ranked by similarity. The profile includes color, body, acidity, tannin, alcohol range, oak, aromatics, benchmark regions, serving temperature, glassware, decant time, and drinking windows by quality tier.

Pass `vintage` and optional `qualityTier` to classify the bottle as `too-young`, `entering-window`, `peak`, `mature`, or `past-peak` relative to the current year. Canonical tiers are:

| Key | Label |
| --- | --- |
| `value` | Value (Under $25) |
| `reserve` | Reserve ($25–$60) |
| `flagship` | Flagship ($60+) |

Legacy aliases still work, case-insensitive and trimmed: `everyday` → `value`; `village` and `mid` → `reserve`; `grand-cru`, `grandCru`, and `premium` → `flagship`. The same tiers are used for `budgetTier` on `pair_dish`.

### `inspect_ava`

Looks up one of 281 official TTB US AVAs, or searches that catalog by `state`, `county`, `cfrSection`, `macroRegion`, `varietal`, or `keyword`. A unique `query` such as `Napa Valley`, `Mendocino Ridge`, `Mount Veeder`, or `27 CFR 9.23` returns official TTB metadata (`ttbId`, `cfrSection`, `states`, `counties`, `established`, `within`, `contains`, `areaSqMi`, `petitioner`, `curated`) and matching TTB wineries when available. The 48 curated AVAs also return climate, elevation, soils, summary, signature styles, linked varietals, featured wineries, and notable wines. Varietal links include `inspectVarietalId` when the grape is also in `inspect_varietal`. Multi-state AVAs match any of their `states`. Unknown names return closest-match suggestions. The 233 additional AVAs keep official TTB fields even when curated terroir notes are absent.

### `search_wineries`

Searches 17,925 US TTB-permitted wineries by `query` (name, legal name, or permit number), `city`, `state`, and `ava`. Optional `featuredOnly` limits results to featured producers. `limit` defaults to 20 and caps at 50; `offset` paginates. Each hit includes the AVA name when known and any linked notable wines with `value`, `reserve`, or `flagship` tiers.

The AVA, winery, bar-ingredient, and cocktail catalogs live in `data/` and load locally. `data/wineries.json.gz` is decompressed once at runtime with Node `zlib`. The server makes zero network calls and needs zero credentials.

### `balance_cocktail`

Takes ingredients with `name`, `amount`, and `unit` (`oz`, `ml`, `dash`, or `barspoon`), plus a `method` (`shaken`, `stirred`, `built`, `blended`). A local table of 105 spirits, liqueurs, vermouths, amari, juices, and syrups means you can pass names like `gin`, `lemon juice`, `simple syrup (1:1)`, `green Chartreuse`, `Campari`, or `sweet vermouth`. Override `abv`, `sugarPercent`, or `acidPercent` when a bottle is off-spec.

The calculator estimates method-based dilution, final volume, ABV %, sugar %, titratable acid %, and sugar-to-acid ratio, then compares the drink with style targets (`sour`, `spirit-forward`, `highball`, `tiki`, `daisy`). Common aliases such as `daiquiri`, `negroni`, `margarita`, `collins`, and `mai tai` map onto those targets. Range checks use the same rounded precision that is displayed, so a displayed `1.15%` is not flagged as above a `1.15` ceiling. It flags imbalances and suggests concrete adjustments. If `servings` is greater than 1, it also returns scaled batch measurements and pre-dilution water.

### `swap_bar_ingredient`

Suggests practical stand-ins for commonly missing bottles: Green and Yellow Chartreuse, Cointreau, maraschino, Campari, Aperol, sweet and dry vermouth, Amaro Nonino, Bénédictine, elderflower, crème de violette, orgeat, falernum, egg white, demerara syrup, bitters, mezcal, rye, Kahlúa / coffee liqueur, and more. Each swap includes a ratio, proof and sweetness deltas, flavor tradeoffs, and a bartender tip. Optional `cocktailContext` (for example `Last Word` or `Negroni`) adds drink-specific advice. When no dedicated sheet matches, fallback suggestions are ranked by category relevance.

### `manage_cellar`

Stores bottles in a local JSON file:

- Default path: `~/.cellar-and-shaker-mcp/cellar.json`
- Override with `CELLAR_PATH`

Actions:

| Action | What it does |
| --- | --- |
| `add` | Add a bottle (`producer`, `wine`, optional `region`, `vintage`, `quantity`, `notes`, `qualityTier`) |
| `remove` | Consume bottles by `bottleId` |
| `list` | Show inventory with live drinking-window status |
| `drinking_now` | List bottles currently in their drinking window |
| `recommend_for_dish` | Score bottles actually in the cellar against a dish, using the same pairing engine as `pair_dish` |

Writes are atomic (temp file + rename). A missing file is treated as an empty cellar.

### `manage_bar`

Stores home-bar inventory in a local JSON file:

- Default path: `~/.cellar-and-shaker-mcp/bar.json`
- Override with `BAR_PATH`

Actions:

| Action | What it does |
| --- | --- |
| `add` | Add a bottle or ingredient (`name`, optional `brand`, `category`, `sealedCount`, `openFill`, `quantity`, `bottleSizeMl`, `proof`, `notes`, and for commercial mixers `defaultPourOz`, `pairedSpiritOz`, `servingsPerBottle`) |
| `update` | Change fill, backups, proof, or notes by `itemId` |
| `remove` | Remove or decrement an item by `itemId` |
| `list` | Show inventory, optionally filtered by `category` |
| `low_stock` | Flag items with 0 sealed backups and an open bottle at `1/4`, `Low`, or empty |
| `what_can_i_make` | Compatibility alias that delegates to the cocktail matcher |

`name` is fuzzy-matched to the 105-ingredient catalog; unmatched names return closest suggestions. Commercial cocktail mixers in the catalog carry a standard pour: Old Fashioned mixer `0.5 oz` per `2 oz` spirit, Manhattan mixer `1 oz` per `2 oz`, Espresso martini mixer `1.5 oz` per `2 oz`, Sour mix `2 oz` per `2 oz`, Margarita mix `3 oz` per `1.5 oz`, and Bloody Mary mix and Piña Colada mix `4 oz`. A bottle can override that with `defaultPourOz` / `pairedSpiritOz`; if only `bottleSizeMl` and `servingsPerBottle` are given (for example a label that says 375 mL makes 25 cocktails), `defaultPourOz` is estimated as bottle size divided by servings. `add`, `update`, `list`, and `low_stock` return `effectiveDefaultPourOz`, `effectivePairedSpiritOz`, and `pourRatioSource` (`bottle` or `catalog`) whenever the bottle or its catalog match has a pour. `openFill` accepts `Full`, `3/4`, `1/2`, `1/4`, or `Low`. Writes are atomic (temp file + rename). A missing file is treated as an empty bar.

### `find_cocktails`

Read-only discovery against 63 recipes and 226 ingredient links. Uses saved `bar.json` by default, or an optional `barItems` array so you can test a hypothetical shelf without writing the file.

Optional inputs: `query`, `baseSpirit`, `ingredient`, `maxMissing` (`0` = Ready to Make, `1` = missing one shelf bottle), `includeRecipe`, `shoppingList`, `barItems`.

Shelf bottles (`spirit`, `liqueur`, `vermouth`, `amaro`) can block Ready to Make. Pantry items (`bitters`, `syrup`, `juice`, `mixer`, `other`, `wine`) never block Ready to Make and are listed as `pantryItems`, `inBarPantryItems`, and `missingPantryItems`. Family matching treats triple sec / Cointreau as orange liqueur, groups rum styles, and allows bourbon/rye whiskey coverage where appropriate. When a commercial mixer in the bar is made for a drink (for example an Old Fashioned mixer and the Old Fashioned), that result includes `barMixers` with the mixer’s `defaultPourOz`, `pairedSpiritOz`, and `pourRatioSource`. Pantry entries that are themselves catalog mixers with a pour also carry those fields. Results sort Ready first, then fewest missing shelf bottles, then classics, then A–Z. `shoppingList: true` ranks missing shelf bottles by how many additional cocktails each unlocks.

## Browser demo

The GitHub Pages app is a static, client-side companion to the MCP server. It reuses the same TypeScript pairing, cocktail, AVA, and winery engines, and keeps **My Bar & Cellar** in `localStorage`.

```bash
npm install
npm run build:web
npm run preview:web
```

`npm run build:web` writes the site to `dist-web/`. After this repository is merged to `main`, enable Pages under **Settings → Pages → GitHub Actions**. The included workflow builds the demo and deploys it to `https://corzine82.github.io/cellar-and-shaker-mcp/`.

## Quickstart

Requires Node.js 20 or later.

```bash
git clone https://github.com/Corzine82/cellar-and-shaker-mcp.git
cd cellar-and-shaker-mcp
npm install
npm run build
node dist/index.js
```

The process waits on stdin for an MCP client. Use `--help` for a short usage note.

During development:

```bash
npm run dev
npm test
npm run typecheck
```

After the package is published to npm, hosts can launch it with `npx`:

```bash
npx -y cellar-and-shaker-mcp
```

Until then, point the host at the built file with an absolute path.

## Install as a Grok Build plugin

This repository is a Grok Build plugin and can be installed from GitHub:

```bash
grok plugin install Corzine82/cellar-and-shaker-mcp --trust
```

The plugin manifest is [`.grok-plugin/plugin.json`](.grok-plugin/plugin.json). [`.mcp.json`](.mcp.json) launches the committed bundle at `plugin/server.js` with Node.js 20 or later:

```json
{
  "mcpServers": {
    "cellar-and-shaker": {
      "type": "stdio",
      "command": "node",
      "args": ["${GROK_PLUGIN_ROOT}/plugin/server.js"]
    }
  }
}
```

Grok Build expands `${GROK_PLUGIN_ROOT}` to the cloned plugin directory. Plugin installs do not need `npm install`, a TypeScript build, `npx`, or a published npm package. Rebuild the bundle with `npm run bundle` after changing `src/`.

The server runs 100% locally with zero external network calls and zero credentials required. Pairing, lookup, cocktail math, substitutions, and cellar storage all use on-disk data. The cellar file defaults to `~/.cellar-and-shaker-mcp/cellar.json` and can be overridden with `CELLAR_PATH`.

## MCP configuration

Replace `/absolute/path/to/cellar-and-shaker-mcp` with the clone location on your machine.

### Grok Build

Project file: `.cursor/mcp.json`  
Global file: `~/.cursor/mcp.json`

The Terminal UI can also use `~/.grok/config.toml`.

```json
{
  "mcpServers": {
    "cellar-and-shaker": {
      "type": "stdio",
      "command": "node",
      "args": ["/absolute/path/to/cellar-and-shaker-mcp/dist/index.js"],
      "env": {
        "CELLAR_PATH": "/absolute/path/to/cellar.json"
      }
    }
  }
}
```

```toml
[mcp_servers.cellar-and-shaker]
command = "node"
args = ["/absolute/path/to/cellar-and-shaker-mcp/dist/index.js"]
env = { CELLAR_PATH = "/absolute/path/to/cellar.json" }
```

### Cursor

Same `mcp.json` shape as Grok Build. Save it to `.cursor/mcp.json` in a project or `~/.cursor/mcp.json` for every workspace, then reload the window.

```json
{
  "mcpServers": {
    "cellar-and-shaker": {
      "command": "node",
      "args": ["/absolute/path/to/cellar-and-shaker-mcp/dist/index.js"]
    }
  }
}
```

### Claude Desktop

Edit the config file, then fully quit and reopen Claude Desktop:

- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
- Windows: `%APPDATA%\Claude\claude_desktop_config.json`
- Linux: `~/.config/Claude/claude_desktop_config.json`

```json
{
  "mcpServers": {
    "cellar-and-shaker": {
      "command": "node",
      "args": ["/absolute/path/to/cellar-and-shaker-mcp/dist/index.js"],
      "env": {
        "CELLAR_PATH": "/absolute/path/to/cellar.json"
      }
    }
  }
}
```

On Windows, escape backslashes in paths (`C:\\Users\\you\\cellar-and-shaker-mcp\\dist\\index.js`).

## Example prompts

- "Pair a wine with spicy Thai green curry: chicken, coconut chili sauce, fat 3, acid 2, heat 4, sweetness 2, umami 3, weight 3."
- "What should I open with a ribeye and peppercorn sauce if I want a red?"
- "Inspect Cabernet Sauvignon, vintage 2016, reserve tier. Is it drinking now?"
- "Inspect Barolo, vintage 2016, flagship tier, and tell me the drinking window."
- "Look up Albariño and tell me serving temperature and glassware."
- "Inspect the Sta. Rita Hills AVA and list featured wineries."
- "Look up Conneaut Creek and tell me its CFR section."
- "Search Oregon AVAs known for Pinot Noir."
- "Find TTB-permitted wineries in Paso Robles, featured only."
- "Balance a Daiquiri: 2 oz white rum, 0.75 oz lime juice, 0.75 oz simple syrup, shaken."
- "Is this Negroni in balance if I stir equal parts gin, Campari, and sweet vermouth?"
- "Scale that Margarita to 8 servings and tell me how much water to add if I batch it."
- "I'm out of Green Chartreuse. What can I use in a Last Word?"
- "Add two bottles of 2019 Ridge Cabernet to my cellar, then recommend something for mushroom risotto."
- "What in my cellar is drinking now?"
- "Add gin, Campari, and sweet vermouth to my bar and tell me what I can make."
- "Find ready cocktails from my bar, then give me a shopping list for the next bottle."

## Approach

**Enology.** Pairing is a scoring problem, not a vibe. The engine rewards acidity that can stand up to fat and match a tart sauce, body that matches the plate, and sweetness that does not fall behind the dish. It penalizes the classic clashes: tannin against chili heat, tannin against heavy umami, high alcohol against spice, and a dry wine against a sweet dessert. Serving temperatures and glassware come from the same curated style records.

**Cocktail chemistry.** The balance tool follows the practical math popularized by *Liquid Intelligence*: convert every pour to milliliters, look up or accept ABV / sugar / acid, estimate dilution from the method, then compute the diluted drink. Sugar and acid figures are approximate grams per 100 ml, close enough for bar work and consistent enough to compare recipes. They are not laboratory assays.

**Local first.** The cellar file stays on your machine. The server runs 100% locally with zero external network calls and zero credentials required. Nothing in this server calls an external wine or recipe API.

## Project layout

```
.grok-plugin/plugin.json   Grok Build plugin manifest
.mcp.json                  stdio MCP launch config for plugin installs
plugin/server.js           committed Node bundle used by .mcp.json
skills/cellar-and-shaker/  plugin skill for the nine MCP tools
data/                      281 official TTB US AVAs, 17,925 TTB-permitted US wineries, 105 bar ingredients, and 63 cocktails
web/                       static browser demo for GitHub Pages
src/
  index.ts          stdio entrypoint
  server.ts         createServer() factory
  engines/          pairing, varietal, AVA, winery, cocktail, swap, cellar, bar, find-cocktails
  data/             curated wine, ingredient, and substitution tables
  schemas.ts        Zod tool inputs
tests/              vitest coverage for engines and MCP registration
```

`createServer()` is separate from the stdio transport so a Streamable HTTP entrypoint can reuse the same tools later.

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run build` | Compile TypeScript to `dist/` and rebuild `plugin/server.js` |
| `npm run bundle` | Rebuild the committed plugin bundle at `plugin/server.js` |
| `npm run dev` | Run the stdio server from source with `tsx` |
| `npm test` | Run unit tests |
| `npm run typecheck` | Strict TypeScript check |
| `npm run build:web` | Bundle the static GitHub Pages demo into `dist-web/` |
| `npm run preview:web` | Preview the built demo locally |

## License

MIT. See [LICENSE](LICENSE).
