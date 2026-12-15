import { McpServer } from "@modelcontextprotocol/server";
import { calculateEtsyProfit, calculateEtsyProfitInput } from "./tools/calculateEtsyProfit.js";
import { parseUsAddress, parseUsAddressInput } from "./tools/parseUsAddress.js";
import { preparePrintFile, preparePrintFileInput } from "./tools/preparePrintFile.js";
import { preparePrintFolder, preparePrintFolderInput } from "./tools/preparePrintFolder.js";
import { validateEtsyListing, validateEtsyListingInput } from "./tools/validateEtsyListing.js";

export const SERVER_VERSION = "0.4.0";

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

  server.registerTool(
    "validate_etsy_listing",
    {
      description:
        "Check an Etsy listing draft against Etsy's limits: title length, 13 unique tags of up to 20 characters, " +
        "variation options, and personalization questions. Returns errors (Etsy would reject these) and " +
        "improvements (advice for better search visibility). Pass only the parts you want checked.",
      inputSchema: validateEtsyListingInput,
    },
    async (args) => run(() => validateEtsyListing(args)),
  );

  server.registerTool(
    "prepare_print_file",
    {
      description:
        "Turn a design image into a print-ready PNG for a print-on-demand preset (Printify, Printful, Amazon Merch, " +
        "or your own custom_presets.json): exact pixel size, DPI metadata, transparent canvas. Can make a " +
        "solid-colour background transparent and trims the empty border first. Reads and writes files on this computer; " +
        "never overwrites the source.",
      inputSchema: preparePrintFileInput,
    },
    async (args) => {
      try {
        return textResult(await preparePrintFile(args));
      } catch (error) {
        return textResult(error instanceof Error ? error.message : String(error), true);
      }
    },
  );

  server.registerTool(
    "prepare_print_folder",
    {
      description:
        "Run prepare_print_file on every image in a folder, for one or several presets at once. Files are processed " +
        "one by one, one failure does not stop the run, existing outputs are skipped unless overwrite is true, " +
        "and the result lists every file with its status. Sub-folders are not searched; at most 500 images per run.",
      inputSchema: preparePrintFolderInput,
    },
    async (args) => {
      try {
        return textResult(await preparePrintFolder(args));
      } catch (error) {
        return textResult(error instanceof Error ? error.message : String(error), true);
      }
    },
  );

  return server;
}
