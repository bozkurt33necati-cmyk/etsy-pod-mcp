import { readdirSync, readFileSync } from "node:fs";
import { z } from "zod";

const currencyCode = z.string().regex(/^[A-Z]{3}$/, "must be a 3-letter uppercase currency code");

const processingFee = z.object({
  rate: z.number().min(0).max(1),
  fixed: z.number().min(0),
  currency: currencyCode,
});

export const countryFeesSchema = z.object({
  country: z.string().regex(/^[A-Z]{2}$/, "must be an ISO 3166-1 alpha-2 code"),
  name: z.string().min(1),
  /** Currency used when the caller does not pass one. */
  currency: currencyCode,
  paymentProcessing: processingFee,
  /** Only for countries where Etsy publishes a separate rate for international orders. */
  paymentProcessingInternational: processingFee.optional(),
  regulatoryOperatingFeeRate: z.number().min(0).max(1),
  sources: z.array(z.string().url()).min(1),
  lastVerified: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "must be YYYY-MM-DD"),
});

export const globalFeesSchema = z.object({
  listingFeeUsd: z.number().min(0),
  transactionFeeRate: z.number().min(0).max(1),
  offsiteAds: z.object({
    rateBelowThreshold: z.number().min(0).max(1),
    rateAtOrAboveThreshold: z.number().min(0).max(1),
    thresholdUsd: z.number().min(0),
    capPerOrderUsd: z.number().min(0),
  }),
  sources: z.array(z.string().url()).min(1),
  lastVerified: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export type CountryFees = z.infer<typeof countryFeesSchema>;
export type GlobalFees = z.infer<typeof globalFeesSchema>;

// Works from both src/ (tests) and dist/ (published package): data/ sits next to them.
const DATA_DIR = new URL("../data/", import.meta.url);
const cache = new Map<string, CountryFees>();

function readJson(url: URL): unknown {
  return JSON.parse(readFileSync(url, "utf8"));
}

export function getGlobalFees(): GlobalFees {
  const url = new URL("global.json", DATA_DIR);
  return globalFeesSchema.parse(readJson(url));
}

export function listCountries(): string[] {
  return readdirSync(new URL("fees/", DATA_DIR))
    .filter((file) => file.endsWith(".json"))
    .map((file) => file.slice(0, -5).toUpperCase())
    .sort();
}

export function getCountryFees(country: string): CountryFees {
  const code = country.trim().toUpperCase();
  const cached = cache.get(code);
  if (cached) return cached;
  if (!/^[A-Z]{2}$/.test(code) || !listCountries().includes(code)) {
    throw new Error(
      `No fee template for country "${country}". Available: ${listCountries().join(", ")}. ` +
        "See CONTRIBUTING.md to add one.",
    );
  }
  const file = `fees/${code.toLowerCase()}.json`;
  const parsed = countryFeesSchema.safeParse(readJson(new URL(file, DATA_DIR)));
  if (!parsed.success) {
    throw new Error(`Invalid fee template data/${file}: ${parsed.error.message}`);
  }
  if (parsed.data.country !== code) {
    throw new Error(`Invalid fee template data/${file}: "country" is ${parsed.data.country}, expected ${code}`);
  }
  cache.set(code, parsed.data);
  return parsed.data;
}
