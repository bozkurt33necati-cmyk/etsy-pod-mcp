import { describe, expect, it } from "vitest";
import { getCountryFees, getGlobalFees, listCountries } from "../src/fees.js";

describe("fee templates", () => {
  it("every file in data/fees is valid and named after its country", () => {
    const countries = listCountries();
    expect(countries.length).toBeGreaterThan(50);
    for (const code of countries) {
      expect(getCountryFees(code).country).toBe(code);
    }
  });

  it("includes the countries the project documents", () => {
    for (const code of ["US", "GB", "DE", "FR", "IT", "ES", "NL", "IE", "TR", "CA", "AU"]) {
      expect(listCountries()).toContain(code);
    }
  });

  it("global fees match Etsy's published structure", () => {
    const global = getGlobalFees();
    expect(global.transactionFeeRate).toBe(0.065);
    expect(global.listingFeeUsd).toBe(0.2);
    expect(global.offsiteAds.capPerOrderUsd).toBe(100);
  });

  it("only Etsy's regulatory-fee countries have a non-zero regulatory rate", () => {
    const withFee = listCountries().filter((code) => getCountryFees(code).regulatoryOperatingFeeRate > 0);
    expect(withFee).toEqual(["CA", "ES", "FR", "GB", "HU", "IT", "TR", "VN"]);
  });
});
