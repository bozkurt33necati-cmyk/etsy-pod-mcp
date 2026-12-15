# Contributing

Thanks for helping! The project is small on purpose: tools live in `src/tools`, data lives in `data/`.

```bash
npm install
npm run build
npm test
```

Open a pull request when `npm test` passes. Keep PRs focused on one change.

Step-by-step guides: [adding a country](docs/adding-a-country.md) and [adding a print-on-demand platform](docs/adding-a-platform.md). The short versions follow.

## Update or add a country fee template

Each country is one file: `data/fees/<iso2-lowercase>.json` (for example `data/fees/us.json`).

```json
{
  "country": "US",
  "name": "United States",
  "currency": "USD",
  "paymentProcessing": { "rate": 0.03, "fixed": 0.25, "currency": "USD" },
  "regulatoryOperatingFeeRate": 0,
  "sources": ["https://help.etsy.com/hc/en-us/articles/115015628847"],
  "lastVerified": "2026-12-15"
}
```

Rules:

1. Rates are fractions (`0.03` is 3%).
2. `sources` must be official Etsy pages that show the numbers, and `lastVerified` is the day you checked them (`YYYY-MM-DD`).
3. If Etsy publishes a different rate for international orders (as it does for AU, CA, NZ), add `paymentProcessingInternational`.
4. `data/global.json` holds fees that are the same everywhere (listing fee, 6.5% transaction fee, Offsite Ads).
5. Do not add numbers from blogs or calculators.

`tests/fees.test.ts` validates every file against the schema in `src/fees.ts`, so a typo fails CI.

## Update listing rules

Etsy's listing limits (title, tags, variations, personalization) live in `data/listing-rules.json`, validated by `src/listingRules.ts`. When Etsy changes a limit, edit the number there, update `lastVerified`, and keep an official Etsy page in `sources`. Set `"verified": false` for any limit you could not confirm on an official page.

## Add a tool

1. Create `src/tools/yourTool.ts` that exports a zod input schema and a pure function.
2. Register it in `src/server.ts` with `server.registerTool(...)`.
3. Add unit tests in `tests/` and add the tool name to the list in `tests/server.e2e.test.ts`.
4. Describe it in `README.md`.

## Add a print-on-demand supplier or platform

Presets are JSON files in `data/presets/`, one per platform:

```json
{
  "platform": "gelato",
  "presets": [
    {
      "id": "gelato-example",
      "name": "Gelato example product (W x H)",
      "width_px": 5906,
      "height_px": 8268,
      "dpi": 300,
      "verified": true,
      "sources": ["https://support.gelato.com/..."],
      "notes": "Where the numbers come from and what to double-check."
    }
  ]
}
```

1. `id` is lowercase letters, numbers and hyphens, starting with the platform name.
2. Size is in pixels. Take it from the platform's own template or help page and list that page in `sources`.
3. Set `"verified": true` only when an official page of the platform states the size. With third-party sources only, use `false` and say so in `notes`; the tool then warns users.
4. `tests/preparePrintFile.test.ts` checks every built-in preset for valid fields, unique ids and at least one source.

Users can also keep personal presets in a `custom_presets.json` without a pull request (see the README).

## Style

- Everything in the repository is written in English: code, comments, docs, JSON and commit messages.
- Short imperative commit messages, for example `Add Poland fee template`.
- TypeScript strict mode; no new dependency without a reason in the PR.
