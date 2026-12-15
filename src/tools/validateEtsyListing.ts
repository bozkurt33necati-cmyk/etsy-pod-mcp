import { z } from "zod";
import { getListingRules } from "../listingRules.js";

const personalizationQuestion = z.object({
  type: z.enum(["text_input", "dropdown"]).describe("Question type. Upload questions are not checked yet."),
  title: z.string().describe("The question the buyer sees (Etsy's question_text)."),
  instructions: z.string().optional().describe("Help text under the question. Not allowed for dropdowns."),
  max_characters: z.number().int().optional().describe("Character limit for the buyer's answer. Required for text_input."),
  options: z.array(z.string()).optional().describe("Dropdown choices. Required for dropdown."),
});

export const validateEtsyListingInput = z.object({
  title: z.string().optional().describe("Listing title."),
  tags: z.array(z.string()).optional().describe("Listing tags."),
  variations: z
    .array(z.object({ name: z.string().min(1), options: z.array(z.string()) }))
    .optional()
    .describe('Variations, for example [{"name": "Size", "options": ["S", "M", "L"]}].'),
  personalization: z.array(personalizationQuestion).optional().describe("Personalization questions."),
});

export type ValidateEtsyListingInput = z.input<typeof validateEtsyListingInput>;

export interface Issue {
  field: string;
  code: string;
  message: string;
}

const length = (value: string): number => Array.from(value).length;
const wordCount = (value: string): number => value.split(/\s+/).filter(Boolean).length;
const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? "" : "s"}`;
const STARTS_ALNUM = /^[\p{L}\p{N}]/u;
const SHOUTING_WORD = /(?<![\p{L}\p{N}])\p{Lu}{3,}/gu;

export function validateEtsyListing(rawInput: ValidateEtsyListingInput) {
  const input = validateEtsyListingInput.parse(rawInput);
  const rules = getListingRules();
  const errors: Issue[] = [];
  const improvements: Issue[] = [];
  const error = (field: string, code: string, message: string) => errors.push({ field, code, message });
  const improve = (field: string, code: string, message: string) => improvements.push({ field, code, message });

  if (input.title !== undefined) {
    const title = input.title.trim();
    const chars = length(title);
    const words = wordCount(title);
    if (chars === 0) error("title", "title_empty", "The title is empty.");
    if (chars > rules.title.maxCharacters) {
      error("title", "title_too_long", `The title has ${chars} characters; Etsy allows ${rules.title.maxCharacters}.`);
    }
    if (words > rules.title.recommendedMaxWords) {
      improve(
        "title",
        "title_many_words",
        `The title has ${plural(words, "word")}; ${rules.title.recommendedMaxWords} or fewer reads better in search results.`,
      );
    }
    const seen = new Map<string, number>();
    for (const word of title.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []) {
      seen.set(word, (seen.get(word) ?? 0) + 1);
    }
    const repeated = [...seen].filter(([, count]) => count > 1).map(([word]) => word);
    if (repeated.length > 0) {
      improve("title", "title_repetition", `Repeated words: ${repeated.join(", ")}. Etsy advises avoiding repetition.`);
    }
    const subjective = rules.title.subjectiveWords.filter((word) =>
      new RegExp(`(?<![\\p{L}\\p{N}])${word}(?![\\p{L}\\p{N}])`, "iu").test(title),
    );
    if (subjective.length > 0) {
      improve("title", "title_subjective_words", `Subjective words: ${subjective.join(", ")}. Describe the item instead.`);
    }
    if (/\$\s?\d|free shipping/i.test(title)) {
      improve("title", "title_price_or_shipping", "Price and shipping details do not belong in the title.");
    }
  }

  if (input.tags !== undefined) {
    const tags = input.tags.map((tag) => tag.trim());
    const allowed = new RegExp(rules.tags.allowedPattern, "u");
    if (tags.length > rules.tags.maxCount) {
      error("tags", "too_many_tags", `There are ${tags.length} tags; Etsy allows ${rules.tags.maxCount}.`);
    }
    const seen = new Set<string>();
    tags.forEach((tag, index) => {
      const field = `tags[${index}]`;
      if (tag === "") return error(field, "tag_empty", "The tag is empty.");
      if (length(tag) > rules.tags.maxCharacters) {
        error(field, "tag_too_long", `"${tag}" has ${length(tag)} characters; the limit is ${rules.tags.maxCharacters}.`);
      }
      if (!allowed.test(tag)) {
        error(field, "tag_invalid_characters", `"${tag}" must use only letters, numbers and spaces; ' and - are allowed inside a tag, not at the start.`);
      }
      const key = tag.toLowerCase();
      if (seen.has(key)) error(field, "tag_duplicate", `"${tag}" is used more than once.`);
      seen.add(key);
    });
    if (tags.length < rules.tags.maxCount) {
      improve("tags", "unused_tag_slots", `Only ${tags.length} of ${rules.tags.maxCount} tags are used; each unused slot is a missed search match.`);
    }
    const singleWords = tags.filter((tag) => tag !== "" && wordCount(tag) === 1);
    if (singleWords.length > 0) {
      improve("tags", "single_word_tags", `Short phrases usually match more searches than single words: ${singleWords.join(", ")}.`);
    }
  }

  input.variations?.forEach((variation, v) => {
    const seen = new Set<string>();
    variation.options.forEach((option, o) => {
      const field = `variations[${v}].options[${o}]`;
      const value = option.trim();
      const chars = length(value);
      if (chars < rules.variations.optionMinCharacters || chars > rules.variations.optionMaxCharacters) {
        error(
          field,
          "variation_option_length",
          `"${value}" has ${chars} characters; options need ${rules.variations.optionMinCharacters}-${rules.variations.optionMaxCharacters}.`,
        );
      }
      if (seen.has(value.toLowerCase())) error(field, "variation_option_duplicate", `"${value}" is listed twice in "${variation.name}".`);
      seen.add(value.toLowerCase());
    });
  });

  const p = rules.personalization;
  if (input.personalization !== undefined) {
    if (input.personalization.length > p.maxQuestions) {
      error("personalization", "too_many_questions", `There are ${input.personalization.length} questions; Etsy allows ${p.maxQuestions}.`);
    }
    const textRule = (field: string, label: string, value: string) => {
      if (!STARTS_ALNUM.test(value)) error(field, "must_start_alphanumeric", `The ${label} must begin with a letter or number.`);
      if ((value.match(SHOUTING_WORD) ?? []).length > 1) {
        error(field, "too_many_capitalized_words", `The ${label} has more than one word starting with 3 or more capital letters.`);
      }
    };
    input.personalization.forEach((question, q) => {
      const base = `personalization[${q}]`;
      const title = question.title.trim();
      const chars = length(title);
      if (chars < p.questionTextMinCharacters || chars > p.questionTextMaxCharacters) {
        error(`${base}.title`, "question_title_length", `The title has ${chars} characters; it must be ${p.questionTextMinCharacters}-${p.questionTextMaxCharacters}.`);
      }
      if (chars > 0) textRule(`${base}.title`, "title", title);

      const instructions = question.instructions?.trim() ?? "";
      if (instructions !== "") {
        if (question.type === "dropdown") {
          error(`${base}.instructions`, "dropdown_instructions", "Dropdown questions cannot have instructions.");
        }
        if (length(instructions) > p.instructionsMaxCharacters) {
          error(`${base}.instructions`, "instructions_too_long", `The instructions have ${length(instructions)} characters; the limit is ${p.instructionsMaxCharacters}.`);
        }
        textRule(`${base}.instructions`, "instructions", instructions);
      }

      if (question.type === "text_input") {
        const { min, max } = p.textInputMaxAllowedCharacters;
        if (question.max_characters === undefined) {
          error(`${base}.max_characters`, "max_characters_required", "Text input questions need max_characters.");
        } else if (question.max_characters < min || question.max_characters > max) {
          error(`${base}.max_characters`, "max_characters_range", `max_characters must be ${min}-${max}.`);
        }
        if (question.options?.length) error(`${base}.options`, "options_not_allowed", "Text input questions cannot have options.");
      } else {
        const rule = p.dropdownOptions;
        const options = (question.options ?? []).map((option) => option.trim());
        if (options.length < rule.minCount || options.length > rule.maxCount) {
          error(`${base}.options`, "dropdown_option_count", `A dropdown needs ${rule.minCount}-${rule.maxCount} options; there are ${options.length}.`);
        }
        const seen = new Set<string>();
        options.forEach((option, o) => {
          const field = `${base}.options[${o}]`;
          if (length(option) < rule.labelMinCharacters || length(option) > rule.labelMaxCharacters) {
            error(field, "dropdown_label_length", `"${option}" has ${length(option)} characters; labels need ${rule.labelMinCharacters}-${rule.labelMaxCharacters}.`);
          }
          if (seen.has(option.toLowerCase())) error(field, "dropdown_label_duplicate", `"${option}" is listed twice.`);
          seen.add(option.toLowerCase());
        });
        if (question.max_characters !== undefined) {
          error(`${base}.max_characters`, "max_characters_not_allowed", "Dropdown questions cannot have max_characters.");
        }
      }
    });
  }

  const checked = ["title", "tags", "variations", "personalization"].filter((key) => input[key as keyof typeof input] !== undefined);
  return {
    valid: errors.length === 0,
    checked,
    error_count: errors.length,
    errors,
    improvement_count: improvements.length,
    improvements,
    rules_verified: rules.lastVerified,
    notes: [
      "Errors are limits Etsy enforces. Improvements are advice and never block publishing.",
      ...(rules.variations.verified || input.variations === undefined
        ? []
        : ["The 1-20 character limit for variation options is a project rule; no official Etsy page confirms it."]),
    ],
  };
}
