# etsy-pod-mcp

An open-source [MCP](https://modelcontextprotocol.io) server with tools for Etsy and print-on-demand (POD) sellers. It works with Claude Desktop, Claude Code, Cursor, Codex and any other MCP client.

> Status: **v0.4** — five tools. See the [roadmap](#roadmap).

## Tools

| Tool | What it does |
| --- | --- |
| `calculate_etsy_profit` | Net profit and margin for one order: country-based Etsy fees (59 countries), a sale discount, shipping income, optional Offsite Ads (15% / 12%), and POD production + shipping cost. |
| `parse_us_address` | Splits a raw US address into the fields manual order forms ask for (Printify, Printful, Gelato, USPS, UPS). Runs locally; nothing is stored or sent. |
| `validate_etsy_listing` | Checks a listing draft against Etsy's limits (title, 13 tags, variation options, personalization questions) and returns errors plus improvement advice. |
| `prepare_print_file` | Turns a design image into a print-ready PNG for a POD preset: exact pixel size, DPI metadata, transparent canvas, optional solid-colour background removal. |
| `prepare_print_folder` | Runs `prepare_print_file` on every image in a folder, for one or several presets at once, and reports each file. |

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

### `validate_etsy_listing`

Pass any of `title`, `tags`, `variations`, `personalization`; only what you pass is checked.

```json
{
  "title": "Floral Suncatcher Window Decoration Mother's Day Gift",
  "tags": ["floral suncatcher", "window decor", "mother's day gift"],
  "variations": [{ "name": "Size", "options": ["Small", "Medium", "Large"] }],
  "personalization": [
    { "type": "text_input", "title": "Name to engrave", "instructions": "Up to 12 letters.", "max_characters": 12 },
    { "type": "dropdown", "title": "Color", "options": ["Red", "Blue"] }
  ]
}
```

- **Errors** are limits Etsy enforces: a title over 140 characters, more than 13 tags, tags over 20 characters or with invalid characters, duplicate tags, personalization titles over 45 characters, instructions over 120, dropdown labels outside 1-20 characters, and similar.
- **Improvements** are advice and never block publishing: more than 14 words in the title, repeated or subjective words, unused tag slots, single-word tags.
- Limits live in [`data/listing-rules.json`](data/listing-rules.json) with their sources. The 1-20 character limit for variation options is a project rule that no official Etsy page confirms yet, and the tool says so in its notes.
- Personalization file-upload questions are not checked yet.

### `prepare_print_file`

```json
{
  "input_path": "C:/designs/rose.png",
  "preset": "printify-apparel-front",
  "remove_background": true,
  "padding_percent": 5
}
```

It writes `rose-printify-apparel-front.png` next to the source (or to `output_path`). The source file is never changed, and an existing output is only replaced with `overwrite: true`.

| Preset id | Size | Confirmed by an official page? |
| --- | --- | --- |
| `printify-apparel-front` | 4500 x 5400 px, 300 DPI | yes (Printify) |
| `printful-apparel-front` | 4500 x 5400 px, 300 DPI | DPI and PNG yes; size from third-party guides |
| `amazon-merch-tshirt` | 4500 x 5400 px, 300 DPI | no; Amazon's guide needs a seller sign-in |

The result lists `verified` for the preset, so you can see which ones to double-check. Gelato has no preset yet because no official size could be found; add one yourself (below) or send a pull request.

- `fit: "contain"` (default) trims the empty border, scales the whole design into the print area and centres it. `fit: "cover"` fills the area and crops the overflow.
- `remove_background` floods inwards from the image border, so same-coloured areas inside the artwork (white eyes, light glass) are kept. It needs a **solid-colour background**: it detects the colour from the corners or takes `background_color`, and it refuses to guess when the corners disagree. It does not cut out photos or gradients; that needs an ML model, which this project does not bundle.
- Small sources are enlarged, and the result warns about the real resolution (`effective_dpi`) when it drops below what printers want.
- **Your own presets:** put a `custom_presets.json` in the folder you run the server from, or pass `custom_presets_file`:

```json
{ "presets": [{ "id": "gelato-poster-50x70", "name": "Gelato poster 50x70 cm", "width_px": 5906, "height_px": 8268, "dpi": 300 }] }
```

A custom preset with the same id as a built-in one replaces it.

### `prepare_print_folder`

```json
{
  "input_dir": "C:/designs/spring",
  "presets": ["printify-apparel-front", "amazon-merch-tshirt"],
  "remove_background": true
}
```

Takes the same options as `prepare_print_file`, plus `presets` (a list) and `output_dir` (default: a `print-ready` folder inside `input_dir`).

- Files are named `<image>-<preset>.png` and processed one at a time, so memory stays low on small computers.
- One broken image does not stop the run; the result lists every file as `ok`, `skipped` or `error`, with the reason.
- Existing outputs are skipped unless `overwrite: true`, so repeating a run after adding new designs only does the new ones.
- Sub-folders are not searched, and a run is limited to 500 images.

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

- **v0.1** — `calculate_etsy_profit`, `parse_us_address`
- **v0.2** — `validate_etsy_listing`
- **v0.3** — `prepare_print_file`
- **v0.4** — `prepare_print_folder` and contributor guides for new platforms and countries (this release)

## Development

```bash
npm install
npm run build
npm test
```

Contributions are welcome — adding a country or a supplier is mostly a JSON file. See [CONTRIBUTING.md](CONTRIBUTING.md), [adding a country](docs/adding-a-country.md) and [adding a platform](docs/adding-a-platform.md).

## Disclaimer

Fee data is copied from Etsy's public help pages and can change. Check the `lastVerified` date in each country file and compare with Etsy before making pricing decisions. This project is not affiliated with Etsy, Printify, Printful, Gelato or Amazon.

## License

[MIT](LICENSE)
