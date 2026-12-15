# etsy-pod-mcp

An open-source [MCP](https://modelcontextprotocol.io) server with tools for Etsy and print-on-demand (POD) sellers. It works with Claude Desktop, Claude Code, Cursor, Codex and any other MCP client.

> Status: **v0.1** — two tools. See the [roadmap](#roadmap).

## Tools

| Tool | What it does |
| --- | --- |
| `calculate_etsy_profit` | Net profit and margin for one order: country-based Etsy fees (59 countries), a sale discount, shipping income, optional Offsite Ads (15% / 12%), and POD production + shipping cost. |
| `parse_us_address` | Splits a raw US address into the fields manual order forms ask for (Printify, Printful, Gelato, USPS, UPS). Runs locally; nothing is stored or sent. |

### `calculate_etsy_profit`

Example arguments:

```json
{
  "country": "US",
  "item_price": 28,
  "discount_percent": 40,
  "shipping_charged": 4,
  "production_cost": 8,
  "shipping_cost": 5.5,
  "offsite_ads": "15"
}
```

The result lists every fee line, total costs, `net_profit` and `margin_percent` (net profit ÷ order total).

- Fees come from the JSON files in [`data/fees`](data/fees). Each file records its source URLs and the date it was last checked against Etsy's help pages.
- Amounts are in the country's usual currency. Some fees are published in USD (listing fee, Offsite Ads cap); outside the US, pass `fx_rates` (for example `{"USD": 0.8}` when working in GBP) instead of letting the tool guess an exchange rate.
- Not modeled: VAT on fees, the 2.5% currency conversion fee, sales tax collected by Etsy, deposit fees, Etsy Ads, and shipping labels bought on Etsy.

### `parse_us_address`

Input: `{ "address": "John Smith\n123 Main St Apt 4B\nSpringfield, IL 62704\n+1 (555) 123-4567" }`

Output fields: `Full name`, `Phone number`, `Country`, `State` (`IL - Illinois`), `City`, `Street Address`, `APT/Suite/Other`, `Zipcode`. Anything it cannot find is left empty and reported in `warnings`, never guessed.

## Install

Requires Node.js 20 or newer. Until the package is published to npm, build it from source:

```bash
git clone https://github.com/bozkurt33necati-cmyk/etsy-pod-mcp.git
cd etsy-pod-mcp
npm install
npm run build
```

Then point your client at `node /absolute/path/to/etsy-pod-mcp/dist/index.js`.

Once published to npm, every client below can use `npx -y etsy-pod-mcp` instead.

### Claude Code

```bash
claude mcp add etsy-pod -- npx -y etsy-pod-mcp
```

### Claude Desktop, Cursor

Add this to `claude_desktop_config.json` (Claude Desktop) or `.cursor/mcp.json` (Cursor):

```json
{
  "mcpServers": {
    "etsy-pod": { "command": "npx", "args": ["-y", "etsy-pod-mcp"] }
  }
}
```

### Codex

```bash
codex mcp add etsy-pod -- npx -y etsy-pod-mcp
```

## Roadmap

- **v0.1** — `calculate_etsy_profit`, `parse_us_address` (this release)
- **v0.2** — `validate_etsy_listing` (title, tags, variations, personalization limits)
- **v0.3** — `prepare_print_file` (crop to POD presets, 300 DPI, transparent background)
- **v0.4** — batch folder processing and contributor guides for new platforms

## Development

```bash
npm install
npm run build
npm test
```

Contributions are welcome — adding a country or a supplier is mostly a JSON file. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Disclaimer

Fee data is copied from Etsy's public help pages and can change. Check the `lastVerified` date in each country file and compare with Etsy before making pricing decisions. This project is not affiliated with Etsy, Printify, Printful, Gelato or Amazon.

## License

[MIT](LICENSE)
