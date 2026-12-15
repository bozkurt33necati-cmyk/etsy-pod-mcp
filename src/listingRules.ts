import { readFileSync } from "node:fs";
import { z } from "zod";

const sources = z.array(z.string().url()).min(1);

export const listingRulesSchema = z.object({
  title: z.object({
    maxCharacters: z.number().int().positive(),
    recommendedMaxWords: z.number().int().positive(),
    subjectiveWords: z.array(z.string().min(1)),
    sources,
    notes: z.string(),
  }),
  tags: z.object({
    maxCount: z.number().int().positive(),
    maxCharacters: z.number().int().positive(),
    allowedPattern: z.string().min(1),
    sources,
    notes: z.string(),
  }),
  variations: z.object({
    optionMinCharacters: z.number().int().positive(),
    optionMaxCharacters: z.number().int().positive(),
    /** false when the limit is a project rule that no official Etsy page confirms. */
    verified: z.boolean(),
    sources,
    notes: z.string(),
  }),
  personalization: z.object({
    maxQuestions: z.number().int().positive(),
    questionTextMinCharacters: z.number().int().positive(),
    questionTextMaxCharacters: z.number().int().positive(),
    instructionsMaxCharacters: z.number().int().positive(),
    textInputMaxAllowedCharacters: z.object({ min: z.number().int(), max: z.number().int() }),
    dropdownOptions: z.object({
      minCount: z.number().int().positive(),
      maxCount: z.number().int().positive(),
      labelMinCharacters: z.number().int().positive(),
      labelMaxCharacters: z.number().int().positive(),
    }),
    sources,
    notes: z.string(),
  }),
  lastVerified: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export type ListingRules = z.infer<typeof listingRulesSchema>;

let cached: ListingRules | undefined;

export function getListingRules(): ListingRules {
  if (!cached) {
    const raw = JSON.parse(readFileSync(new URL("../data/listing-rules.json", import.meta.url), "utf8"));
    const parsed = listingRulesSchema.safeParse(raw);
    if (!parsed.success) throw new Error(`Invalid data/listing-rules.json: ${parsed.error.message}`);
    cached = parsed.data;
  }
  return cached;
}
