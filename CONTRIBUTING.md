# Contributing

Thanks for helping! The project is small on purpose: tools live in `src/tools`, data lives in `data/`.

```bash
npm install
npm run build
npm test
```

Open a pull request when `npm test` passes. Keep PRs focused on one change.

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

Platform presets arrive with `prepare_print_file` in v0.3 as JSON files, and the format will be documented here when that tool lands. Until then, please open an issue describing the platform's print-area sizes, DPI and background requirements, with a link to its official spec.

## Style

- Everything in the repository is written in English: code, comments, docs, JSON and commit messages.
- Short imperative commit messages, for example `Add Poland fee template`.
- TypeScript strict mode; no new dependency without a reason in the PR.
