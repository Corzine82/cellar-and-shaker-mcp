import { loadBarIngredients, loadCocktailIngredientLinks, loadCocktailRecipes, loadWineries } from "../../src/data/catalog.js";
import { VARIETALS } from "../../src/data/varietals.js";
import { inspectAva, AvaLookupError } from "../../src/engines/ava.js";
import { balanceCocktail } from "../../src/engines/cocktail.js";
import { findCocktails, type CocktailMatch } from "../../src/engines/find-cocktails.js";
import { pairDish } from "../../src/engines/pairing.js";
import { swapBarIngredient } from "../../src/engines/swap.js";
import { inspectVarietal, VarietalLookupError } from "../../src/engines/varietal.js";
import { searchWineries } from "../../src/engines/wineries.js";
import type { CocktailMethod, DishInput } from "../../src/types.js";
import {
  addCellarBottle,
  cellarViews,
  loadBarIds,
  removeCellarBottle,
  saveBarIds,
  toggleBarId,
} from "./storage.js";

type Route =
  | { name: "home" }
  | { name: "make" }
  | { name: "makeResults" }
  | { name: "cocktails" }
  | { name: "recipe"; id: string }
  | { name: "pair" }
  | { name: "explore" }
  | { name: "grapes" }
  | { name: "grape"; query: string }
  | { name: "regions" }
  | { name: "ava"; query: string }
  | { name: "wineries" }
  | { name: "winery"; id: string }
  | { name: "cellar" }
  | { name: "inventory" };

type Drawer =
  | { kind: "none" }
  | { kind: "install" }
  | { kind: "swap"; ingredient: string; cocktail: string }
  | { kind: "scale"; cocktailId: string };

const MEALS: Array<DishInput & { blurb: string }> = [
  {
    dishName: "Ribeye with peppercorn sauce",
    proteinOrBase: "ribeye steak",
    sauceOrPrep: "peppercorn cream sauce",
    fat: 5,
    acid: 2,
    heat: 1,
    sweetness: 0,
    umami: 4,
    weight: 5,
    blurb: "A rich steak that wants tannin, acid, or both.",
  },
  {
    dishName: "Oysters on the half shell",
    proteinOrBase: "oysters",
    sauceOrPrep: "mignonette",
    fat: 1,
    acid: 3,
    heat: 0,
    sweetness: 0,
    umami: 3,
    weight: 1,
    blurb: "Briny and delicate; keep the wine lean and bright.",
  },
  {
    dishName: "Thai green curry",
    proteinOrBase: "chicken",
    sauceOrPrep: "coconut chili sauce",
    fat: 3,
    acid: 2,
    heat: 4,
    sweetness: 2,
    umami: 3,
    weight: 3,
    blurb: "Heat and coconut ask for aromatics, not heavy tannin.",
  },
  {
    dishName: "Mushroom risotto",
    proteinOrBase: "mushroom risotto",
    sauceOrPrep: "parmesan",
    fat: 3,
    acid: 2,
    heat: 0,
    sweetness: 0,
    umami: 5,
    weight: 3,
    blurb: "Earthy umami that likes acidity more than oak.",
  },
  {
    dishName: "Margherita pizza",
    proteinOrBase: "pizza",
    sauceOrPrep: "tomato and basil",
    fat: 3,
    acid: 4,
    heat: 0,
    sweetness: 1,
    umami: 3,
    weight: 3,
    blurb: "Tomato acidity wants a wine that can match it.",
  },
  {
    dishName: "Chocolate torte",
    proteinOrBase: "chocolate cake",
    sauceOrPrep: "ganache",
    fat: 4,
    acid: 1,
    heat: 0,
    sweetness: 5,
    umami: 2,
    weight: 4,
    colorPreference: "any",
    blurb: "Dessert sweetness needs a wine at least as sweet.",
  },
];

const STARTER_BAR = [
  "gin",
  "vodka",
  "bourbon",
  "sweet-vermouth",
  "campari",
  "lemon-juice",
  "lime-juice",
  "simple-syrup",
  "angostura",
];

const appElement = document.querySelector<HTMLDivElement>("#app");
if (!appElement) throw new Error("Missing #app");
const app: HTMLDivElement = appElement;

const ui = {
  cocktailQuery: "",
  cocktailSpirit: "",
  grapeQuery: "",
  grapeVintage: "",
  grapeTier: "reserve",
  regionQuery: "",
  regionState: "",
  wineryQuery: "",
  wineryState: "",
  wineryFeatured: false,
  wineryLimit: 20,
  pairMeal: MEALS[0]!,
  pairColor: "any",
  pairBudget: "",
  pairReady: false,
  showPantry: false,
  drawer: { kind: "none" } as Drawer,
  scaleServings: 1,
};

function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function parseRoute(): Route {
  const raw = location.hash.replace(/^#/, "") || "/";
  const parts = raw.split("/").filter(Boolean).map(decodeURIComponent);
  const [head, tail] = parts;
  if (!head) return { name: "home" };
  if (head === "make" && tail === "results") return { name: "makeResults" };
  if (head === "make") return { name: "make" };
  if (head === "cocktails") return { name: "cocktails" };
  if (head === "recipe" && tail) return { name: "recipe", id: tail };
  if (head === "pair") return { name: "pair" };
  if (head === "explore") return { name: "explore" };
  if (head === "grapes") return { name: "grapes" };
  if (head === "grape" && tail) return { name: "grape", query: tail };
  if (head === "regions") return { name: "regions" };
  if (head === "ava" && tail) return { name: "ava", query: tail };
  if (head === "wineries") return { name: "wineries" };
  if (head === "winery" && tail) return { name: "winery", id: tail };
  if (head === "cellar") return { name: "cellar" };
  if (head === "inventory") return { name: "inventory" };
  return { name: "home" };
}

function go(hash: string): void {
  if (location.hash !== hash) location.hash = hash;
  else void render();
}

function formatAmount(oz: number, servings = 1): string {
  const amount = oz * servings;
  if (amount < 0.125) {
    const dashes = Math.max(1, Math.round(amount / 0.03125));
    return `${dashes} dash${dashes === 1 ? "" : "es"}`;
  }
  const rounded = Math.round(amount * 100) / 100;
  return `${rounded} oz`;
}

function ingredientName(id: string): string {
  return loadBarIngredients().find((item) => item.id === id)?.name ?? id;
}

function displayName(value: string): string {
  return value.replace(/\b([a-z])/g, (letter) => letter.toUpperCase());
}

function recipeById(id: string) {
  return loadCocktailRecipes().find((recipe) => recipe.id === id);
}

function recipeLinks(id: string) {
  return loadCocktailIngredientLinks()
    .filter((link) => link.cocktailId === id)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

function barItems() {
  return loadBarIds().map((id) => ({
    name: ingredientName(id),
    ingredientId: id,
    category: loadBarIngredients().find((item) => item.id === id)?.category,
  }));
}

async function cocktailMatches(maxMissing?: number) {
  return findCocktails(
    {
      barItems: barItems(),
      includeRecipe: true,
      shoppingList: true,
      ...(maxMissing !== undefined ? { maxMissing } : {}),
    },
    "browser",
  );
}

function toneFor(route: Route): "wine" | "bar" {
  switch (route.name) {
    case "make":
    case "makeResults":
    case "cocktails":
    case "recipe":
      return "bar";
    default:
      return "wine";
  }
}

function chrome(route: Route, body: string): string {
  const home = route.name === "home";
  return `
    <div class="shell tone-${toneFor(route)}">
      <header class="topbar">
        <a class="brand" href="#/" data-nav="#/">
          <strong>Cellar &amp; Shaker</strong>
          <span>Wine, cocktails, and a quieter table</span>
        </a>
        <div class="top-actions">
          <button class="chip" type="button" data-nav="#/inventory">My Bar &amp; Cellar</button>
          <button class="chip" type="button" data-action="install">GitHub / MCP Install</button>
        </div>
      </header>
      <nav class="nav">
        <button class="nav-btn" type="button" data-nav="#/" ${home ? "disabled" : ""}>Home</button>
        <button class="nav-btn" type="button" data-action="back" ${home ? "disabled" : ""}>Back</button>
      </nav>
      ${body}
      <p class="footer-note">Cellar &amp; Shaker by Cory Hall. Pairing, recipes, and winery search run in this browser. Your bar and cellar stay in localStorage.</p>
    </div>
    ${drawerHtml()}
  `;
}

function drawerHtml(): string {
  if (ui.drawer.kind === "none") return "";
  if (ui.drawer.kind === "install") {
    return `
      <div class="drawer-backdrop" data-action="close-drawer">
        <aside class="drawer install" role="dialog" aria-labelledby="install-title" data-stop>
          <header>
            <div>
              <p class="kicker">Connect the server</p>
              <h2 id="install-title">GitHub / MCP Install</h2>
            </div>
            <button class="ghost" type="button" data-action="close-drawer">Close</button>
          </header>
          <p class="lede">This page is a browser demo. The same pairing, cocktail, and cellar tools also run as a local MCP server named <code>cellar-and-shaker-mcp</code>.</p>
          <p><a href="https://github.com/Corzine82/cellar-and-shaker-mcp">github.com/Corzine82/cellar-and-shaker-mcp</a></p>
          <p>Grok Build plugin:</p>
          <pre>grok plugin install Corzine82/cellar-and-shaker-mcp --trust</pre>
          <p>Or point an MCP host at the built stdio server:</p>
          <pre>{
  "mcpServers": {
    "cellar-and-shaker": {
      "command": "node",
      "args": ["/absolute/path/to/cellar-and-shaker-mcp/dist/index.js"]
    }
  }
}</pre>
        </aside>
      </div>
    `;
  }
  if (ui.drawer.kind === "swap") {
    const result = swapBarIngredient({
      ingredient: ui.drawer.ingredient,
      cocktailContext: ui.drawer.cocktail,
    });
    const options =
      result.matchedIngredient === null
        ? `<p>No dedicated swap sheet for ${esc(ui.drawer.ingredient)}. Closest bottles: ${esc(result.suggestions.join(", ") || "none")}.</p>`
        : result.substitutions
            .map(
              (option) => `
              <article class="result">
                <strong>${esc(option.substitute)}</strong>
                <p>${esc(option.ratio)}</p>
                <p class="muted">${esc(option.flavorTradeoffs)}</p>
                <p>${esc(option.bartenderTip)}</p>
              </article>`,
            )
            .join("");
    return `
      <div class="drawer-backdrop" data-action="close-drawer">
        <aside class="drawer bar-drawer" role="dialog" aria-labelledby="swap-title" data-stop>
          <header>
            <div>
              <p class="kicker">Swap an ingredient</p>
              <h2 id="swap-title">${esc(ui.drawer.ingredient)}</h2>
            </div>
            <button class="ghost" type="button" data-action="close-drawer">Close</button>
          </header>
          ${options}
        </aside>
      </div>
    `;
  }
  const recipe = recipeById(ui.drawer.cocktailId);
  if (!recipe) return "";
  const links = recipeLinks(recipe.id);
  const method = (["shaken", "stirred", "built", "blended"].includes(recipe.technique)
    ? recipe.technique
    : "shaken") as CocktailMethod;
  const balance = balanceCocktail({
    ingredients: links.map((link) => ({
      name: ingredientName(link.ingredientId),
      amount: link.amountOz,
      unit: "oz" as const,
    })),
    method,
    style: recipe.style,
    servings: ui.scaleServings,
  });
  return `
    <div class="drawer-backdrop" data-action="close-drawer">
      <aside class="drawer bar-drawer" role="dialog" aria-labelledby="scale-title" data-stop>
        <header>
          <div>
            <p class="kicker">Scale / check balance</p>
            <h2 id="scale-title">${esc(recipe.name)}</h2>
          </div>
          <button class="ghost" type="button" data-action="close-drawer">Close</button>
        </header>
        <label class="scale-row">
          <span>${ui.scaleServings}×</span>
          <input type="range" min="1" max="8" step="1" value="${ui.scaleServings}" data-action="scale" />
        </label>
        <div class="stat-grid">
          <div class="stat"><span class="muted">ABV</span><b>${esc(balance.finalAbvPercent)}%</b></div>
          <div class="stat"><span class="muted">Sugar</span><b>${esc(balance.finalSugarPercent)}%</b></div>
          <div class="stat"><span class="muted">Acid</span><b>${esc(balance.finalAcidPercent)}%</b></div>
          <div class="stat"><span class="muted">Dilution</span><b>${Math.round(balance.dilutionRatio * 100)}%</b></div>
        </div>
        ${links
          .map(
            (link) => `
            <div class="recipe-line">
              <span>${esc(displayName(ingredientName(link.ingredientId)))}</span>
              <strong>${esc(formatAmount(link.amountOz, ui.scaleServings))}</strong>
            </div>`,
          )
          .join("")}
        ${
          balance.batch
            ? `<p class="muted">Batch water before serving: ${esc(balance.batch.preDilutionWaterOz)} oz. ${esc(balance.batch.note)}</p>`
            : ""
        }
        <p>${esc(balance.imbalances.join(" ") || "This spec sits in the usual range for the style.")}</p>
        <p class="muted">${esc(balance.adjustments.join(" "))}</p>
      </aside>
    </div>
  `;
}

function homeScreen(): string {
  return `
    <section class="hero">
      <p class="kicker">A table companion</p>
      <h1>What are you pouring tonight?</h1>
      <p class="lede">Match cocktails to the bottles you already own, browse the recipe book, pair a wine with dinner, or look up a grape, region, or winery.</p>
    </section>
    <div class="grid two">
      <button class="card-btn accent-bar" type="button" data-nav="#/make">
        <em class="card-tag">Cocktails</em>
        <strong>What Can I Make?</strong>
        <span>Check off bottles on your shelf, then see drinks you can pour now or with one bottle missing.</span>
      </button>
      <button class="card-btn accent-bar" type="button" data-nav="#/cocktails">
        <em class="card-tag">Bar</em>
        <strong>Browse Cocktails</strong>
        <span>Search the recipe catalog, open a drink, then swap a bottle or scale the batch.</span>
      </button>
      <button class="card-btn accent-wine" type="button" data-nav="#/pair">
        <em class="card-tag">Wine</em>
        <strong>Pair Wine with Dinner</strong>
        <span>Pick the meal, then read fit scores, clash warnings, serving temperature, and glassware.</span>
      </button>
      <button class="card-btn accent-wine" type="button" data-nav="#/explore">
        <em class="card-tag">Cellar</em>
        <strong>Explore Wineries &amp; Wine</strong>
        <span>Look up grapes, vintage windows, US wine regions, and the winery catalog. Save bottles to My Cellar.</span>
      </button>
    </div>
  `;
}

function bottleButtons(ids: string[], selected: Set<string>): string {
  return ids
    .map((id) => {
      const pressed = selected.has(id);
      return `<button class="bottle-btn" type="button" data-action="toggle-bar" data-id="${esc(id)}" aria-pressed="${pressed}">
        <strong>${esc(displayName(ingredientName(id)))}</strong>
        <span>${pressed ? "On the shelf" : "Tap to add"}</span>
      </button>`;
    })
    .join("");
}

function makeScreen(): string {
  const ingredients = loadBarIngredients();
  const selected = new Set(loadBarIds());
  const shelf = ingredients.filter((item) => ["spirit", "liqueur", "vermouth", "amaro"].includes(item.category));
  const pantry = ingredients.filter((item) => !["spirit", "liqueur", "vermouth", "amaro"].includes(item.category));
  return `
    <section class="hero">
      <p class="kicker">Home bar</p>
      <h1>What Can I Make?</h1>
      <p class="lede">Check the bottles you actually have. The next screen shows drinks you can pour now or with one bottle missing.</p>
    </section>
    <div class="toolbar">
      <button class="primary" type="button" data-action="starter-bar">Stock a starter shelf</button>
      <button class="ghost" type="button" data-action="clear-bar">Clear shelf</button>
      <button class="primary" type="button" data-nav="#/make/results">See what I can make</button>
    </div>
    <div class="section-title"><h2>Shelf bottles</h2><span class="muted">${selected.size} checked</span></div>
    <div class="bottle-grid">${bottleButtons(shelf.map((item) => item.id), selected)}</div>
    <div class="section-title">
      <h2>Pantry</h2>
      <button class="ghost" type="button" data-action="toggle-pantry">${ui.showPantry ? "Hide pantry" : "Show pantry"}</button>
    </div>
    ${ui.showPantry ? `<div class="bottle-grid">${bottleButtons(pantry.map((item) => item.id), selected)}</div>` : `<div class="panel empty">Pantry staples never block a match. Open the list if you want them counted.</div>`}
  `;
}

async function makeResultsScreen(): Promise<string> {
  const result = await cocktailMatches(1);
  const ready = result.cocktails.filter((item) => item.ready);
  const oneAway = result.cocktails.filter((item) => item.missingShelfCount === 1);
  return `
    <section class="hero">
      <p class="kicker">${loadBarIds().length} bottles checked</p>
      <h1>Tonight’s matches</h1>
      <p class="lede">Ready drinks use your shelf. The shopping list ranks the next bottle by how many drinks it unlocks.</p>
    </section>
    <div class="toolbar">
      <button class="ghost" type="button" data-nav="#/make">Edit shelf</button>
    </div>
    <div class="section-title"><h2>Ready now</h2><span class="pill ready">${ready.length}</span></div>
    ${ready.length ? ready.map(matchCard).join("") : `<div class="panel empty">Check a few bottles to see drinks you can pour tonight.</div>`}
    <div class="section-title"><h2>One bottle away</h2><span class="pill">${oneAway.length}</span></div>
    ${oneAway.map(matchCard).join("") || `<div class="panel empty">Nothing is a single bottle away yet.</div>`}
    <div class="section-title"><h2>Shopping list</h2></div>
    ${
      result.shoppingList?.length
        ? result.shoppingList
            .map(
              (item) => `<article class="result"><strong>${esc(displayName(item.ingredient))}</strong><p class="muted">Unlocks ${item.unlocksCount}: ${esc(item.unlocks.join(", "))}</p></article>`,
            )
            .join("")
        : `<div class="panel empty">A shopping list appears once a drink is one bottle away.</div>`
    }
  `;
}

function matchCard(match: CocktailMatch): string {
  const missing = match.missingShelfBottles.map((item) => item.name).join(", ");
  return `
    <button class="list-btn" type="button" data-nav="#/recipe/${esc(match.id)}">
      <strong>${esc(match.name)}</strong>
      <span>${esc(match.baseSpirit)} · ${esc(match.family)}${match.ready ? " · Ready now" : ` · Missing ${esc(missing)}`}</span>
    </button>
  `;
}

function cocktailsScreen(): string {
  const recipes = loadCocktailRecipes();
  const spirits = [...new Set(recipes.map((recipe) => recipe.baseSpirit))].sort();
  const query = ui.cocktailQuery.trim().toLowerCase();
  const filtered = recipes.filter((recipe) => {
    if (ui.cocktailSpirit && recipe.baseSpirit !== ui.cocktailSpirit) return false;
    if (!query) return true;
    return `${recipe.name} ${recipe.family} ${recipe.baseSpirit} ${recipe.style}`.toLowerCase().includes(query);
  });
  return `
    <section class="hero">
      <p class="kicker">Recipe book</p>
      <h1>Browse Cocktails</h1>
      <p class="lede">Search the catalog, then open a drink for the full recipe.</p>
    </section>
    <div class="filters panel">
      <input data-field="cocktailQuery" value="${esc(ui.cocktailQuery)}" placeholder="Search a drink, family, or spirit" />
      <select data-field="cocktailSpirit">
        <option value="">All spirits</option>
        ${spirits.map((spirit) => `<option value="${esc(spirit)}" ${ui.cocktailSpirit === spirit ? "selected" : ""}>${esc(spirit)}</option>`).join("")}
      </select>
    </div>
    ${filtered
      .map(
        (recipe) => `
        <button class="list-btn" type="button" data-nav="#/recipe/${esc(recipe.id)}">
          <strong>${esc(recipe.name)}</strong>
          <span>${esc(recipe.baseSpirit)} · ${esc(recipe.family)} · ${esc(recipe.glassware)}</span>
        </button>`,
      )
      .join("")}
  `;
}

function recipeScreen(id: string): string {
  const recipe = recipeById(id);
  if (!recipe) return `<section class="panel"><h1>Recipe not found</h1></section>`;
  const links = recipeLinks(id);
  return `
    <section class="hero">
      <p class="kicker">${esc(recipe.family)}</p>
      <h1>${esc(recipe.name)}</h1>
      <p class="lede">${esc(recipe.methodNotes ?? "")}</p>
    </section>
    <div class="toolbar">
      <button class="primary" type="button" data-action="open-scale" data-id="${esc(recipe.id)}">Scale / check balance</button>
    </div>
    <section class="panel">
      <p class="meta">${esc(recipe.technique)} · ${esc(recipe.glassware)} · ${esc(recipe.ice ?? "No ice note")}</p>
      <p class="meta">Garnish: ${esc(recipe.garnish ?? "None")}</p>
      ${links
        .map(
          (link) => `
          <div class="recipe-line">
            <div>
              <strong>${esc(displayName(ingredientName(link.ingredientId)))}</strong>
              <div class="muted">${esc(link.role)}</div>
            </div>
            <div>
              <div>${esc(formatAmount(link.amountOz))}</div>
              <button class="ghost" type="button" data-action="open-swap" data-ingredient="${esc(ingredientName(link.ingredientId))}" data-cocktail="${esc(recipe.name)}">Swap an ingredient</button>
            </div>
          </div>`,
        )
        .join("")}
    </section>
  `;
}

function pairScreen(): string {
  if (!ui.pairReady) {
    return `
      <section class="hero">
        <p class="kicker">Dinner first</p>
        <h1>Pair Wine with Dinner</h1>
        <p class="lede">Choose the plate. You can still nudge color or budget before the matches appear.</p>
      </section>
      <div class="grid">
        ${MEALS.map(
          (meal) => `
          <button class="meal-btn" type="button" data-action="pick-meal" data-meal="${esc(meal.dishName)}">
            <strong>${esc(meal.dishName)}</strong>
            <span>${esc(meal.blurb)}</span>
          </button>`,
        ).join("")}
      </div>
    `;
  }
  const dish: DishInput = {
    ...ui.pairMeal,
    colorPreference: ui.pairColor as DishInput["colorPreference"],
    ...(ui.pairBudget ? { budgetTier: ui.pairBudget as DishInput["budgetTier"] } : {}),
  };
  const result = pairDish(dish, 5);
  return `
    <section class="hero">
      <p class="kicker">Tonight’s plate</p>
      <h1>${esc(dish.dishName)}</h1>
      <p class="lede">${esc(dish.proteinOrBase)} with ${esc(dish.sauceOrPrep)}.</p>
    </section>
    <div class="filters panel">
      <select data-field="pairColor">
        ${["any", "red", "white", "rose", "sparkling"]
          .map((color) => `<option value="${color}" ${ui.pairColor === color ? "selected" : ""}>${color === "any" ? "Any color" : color}</option>`)
          .join("")}
      </select>
      <select data-field="pairBudget">
        <option value="">Any budget</option>
        <option value="value" ${ui.pairBudget === "value" ? "selected" : ""}>Value</option>
        <option value="reserve" ${ui.pairBudget === "reserve" ? "selected" : ""}>Reserve</option>
        <option value="flagship" ${ui.pairBudget === "flagship" ? "selected" : ""}>Flagship</option>
      </select>
      <button class="ghost" type="button" data-action="pair-reset">Choose another meal</button>
    </div>
    ${result.matches
      .map(
        (match) => `
        <article class="result">
          <div class="row" style="justify-content:space-between">
            <h2>${esc(match.styleName)}</h2>
            <div class="score">${esc(match.fitScore)}</div>
          </div>
          <p>${esc(match.whyItWorks)}</p>
          <p class="muted">${esc(match.servingTemp.fahrenheit)} · ${esc(match.glassware)} · ${esc(match.typicalBudgetLabel)}</p>
          <p class="muted">${esc(match.examples.join(" · "))}</p>
          ${match.clashWarnings.map((warning) => `<p class="pill warn">${esc(warning)}</p>`).join("")}
        </article>`,
      )
      .join("")}
    ${
      result.notableClashes.length
        ? `<div class="section-title"><h2>Clash warnings</h2></div>${result.notableClashes
            .map(
              (clash) =>
                `<article class="result"><strong>${esc(clash.styleName)}</strong><p>${esc(clash.clashWarnings.join(" "))}</p></article>`,
            )
            .join("")}`
        : ""
    }
  `;
}

function exploreScreen(): string {
  return `
    <section class="hero">
      <p class="kicker">The cellar side</p>
      <h1>Explore Wineries &amp; Wine</h1>
      <p class="lede">One catalog at a time: grapes, regions, wineries, or the bottles you already own.</p>
    </section>
    <div class="grid two">
      <button class="card-btn accent-wine" type="button" data-nav="#/grapes"><strong>Grape catalog</strong><span>Profiles, serving notes, and vintage windows.</span></button>
      <button class="card-btn accent-wine" type="button" data-nav="#/regions"><strong>US wine regions</strong><span>Official AVAs, including curated climate and soils.</span></button>
      <button class="card-btn accent-wine" type="button" data-nav="#/wineries"><strong>Winery search</strong><span>Fast lookup across the US winery dataset.</span></button>
      <button class="card-btn accent-wine" type="button" data-nav="#/cellar"><strong>My Cellar</strong><span>Save bottles in this browser and see what is drinking now.</span></button>
    </div>
  `;
}

function grapesScreen(): string {
  const query = ui.grapeQuery.trim().toLowerCase();
  const grapes = VARIETALS.filter((grape) => {
    if (!query) return true;
    return `${grape.name} ${grape.aliases.join(" ")} ${grape.color}`.toLowerCase().includes(query);
  });
  return `
    <section class="hero">
      <p class="kicker">Grapes and styles</p>
      <h1>Grape catalog</h1>
      <p class="lede">Open a grape to read the profile and check a vintage window.</p>
    </section>
    <div class="panel"><input data-field="grapeQuery" value="${esc(ui.grapeQuery)}" placeholder="Search Cab, Albariño, Barolo…" /></div>
    ${grapes
      .map(
        (grape) => `
        <button class="list-btn" type="button" data-nav="#/grape/${encodeURIComponent(grape.name)}">
          <strong>${esc(grape.name)}</strong>
          <span>${esc(grape.color)} · body ${grape.body}/5 · ${esc(grape.benchmarkRegions.slice(0, 3).join(", "))}</span>
        </button>`,
      )
      .join("")}
  `;
}

function grapeScreen(query: string): string {
  try {
    const vintage = ui.grapeVintage ? Number(ui.grapeVintage) : undefined;
    const result = inspectVarietal({
      query,
      qualityTier: ui.grapeTier,
      ...(vintage && Number.isFinite(vintage) ? { vintage } : {}),
    });
    const profile = result.profile;
    return `
      <section class="hero">
        <p class="kicker">${esc(profile.kind)}</p>
        <h1>${esc(profile.name)}</h1>
        <p class="lede">${esc(profile.notes)}</p>
      </section>
      <section class="panel">
        <p>${esc(profile.color)} · body ${profile.body}/5 · acidity ${profile.acidity}/5 · tannin ${profile.tannin}/5</p>
        <p class="muted">${esc(profile.servingTempLabel.fahrenheit)} · ${esc(profile.glassware)} · decant ${profile.decantMinutes} min</p>
        <p>${esc(profile.keyAromatics.join(", "))}</p>
        <p class="muted">${esc(profile.benchmarkRegions.join(" · "))}</p>
      </section>
      <section class="panel">
        <h2>Vintage window</h2>
        <div class="filters">
          <input data-field="grapeVintage" value="${esc(ui.grapeVintage)}" placeholder="Vintage year" inputmode="numeric" />
          <select data-field="grapeTier">
            <option value="value" ${ui.grapeTier === "value" ? "selected" : ""}>Value</option>
            <option value="reserve" ${ui.grapeTier === "reserve" ? "selected" : ""}>Reserve</option>
            <option value="flagship" ${ui.grapeTier === "flagship" ? "selected" : ""}>Flagship</option>
          </select>
        </div>
        ${
          result.drinkingWindow
            ? `<p><span class="pill">${esc(result.drinkingWindow.status)}</span></p><p>${esc(result.drinkingWindow.summary)}</p>`
            : `<p class="muted">Enter a vintage to see whether the bottle is ready.</p>`
        }
      </section>
    `;
  } catch (error) {
    const suggestions = error instanceof VarietalLookupError ? error.suggestions.join(", ") : "";
    return `<section class="panel"><h1>No grape matched</h1><p>${esc(suggestions)}</p></section>`;
  }
}

function regionsScreen(): string {
  const result = inspectAva({
    ...(ui.regionQuery.trim() ? { keyword: ui.regionQuery.trim() } : {}),
    ...(ui.regionState ? { state: ui.regionState } : {}),
    limit: 40,
  });
  const avas = result.mode === "search" ? result.avas : [result.ava];
  return `
    <section class="hero">
      <p class="kicker">American appellations</p>
      <h1>US wine regions</h1>
      <p class="lede">Search 281 official AVAs. Curated regions include climate, soils, and featured wineries.</p>
    </section>
    <div class="filters panel">
      <input data-field="regionQuery" value="${esc(ui.regionQuery)}" placeholder="Napa Valley, Willamette, Finger Lakes…" />
      <input data-field="regionState" value="${esc(ui.regionState)}" placeholder="State, e.g. CA" />
    </div>
    ${avas
      .map(
        (ava) => `
        <button class="list-btn" type="button" data-nav="#/ava/${encodeURIComponent(ava.name)}">
          <strong>${esc(ava.name)}</strong>
          <span>${esc((ava.states ?? []).join(", "))} · ${esc(ava.cfrSection)}${ava.curated ? " · Curated notes" : ""}</span>
        </button>`,
      )
      .join("")}
  `;
}

function avaScreen(query: string): string {
  try {
    const result = inspectAva({ query });
    if (result.mode !== "detail") {
      return `<section class="panel"><h1>Region search</h1></section>`;
    }
    const ava = result.ava;
    return `
      <section class="hero">
        <p class="kicker">${esc(ava.cfrSection)}</p>
        <h1>${esc(ava.name)}</h1>
        <p class="lede">${esc(ava.summary ?? ava.notes ?? "Official TTB appellation.")}</p>
      </section>
      <section class="panel">
        <p>${esc((ava.states ?? []).join(", "))} · ${esc((ava.counties ?? []).join(", "))}</p>
        ${ava.climate ? `<p>Climate: ${esc(ava.climate)}</p>` : ""}
        ${ava.soils ? `<p>Soils: ${esc(ava.soils)}</p>` : ""}
        ${ava.signatureStyles ? `<p>${esc(ava.signatureStyles)}</p>` : ""}
      </section>
      ${
        result.varietals.length
          ? `<div class="section-title"><h2>Grapes</h2></div>${result.varietals
              .map((link) => `<article class="result"><strong>${esc(link.varietalName)}</strong><p class="muted">${esc(link.prominence)} · ${esc(link.notes)}</p></article>`)
              .join("")}`
          : ""
      }
      ${
        result.featuredWineries.length
          ? `<div class="section-title"><h2>Featured wineries</h2></div>${result.featuredWineries
              .map(
                (winery) =>
                  `<button class="list-btn" type="button" data-nav="#/winery/${esc(winery.id)}"><strong>${esc(winery.name)}</strong><span>${esc(winery.city ?? "")} ${esc(winery.state)}</span></button>`,
              )
              .join("")}`
          : ""
      }
    `;
  } catch (error) {
    const suggestions = error instanceof AvaLookupError ? error.suggestions.join(", ") : "";
    return `<section class="panel"><h1>No region matched</h1><p>${esc(suggestions)}</p></section>`;
  }
}

function wineriesScreen(): string {
  const result = searchWineries({
    ...(ui.wineryQuery.trim() ? { query: ui.wineryQuery.trim() } : {}),
    ...(ui.wineryState.trim() ? { state: ui.wineryState.trim() } : {}),
    featuredOnly: ui.wineryFeatured || !ui.wineryQuery.trim(),
    limit: Math.min(ui.wineryLimit, 50),
  });
  return `
    <section class="hero">
      <p class="kicker">${result.total} matches</p>
      <h1>Winery search</h1>
      <p class="lede">Search by name, city, or state. Featured producers appear first when the box is empty.</p>
    </section>
    <div class="filters panel">
      <input data-field="wineryQuery" value="${esc(ui.wineryQuery)}" placeholder="Winery name or permit" />
      <input data-field="wineryState" value="${esc(ui.wineryState)}" placeholder="State" />
      <label class="chip"><input type="checkbox" data-field="wineryFeatured" ${ui.wineryFeatured ? "checked" : ""} /> Featured only</label>
    </div>
    ${result.wineries
      .map(
        (winery) => `
        <button class="list-btn" type="button" data-nav="#/winery/${esc(winery.id)}">
          <strong>${esc(winery.name)}</strong>
          <span>${esc(winery.city ?? "")} ${esc(winery.state)}${winery.avaName ? ` · ${esc(winery.avaName)}` : ""}</span>
        </button>`,
      )
      .join("")}
    ${result.total > result.wineries.length && ui.wineryLimit < 50 ? `<button class="ghost" type="button" data-action="more-wineries">Show more</button>` : ""}
  `;
}

function wineryScreen(id: string): string {
  const winery = loadWineries().find((entry) => entry.id === id);
  if (!winery) return `<section class="panel"><h1>Winery not found</h1></section>`;
  const wines = searchWineries({ query: winery.name, limit: 1 }).wineries.find((entry) => entry.id === id)?.wines ?? [];
  return `
    <section class="hero">
      <p class="kicker">${esc(winery.state)}</p>
      <h1>${esc(winery.name)}</h1>
      <p class="lede">${esc(winery.summary ?? `${winery.city ?? ""} ${winery.county ?? ""}`.trim())}</p>
    </section>
    <section class="panel">
      <p>${esc(winery.city ?? "")} ${esc(winery.county ?? "")}</p>
      <p class="muted">${esc(winery.permitNumber ?? "")}</p>
      <button class="primary" type="button" data-action="save-winery" data-producer="${esc(winery.name)}" data-region="${esc(winery.state)}">Save to My Cellar</button>
    </section>
    ${wines
      .map((wine) => `<article class="result"><strong>${esc(wine.name)}</strong><p class="muted">${esc(wine.varietalLabel)} · ${esc(wine.qualityTier)}</p><p>${esc(wine.notes)}</p></article>`)
      .join("")}
  `;
}

function cellarScreen(): string {
  const bottles = cellarViews();
  return `
    <section class="hero">
      <p class="kicker">Saved in this browser</p>
      <h1>My Cellar</h1>
      <p class="lede">Add a bottle, then check whether the vintage is drinking now.</p>
    </section>
    <form class="panel" data-action="add-cellar">
      <div class="field"><label>Producer</label><input name="producer" required /></div>
      <div class="field"><label>Wine or grape</label><input name="wine" required placeholder="Pinot Noir, Barolo…" /></div>
      <div class="field"><label>Region</label><input name="region" /></div>
      <div class="field"><label>Vintage</label><input name="vintage" inputmode="numeric" /></div>
      <div class="field"><label>Tier</label>
        <select name="qualityTier">
          <option value="value">Value</option>
          <option value="reserve" selected>Reserve</option>
          <option value="flagship">Flagship</option>
        </select>
      </div>
      <button class="primary" type="submit">Add bottle</button>
    </form>
    ${
      bottles.length
        ? bottles
            .map(
              (bottle) => `
              <article class="result">
                <strong>${esc(bottle.producer)} · ${esc(bottle.wine)}</strong>
                <p class="muted">${esc(bottle.vintage ?? "NV")} · ${esc(bottle.qualityTierLabel ?? "")} · qty ${bottle.quantity}</p>
                ${bottle.drinkingSummary ? `<p>${esc(bottle.drinkingSummary)}</p>` : ""}
                ${bottle.drinkingNow ? `<span class="pill ready">Drinking now</span>` : ""}
                <div class="toolbar"><button class="ghost" type="button" data-action="remove-cellar" data-id="${esc(bottle.id)}">Remove</button></div>
              </article>`,
            )
            .join("")
        : `<div class="panel empty">No bottles saved yet.</div>`
    }
  `;
}

function inventoryScreen(): string {
  const ids = loadBarIds();
  const bottles = cellarViews();
  return `
    <section class="hero">
      <p class="kicker">On this device</p>
      <h1>My Bar &amp; Cellar</h1>
      <p class="lede">These lists stay in localStorage. Nothing is written to a server.</p>
    </section>
    <div class="section-title"><h2>Bar</h2><button class="ghost" type="button" data-nav="#/make">Edit shelf</button></div>
    ${ids.length ? ids.map((id) => `<article class="result"><strong>${esc(displayName(ingredientName(id)))}</strong></article>`).join("") : `<div class="panel empty">No bottles checked yet.</div>`}
    <div class="section-title"><h2>Cellar</h2><button class="ghost" type="button" data-nav="#/cellar">Open cellar</button></div>
    ${
      bottles.length
        ? bottles.map((bottle) => `<article class="result"><strong>${esc(bottle.producer)} · ${esc(bottle.wine)}</strong><p class="muted">${esc(bottle.drinkingSummary ?? "")}</p></article>`).join("")
        : `<div class="panel empty">No cellar bottles saved yet.</div>`
    }
  `;
}

async function render(): Promise<void> {
  const route = parseRoute();
  let body = "";
  if (route.name === "home") body = homeScreen();
  else if (route.name === "make") body = makeScreen();
  else if (route.name === "makeResults") body = await makeResultsScreen();
  else if (route.name === "cocktails") body = cocktailsScreen();
  else if (route.name === "recipe") body = recipeScreen(route.id);
  else if (route.name === "pair") body = pairScreen();
  else if (route.name === "explore") body = exploreScreen();
  else if (route.name === "grapes") body = grapesScreen();
  else if (route.name === "grape") body = grapeScreen(route.query);
  else if (route.name === "regions") body = regionsScreen();
  else if (route.name === "ava") body = avaScreen(route.query);
  else if (route.name === "wineries") body = wineriesScreen();
  else if (route.name === "winery") body = wineryScreen(route.id);
  else if (route.name === "cellar") body = cellarScreen();
  else body = inventoryScreen();
  app.innerHTML = chrome(route, body);
}

function onClick(event: Event): void {
  const target = event.target as HTMLElement | null;
  if (!target) return;
  if (target.classList.contains("drawer-backdrop")) {
    ui.drawer = { kind: "none" };
    void render();
    return;
  }
  const actionEl = target.closest<HTMLElement>("[data-action], [data-nav]");
  if (!actionEl) return;
  const nav = actionEl.dataset.nav;
  if (nav) {
    event.preventDefault();
    go(nav);
    return;
  }
  const action = actionEl.dataset.action;
  if (action === "back") {
    event.preventDefault();
    if (location.hash && location.hash !== "#/" && window.history.length > 1) history.back();
    else go("#/");
    return;
  }
  if (action === "install") {
    ui.drawer = { kind: "install" };
    void render();
    return;
  }
  if (action === "close-drawer") {
    ui.drawer = { kind: "none" };
    void render();
    return;
  }
  if (action === "toggle-bar" && actionEl.dataset.id) {
    toggleBarId(actionEl.dataset.id);
    void render();
    return;
  }
  if (action === "starter-bar") {
    saveBarIds([...new Set([...loadBarIds(), ...STARTER_BAR])]);
    void render();
    return;
  }
  if (action === "clear-bar") {
    saveBarIds([]);
    void render();
    return;
  }
  if (action === "toggle-pantry") {
    ui.showPantry = !ui.showPantry;
    void render();
    return;
  }
  if (action === "open-swap" && actionEl.dataset.ingredient && actionEl.dataset.cocktail) {
    ui.drawer = { kind: "swap", ingredient: actionEl.dataset.ingredient, cocktail: actionEl.dataset.cocktail };
    void render();
    return;
  }
  if (action === "open-scale" && actionEl.dataset.id) {
    ui.scaleServings = 1;
    ui.drawer = { kind: "scale", cocktailId: actionEl.dataset.id };
    void render();
    return;
  }
  if (action === "pick-meal" && actionEl.dataset.meal) {
    ui.pairMeal = MEALS.find((meal) => meal.dishName === actionEl.dataset.meal) ?? MEALS[0]!;
    ui.pairReady = true;
    void render();
    return;
  }
  if (action === "pair-reset") {
    ui.pairReady = false;
    void render();
    return;
  }
  if (action === "more-wineries") {
    ui.wineryLimit = Math.min(50, ui.wineryLimit + 20);
    void render();
    return;
  }
  if (action === "remove-cellar" && actionEl.dataset.id) {
    removeCellarBottle(actionEl.dataset.id);
    void render();
    return;
  }
  if (action === "save-winery") {
    addCellarBottle({
      producer: actionEl.dataset.producer ?? "Winery",
      wine: "House wine",
      region: actionEl.dataset.region,
    });
    go("#/cellar");
  }
}

function onInput(event: Event): void {
  const target = event.target as HTMLInputElement | HTMLSelectElement | null;
  if (!target) return;
  if (target.dataset.action === "scale" && target instanceof HTMLInputElement) {
    ui.scaleServings = Number(target.value);
    void render();
    return;
  }
  if (!target.dataset.field) return;
  const field = target.dataset.field;
  if (field === "cocktailQuery") ui.cocktailQuery = target.value;
  if (field === "cocktailSpirit") ui.cocktailSpirit = target.value;
  if (field === "grapeQuery") ui.grapeQuery = target.value;
  if (field === "grapeVintage") ui.grapeVintage = target.value;
  if (field === "grapeTier") ui.grapeTier = target.value;
  if (field === "regionQuery") ui.regionQuery = target.value;
  if (field === "regionState") ui.regionState = target.value;
  if (field === "wineryQuery") {
    ui.wineryQuery = target.value;
    ui.wineryLimit = 20;
  }
  if (field === "wineryState") ui.wineryState = target.value;
  if (field === "wineryFeatured" && target instanceof HTMLInputElement) ui.wineryFeatured = target.checked;
  if (field === "pairColor") ui.pairColor = target.value;
  if (field === "pairBudget") ui.pairBudget = target.value;
  void render().then(() => {
    const again = document.querySelector<HTMLInputElement>(`[data-field="${field}"]`);
    if (again && again !== document.activeElement && target instanceof HTMLInputElement && target.type !== "checkbox") {
      again.focus();
      const pos = target.selectionStart;
      if (pos !== null) again.setSelectionRange(pos, pos);
    }
  });
}

function onSubmit(event: Event): void {
  const form = event.target as HTMLFormElement | null;
  if (!form || form.dataset.action !== "add-cellar") return;
  event.preventDefault();
  const data = new FormData(form);
  const vintageRaw = String(data.get("vintage") ?? "").trim();
  addCellarBottle({
    producer: String(data.get("producer") ?? ""),
    wine: String(data.get("wine") ?? ""),
    region: String(data.get("region") ?? ""),
    qualityTier: String(data.get("qualityTier") ?? "reserve"),
    ...(vintageRaw ? { vintage: Number(vintageRaw) } : {}),
  });
  void render();
}

window.addEventListener("hashchange", () => {
  ui.drawer = { kind: "none" };
  void render();
});

document.addEventListener("click", onClick);
document.addEventListener("input", onInput);
document.addEventListener("change", onInput);
document.addEventListener("submit", onSubmit);

if (!location.hash) location.hash = "#/";
void render();
