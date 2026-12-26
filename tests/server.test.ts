import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { createServer } from "../src/server.js";

describe("MCP server", () => {
  it("registers the five core tools and can call pair_dish", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mcp-cellar-"));
    const server = createServer({
      cellarPath: join(dir, "cellar.json"),
      currentYear: 2026,
    });
    const client = new Client({ name: "test-client", version: "0.0.1" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

    const listed = await client.listTools();
    const names = listed.tools.map((tool) => tool.name).sort();
    expect(names).toEqual([
      "balance_cocktail",
      "inspect_varietal",
      "manage_cellar",
      "pair_dish",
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

    await client.close();
    await server.close();
  });
});
