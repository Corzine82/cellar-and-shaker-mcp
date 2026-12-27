# cellar-and-shaker-mcp

A local [Model Context Protocol](https://modelcontextprotocol.io) server for wine pairing and cocktail chemistry. Ask for a bottle that fits tonight's dinner, check whether a Barolo is ready, or see why a Daiquiri tastes sweet — all from curated data and deterministic math, with no API keys and no network calls.

The server speaks MCP over **stdio**, so Grok Build, Cursor, Claude Desktop, and other MCP hosts can launch it as a child process.

## Why this exists

Most "AI sommelier" tools improvise. This one does not. Every tool runs a real lookup or a real calculation:

- **Wine pairing** scores curated styles against dish fat, acid, heat, sweetness, umami, and weight.
- **Varietal lookup** returns structured profiles and drinking-window math from the vintage year.
- **Cocktail balance** estimates dilution, ABV, sugar, titratable acid, and sugar-to-acid ratio.
- **Bar swaps** give ratio-aware substitutions for bottles people actually run out of.
- **Cellar management** keeps a local JSON inventory and scores the bottles you already own.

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

### `balance_cocktail`

Takes ingredients with `name`, `amount`, and `unit` (`oz` or `ml`), plus a `method` (`shaken`, `stirred`, `built`, `blended`). A built-in table of 70+ spirits, liqueurs, vermouths, amari, juices, and syrups means you can pass names like `gin`, `lemon juice`, `simple syrup (1:1)`, `green Chartreuse`, `Campari`, or `sweet vermouth`. Override `abv`, `sugarPercent`, or `acidPercent` when a bottle is off-spec.

The calculator estimates method-based dilution, final volume, ABV %, sugar %, titratable acid %, and sugar-to-acid ratio, then compares the drink with style targets (`sour`, `spirit-forward`, `highball`, `tiki`, `daisy`). It flags imbalances and suggests concrete adjustments. If `servings` is greater than 1, it also returns scaled batch measurements and pre-dilution water.

### `swap_bar_ingredient`

Suggests practical stand-ins for commonly missing bottles: Green and Yellow Chartreuse, Cointreau, maraschino, Campari, Aperol, sweet and dry vermouth, Amaro Nonino, Bénédictine, elderflower, crème de violette, orgeat, falernum, egg white, demerara syrup, bitters, mezcal, rye, and more. Each swap includes a ratio, proof and sweetness deltas, flavor tradeoffs, and a bartender tip. Optional `cocktailContext` (for example `Last Word` or `Negroni`) adds drink-specific advice.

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
- "Balance a Daiquiri: 2 oz white rum, 0.75 oz lime juice, 0.75 oz simple syrup, shaken."
- "Is this Negroni in balance if I stir equal parts gin, Campari, and sweet vermouth?"
- "Scale that Margarita to 8 servings and tell me how much water to add if I batch it."
- "I'm out of Green Chartreuse. What can I use in a Last Word?"
- "Add two bottles of 2019 Ridge Cabernet to my cellar, then recommend something for mushroom risotto."
- "What in my cellar is drinking now?"

## Approach

**Enology.** Pairing is a scoring problem, not a vibe. The engine rewards acidity that can stand up to fat and match a tart sauce, body that matches the plate, and sweetness that does not fall behind the dish. It penalizes the classic clashes: tannin against chili heat, tannin against heavy umami, high alcohol against spice, and a dry wine against a sweet dessert. Serving temperatures and glassware come from the same curated style records.

**Cocktail chemistry.** The balance tool follows the practical math popularized by *Liquid Intelligence*: convert every pour to milliliters, look up or accept ABV / sugar / acid, estimate dilution from the method, then compute the diluted drink. Sugar and acid figures are approximate grams per 100 ml, close enough for bar work and consistent enough to compare recipes. They are not laboratory assays.

**Local first.** The cellar file stays on your machine. Nothing in this server calls an external wine or recipe API.

## Project layout

```
src/
  index.ts          stdio entrypoint
  server.ts         createServer() factory
  engines/          pairing, varietal, cocktail, swap, cellar
  data/             curated wine, ingredient, and substitution tables
  schemas.ts        Zod tool inputs
tests/              vitest coverage for engines and MCP registration
```

`createServer()` is separate from the stdio transport so a Streamable HTTP entrypoint can reuse the same tools later.

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm run dev` | Run the stdio server from source with `tsx` |
| `npm test` | Run unit tests |
| `npm run typecheck` | Strict TypeScript check |

## License

MIT. See [LICENSE](LICENSE).
