import { McpServer } from "@modelcontextprotocol/server";
import { calculateEtsyProfit, calculateEtsyProfitInput } from "./tools/calculateEtsyProfit.js";
import { parseUsAddress, parseUsAddressInput } from "./tools/parseUsAddress.js";

export const SERVER_VERSION = "0.1.0";

function textResult(value: unknown, isError = false) {
  return {
    content: [{ type: "text" as const, text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }],
    ...(isError ? { isError: true } : {}),
  };
}

function run<T>(work: () => T) {
  try {
    return textResult(work());
  } catch (error) {
    return textResult(error instanceof Error ? error.message : String(error), true);
  }
}

export function createServer(): McpServer {
  const server = new McpServer({ name: "etsy-pod-mcp", version: SERVER_VERSION }, { capabilities: { tools: {} } });

  server.registerTool(
    "calculate_etsy_profit",
    {
      description:
        "Calculate net profit and margin for one Etsy order of a print-on-demand product: Etsy fees by country " +
        "(listing, transaction, payment processing, regulatory operating, optional Offsite Ads), a sale discount, " +
        "shipping charged to the buyer, and the POD production and shipping costs.",
      inputSchema: calculateEtsyProfitInput,
    },
    async (args) => run(() => calculateEtsyProfit(args)),
  );

  server.registerTool(
    "parse_us_address",
    {
      description:
        "Split a raw US customer address into the fields manual order forms ask for: Full name, Phone number, " +
        'Country, State ("XX - StateName"), City, Street Address, APT/Suite/Other and Zipcode. Nothing is stored or sent anywhere.',
      inputSchema: parseUsAddressInput,
    },
    async (args) => run(() => parseUsAddress(args)),
  );

  return server;
}
