# Adding or updating a country fee template

A country is one JSON file in `data/fees/`, named after its lowercase ISO 3166-1 alpha-2 code (`data/fees/pl.json` for Poland). No code changes are needed.

## 1. Find the numbers on official Etsy pages

| What | Where |
| --- | --- |
| Payment processing rate and fixed fee, per country | [What are Payment Processing Fees for Selling on Etsy?](https://help.etsy.com/hc/en-us/articles/115015628847-What-are-Payment-Processing-Fees-for-Selling-on-Etsy) |
| Regulatory operating fee, per country | [What is a Regulatory Operating Fee?](https://help.etsy.com/hc/en-us/articles/1500011073202-What-is-a-Regulatory-Operating-Fee) |
| Listing fee, 6.5% transaction fee, Offsite Ads (the same everywhere) | [What are the Fees and Taxes for Selling on Etsy?](https://help.etsy.com/hc/en-us/articles/115014483627-What-are-the-Fees-and-Taxes-for-Selling-on-Etsy), stored in `data/global.json` |

Do not use blogs, forums or fee calculators as a source. If the official pages disagree with each other, open an issue instead of guessing.

## 2. Create the file

```json
{
  "country": "PL",
  "name": "Poland",
  "currency": "EUR",
  "paymentProcessing": { "rate": 0.04, "fixed": 0.3, "currency": "EUR" },
  "regulatoryOperatingFeeRate": 0,
  "sources": [
    "https://help.etsy.com/hc/en-us/articles/115015628847-What-are-Payment-Processing-Fees-for-Selling-on-Etsy",
    "https://help.etsy.com/hc/en-us/articles/1500011073202-What-is-a-Regulatory-Operating-Fee"
  ],
  "lastVerified": "2026-12-15"
}
```

- `country` is the uppercase ISO code and must match the file name.
- `currency` is the currency the seller's amounts are usually in. `paymentProcessing.currency` is the currency of the fixed fee as Etsy publishes it; the two can differ (Japan's fixed fee is in USD).
- Rates are fractions: 4% is `0.04`, 1.14% is `0.0114`.
- `regulatoryOperatingFeeRate` is `0` for countries that are not in Etsy's regulatory fee list.
- `lastVerified` is the day you checked the pages, as `YYYY-MM-DD`.

### Different rate for international orders

When the table has separate rows for domestic and international orders (Australia, Canada and New Zealand today), keep the domestic row in `paymentProcessing` and add the other as `paymentProcessingInternational`:

```json
"paymentProcessing": { "rate": 0.03, "fixed": 0.25, "currency": "CAD" },
"paymentProcessingInternational": { "rate": 0.04, "fixed": 0.25, "currency": "CAD" },
```

## 3. Check it

```bash
npm test
```

`tests/fees.test.ts` validates every template against the schema in `src/fees.ts`, so a wrong code, a missing source or a bad date fails right away. If you add a country that has a regulatory fee, also update the expected list in that test.

## 4. Open the pull request

State which pages you read and on which day. Changing only the numbers of an existing country (because Etsy changed them) is just as welcome: update the numbers and `lastVerified` together.
