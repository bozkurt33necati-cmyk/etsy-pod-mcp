import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createInterface } from "node:readline";
import { describe, expect, it } from "vitest";

const entry = new URL("../dist/index.js", import.meta.url);

// Needs `npm run build` first; CI builds before testing.
describe.skipIf(!existsSync(entry))("MCP server over stdio", () => {
  it("lists all tools and answers a tool call", async () => {
    const child = spawn(process.execPath, [entry.pathname.replace(/^\/([A-Za-z]:)/, "$1")], {
      stdio: ["pipe", "pipe", "inherit"],
    });
    const lines = createInterface({ input: child.stdout });
    const pending = new Map<number, (message: any) => void>();
    lines.on("line", (line) => {
      const message = JSON.parse(line);
      if (message.id !== undefined) pending.get(message.id)?.(message);
    });
    const request = (id: number, method: string, params: unknown) =>
      new Promise<any>((resolve) => {
        pending.set(id, resolve);
        child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
      });

    try {
      const init = await request(1, "initialize", {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "test", version: "0" },
      });
      expect(init.result.serverInfo.name).toBe("etsy-pod-mcp");
      child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");

      const list = await request(2, "tools/list", {});
      expect(list.result.tools.map((tool: { name: string }) => tool.name).sort()).toEqual([
        "calculate_etsy_profit",
        "parse_us_address",
        "prepare_print_file",
        "prepare_print_folder",
        "validate_etsy_listing",
      ]);

      const call = await request(3, "tools/call", {
        name: "calculate_etsy_profit",
        arguments: { country: "US", item_price: 28, production_cost: 8, shipping_cost: 5.5 },
      });
      expect(JSON.parse(call.result.content[0].text).net_profit).toBe(11.39);

      const listing = await request(5, "tools/call", {
        name: "validate_etsy_listing",
        arguments: { tags: ["this tag is far too long"] },
      });
      const report = JSON.parse(listing.result.content[0].text);
      expect(report.valid).toBe(false);
      expect(report.errors[0].code).toBe("tag_too_long");

      const missing = await request(6, "tools/call", {
        name: "prepare_print_file",
        arguments: { input_path: "does-not-exist.png", preset: "printify-apparel-front" },
      });
      expect(missing.result.isError).toBe(true);
      expect(missing.result.content[0].text).toMatch(/not found/);

      const bad = await request(4, "tools/call", { name: "calculate_etsy_profit", arguments: { item_price: -5 } });
      expect(bad.result?.isError ?? Boolean(bad.error)).toBe(true);
    } finally {
      child.kill();
    }
  }, 20000);
});
