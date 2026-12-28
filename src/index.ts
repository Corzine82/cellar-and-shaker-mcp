#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer, SERVER_NAME, SERVER_VERSION } from "./server.js";

function printHelp(): void {
  const text = `${SERVER_NAME} ${SERVER_VERSION}

Stdio MCP server for wine pairing, AVA lookup, winery search, cocktail
chemistry, bar substitutions, and local cellar and bar inventory.

Usage:
  cellar-and-shaker-mcp
  node dist/index.js
  node plugin/server.js

Environment:
  CELLAR_PATH   Optional path to the cellar JSON file.
                Default: ~/.cellar-and-shaker-mcp/cellar.json
  BAR_PATH      Optional path to the bar JSON file.
                Default: ~/.cellar-and-shaker-mcp/bar.json

This process speaks MCP over stdin/stdout. Log output goes to stderr.
`;
  process.stderr.write(text);
}

async function main(): Promise<void> {
  if (process.argv.includes("--help") || process.argv.includes("-h")) {
    printHelp();
    return;
  }

  const server = createServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(`${SERVER_NAME} ${SERVER_VERSION} running on stdio`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.stack ?? error.message : String(error);
  console.error(message);
  process.exitCode = 1;
});
