import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

async function readJson(relativePath: string): Promise<unknown> {
  return JSON.parse(await readFile(join(root, relativePath), "utf8"));
}

describe("Grok Build plugin packaging", () => {
  it("ships a parseable plugin manifest that matches package.json", async () => {
    const pkg = (await readJson("package.json")) as { version: string };
    const manifest = (await readJson(".grok-plugin/plugin.json")) as {
      name: string;
      version: string;
      license: string;
      keywords: string[];
      homepage: string;
      repository: string;
      author: { name: string; url: string };
    };

    expect(manifest.name).toBe("cellar-and-shaker");
    expect(manifest.version).toBe(pkg.version);
    expect(manifest.license).toBe("MIT");
    expect(manifest.keywords).toEqual(["cellar-and-shaker", "cellar-and-shaker-mcp"]);
    expect(manifest.homepage).toBe("https://github.com/Corzine82/cellar-and-shaker-mcp");
    expect(manifest.repository).toBe("https://github.com/Corzine82/cellar-and-shaker-mcp");
    expect(manifest.author).toEqual({
      name: "Cory Hall",
      url: "https://github.com/Corzine82",
    });
  });

  it("launches the bundled stdio server from the plugin root token", async () => {
    const mcp = (await readJson(".mcp.json")) as {
      mcpServers: {
        "cellar-and-shaker": { type: string; command: string; args: string[] };
      };
    };
    const server = mcp.mcpServers["cellar-and-shaker"];
    expect(server.type).toBe("stdio");
    expect(server.command).toBe("node");
    expect(server.args).toEqual(["${GROK_PLUGIN_ROOT}/plugin/server.js"]);

    const transport = new StdioClientTransport({
      command: "node",
      args: [join(root, "plugin/server.js")],
    });
    const client = new Client({ name: "plugin-test", version: "0.0.1" });
    await client.connect(transport);

    const listed = await client.listTools();
    expect(listed.tools.map((tool) => tool.name).sort()).toEqual([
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

    const ava = await client.callTool({
      name: "inspect_ava",
      arguments: { query: "Conneaut Creek" },
    });
    expect(ava.isError).toBeFalsy();
    const avaText = ava.content[0] && "text" in ava.content[0] ? ava.content[0].text : "";
    expect(avaText).toMatch(/conneaut-creek/);
    expect(avaText).toMatch(/27 CFR 9.302/);

    await client.close();
  });

  it("keeps the winery catalog out of the plugin bundle", async () => {
    const bundle = await readFile(join(root, "plugin/server.js"), "utf8");
    expect(bundle.includes("001-vintners-ca")).toBe(false);
    expect(bundle.includes("adelaida-cellars-inc-ca")).toBe(false);
  });

  it("prints help from the bundled plugin entrypoint", async () => {
    const output = await new Promise<string>((resolve, reject) => {
      const child = spawn("node", [join(root, "plugin/server.js"), "--help"], {
        stdio: ["ignore", "ignore", "pipe"],
      });
      let stderr = "";
      child.stderr.on("data", (chunk: Buffer) => {
        stderr += chunk.toString("utf8");
      });
      child.on("error", reject);
      child.on("close", (code) => {
        if (code === 0) resolve(stderr);
        else reject(new Error(`plugin server --help exited ${code}: ${stderr}`));
      });
    });

    expect(output).toMatch(/cellar-and-shaker-mcp/);
  });
});
