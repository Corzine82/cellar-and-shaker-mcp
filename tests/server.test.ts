import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { createServer } from "../src/server.js";

describe("MCP server", () => {
  it("registers the nine core tools and can call pair_dish", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mcp-cellar-"));
    const server = createServer({
      cellarPath: join(dir, "cellar.json"),
      barPath: join(dir, "bar.json"),
      currentYear: 2026,
    });
    const client = new Client({ name: "test-client", version: "0.0.1" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

    const listed = await client.listTools();
    const names = listed.tools.map((tool) => tool.name).sort();
    expect(names).toEqual([
      "balance_cocktail",
      "find_cocktails",
      "inspect_ava",
      "inspect_varietal",
      "manage_bar",
      "manage_cellar",
      "pair_dish",
      "search_wineries",
      "swap_bar_ingredient",
    ]);

    const paired = await client.callTool({
      name: "pair_dish",
      arguments: {
        dishName: "roast chicken",
        proteinOrBase: "chicken",
        sauceOrPrep: "roast jus",
        fat: 3,
        acid: 2,
        heat: 0,
        sweetness: 0,
        umami: 3,
        weight: 3,
      },
    });
    expect(paired.isError).toBeFalsy();
    const text = paired.content[0] && "text" in paired.content[0] ? paired.content[0].text : "";
    expect(text).toMatch(/fitScore/);

    const ava = await client.callTool({
      name: "inspect_ava",
      arguments: { query: "Sta. Rita Hills" },
    });
    expect(ava.isError).toBeFalsy();
    const avaText = ava.content[0] && "text" in ava.content[0] ? ava.content[0].text : "";
    expect(avaText).toMatch(/sta-rita-hills/);
    expect(avaText).toMatch(/pinot-noir/);

    const wineries = await client.callTool({
      name: "search_wineries",
      arguments: { query: "Adelaida Cellars", featuredOnly: true },
    });
    expect(wineries.isError).toBeFalsy();
    const wineryText = wineries.content[0] && "text" in wineries.content[0] ? wineries.content[0].text : "";
    expect(wineryText).toMatch(/adelaida-cellars-inc-ca/);
    expect(wineryText).toMatch(/HMR Estate Pinot Noir/);

    const added = await client.callTool({
      name: "manage_bar",
      arguments: { action: "add", item: { name: "gin", category: "spirit" } },
    });
    expect(added.isError).toBeFalsy();
    await client.callTool({
      name: "manage_bar",
      arguments: { action: "add", item: { name: "Campari", category: "liqueur" } },
    });
    await client.callTool({
      name: "manage_bar",
      arguments: { action: "add", item: { name: "sweet vermouth", category: "vermouth" } },
    });
    const bar = await client.callTool({
      name: "manage_bar",
      arguments: { action: "what_can_i_make" },
    });
    expect(bar.isError).toBeFalsy();
    const barText = bar.content[0] && "text" in bar.content[0] ? bar.content[0].text : "";
    expect(barText).toMatch(/Negroni/);
    expect(barText).toMatch(/readyToMake/);

    const found = await client.callTool({
      name: "find_cocktails",
      arguments: { maxMissing: 0 },
    });
    expect(found.isError).toBeFalsy();
    const foundText = found.content[0] && "text" in found.content[0] ? found.content[0].text : "";
    expect(foundText).toMatch(/Negroni/);

    await client.close();
    await server.close();
  });
});
