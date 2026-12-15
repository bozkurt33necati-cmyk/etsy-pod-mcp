import { describe, expect, it } from "vitest";
import { getListingRules } from "../src/listingRules.js";
import { validateEtsyListing } from "../src/tools/validateEtsyListing.js";

const codes = (issues: { code: string }[]) => issues.map((issue) => issue.code);
const goodTags = Array.from({ length: 13 }, (_, i) => `floral gift ${i + 1}`);

describe("validate_etsy_listing", () => {
  it("accepts a clean listing", () => {
    const result = validateEtsyListing({
      title: "Floral Suncatcher Window Decoration Mother's Day Gift",
      tags: goodTags,
      variations: [{ name: "Size", options: ["Small", "Medium", "Large"] }],
      personalization: [
        { type: "text_input", title: "Name to engrave", instructions: "Up to 12 letters.", max_characters: 12 },
        { type: "dropdown", title: "Color", options: ["Red", "Blue"] },
      ],
    });
    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
    expect(result.checked).toEqual(["title", "tags", "variations", "personalization"]);
  });

  it("flags a title over 140 characters as an error", () => {
    const result = validateEtsyListing({ title: "word ".repeat(30).trim() });
    expect(codes(result.errors)).toContain("title_too_long");
    expect(result.valid).toBe(false);
  });

  it("treats more than 14 words as advice, not an error", () => {
    const result = validateEtsyListing({ title: "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen" });
    expect(result.errors).toEqual([]);
    expect(codes(result.improvements)).toContain("title_many_words");
  });

  it("suggests fixes for repetition, subjective words and price talk", () => {
    const result = validateEtsyListing({ title: "Perfect gift gift for mom free shipping" });
    expect(codes(result.improvements)).toEqual(
      expect.arrayContaining(["title_repetition", "title_subjective_words", "title_price_or_shipping"]),
    );
  });

  it("rejects too many, long, duplicate and badly formed tags", () => {
    const result = validateEtsyListing({
      tags: [...goodTags, "Floral Gift 1", "this tag is far too long", "-dash", "bad!"],
    });
    expect(codes(result.errors)).toEqual(
      expect.arrayContaining(["too_many_tags", "tag_duplicate", "tag_too_long", "tag_invalid_characters"]),
    );
  });

  it("allows apostrophes and hyphens inside a tag", () => {
    expect(validateEtsyListing({ tags: ["mother's day", "tie-dye"] }).errors).toEqual([]);
  });

  it("reports unused tag slots and single-word tags as improvements", () => {
    const result = validateEtsyListing({ tags: ["gift", "floral decor"] });
    expect(codes(result.improvements)).toEqual(expect.arrayContaining(["unused_tag_slots", "single_word_tags"]));
  });

  it("checks variation option length and duplicates", () => {
    const result = validateEtsyListing({
      variations: [{ name: "Color", options: ["Red", "red", "An extremely long option", ""] }],
    });
    expect(codes(result.errors)).toEqual(
      expect.arrayContaining(["variation_option_length", "variation_option_duplicate"]),
    );
    expect(result.notes.join(" ")).toMatch(/project rule/);
  });

  it("enforces personalization limits: 45-character title, 120-character instructions", () => {
    const result = validateEtsyListing({
      personalization: [
        {
          type: "text_input",
          title: "x".repeat(46),
          instructions: "y".repeat(121),
          max_characters: 5000,
        },
      ],
    });
    expect(codes(result.errors)).toEqual(
      expect.arrayContaining(["question_title_length", "instructions_too_long", "max_characters_range"]),
    );
  });

  it("applies the personalization text rules", () => {
    const result = validateEtsyListing({
      personalization: [{ type: "text_input", title: "(name) FIRST LAST", max_characters: 10 }],
    });
    expect(codes(result.errors)).toEqual(
      expect.arrayContaining(["must_start_alphanumeric", "too_many_capitalized_words"]),
    );
  });

  it("checks dropdown rules", () => {
    const result = validateEtsyListing({
      personalization: [
        { type: "dropdown", title: "Size", instructions: "Pick one", max_characters: 5, options: ["A", "a", "z".repeat(21)] },
        { type: "dropdown", title: "Empty" },
      ],
    });
    expect(codes(result.errors)).toEqual(
      expect.arrayContaining([
        "dropdown_instructions",
        "max_characters_not_allowed",
        "dropdown_label_duplicate",
        "dropdown_label_length",
        "dropdown_option_count",
      ]),
    );
  });

  it("requires max_characters for text input and limits the question count", () => {
    const question = { type: "text_input" as const, title: "Name" };
    const result = validateEtsyListing({ personalization: Array.from({ length: 6 }, () => question) });
    expect(codes(result.errors)).toEqual(expect.arrayContaining(["too_many_questions", "max_characters_required"]));
  });

  it("checks nothing when nothing is passed", () => {
    const result = validateEtsyListing({});
    expect(result.checked).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it("rules file records its sources and verification state", () => {
    const rules = getListingRules();
    expect(rules.title.maxCharacters).toBe(140);
    expect(rules.tags.maxCount).toBe(13);
    expect(rules.tags.maxCharacters).toBe(20);
    expect(rules.personalization.questionTextMaxCharacters).toBe(45);
    expect(rules.personalization.instructionsMaxCharacters).toBe(120);
    expect(rules.variations.verified).toBe(false);
  });
});
