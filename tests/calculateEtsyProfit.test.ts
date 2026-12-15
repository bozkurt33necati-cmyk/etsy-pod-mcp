import { describe, expect, it } from "vitest";
import { calculateEtsyProfit } from "../src/tools/calculateEtsyProfit.js";

describe("calculate_etsy_profit", () => {
  it("US order without discount or ads", () => {
    const result = calculateEtsyProfit({ country: "US", item_price: 28, production_cost: 8, shipping_cost: 5.5 });
    expect(result.etsy_fees).toEqual({
      listing: 0.2,
      transaction: 1.82,
      payment_processing: 1.09,
      regulatory_operating: 0,
      offsite_ads: 0,
      total: 3.11,
    });
    expect(result.net_profit).toBe(11.39);
    expect(result.margin_percent).toBe(40.68);
  });

  it("applies a 40% discount, shipping revenue and 15% Offsite Ads", () => {
    const result = calculateEtsyProfit({
      country: "US",
      item_price: 28,
      discount_percent: 40,
      shipping_charged: 4,
      production_cost: 8,
      shipping_cost: 5.5,
      offsite_ads: "15",
    });
    expect(result.sale_price).toBe(16.8);
    expect(result.order_total).toBe(20.8);
    expect(result.etsy_fees.offsite_ads).toBe(3.12);
    expect(result.net_profit).toBe(1.76);
  });

  it("caps Offsite Ads at $100 per order", () => {
    const result = calculateEtsyProfit({ country: "US", item_price: 1000, offsite_ads: "15" });
    expect(result.etsy_fees.offsite_ads).toBe(100);
  });

  it("can leave out the listing fee", () => {
    const result = calculateEtsyProfit({ country: "US", item_price: 10, include_listing_fee: false });
    expect(result.etsy_fees.listing).toBe(0);
  });

  it("adds the regulatory operating fee and converts USD fees for the UK", () => {
    const result = calculateEtsyProfit({ country: "GB", item_price: 20, fx_rates: { USD: 0.8 } });
    expect(result.currency).toBe("GBP");
    expect(result.etsy_fees).toEqual({
      listing: 0.16,
      transaction: 1.3,
      payment_processing: 1,
      regulatory_operating: 0.1,
      offsite_ads: 0,
      total: 2.56,
    });
  });

  it("asks for an exchange rate instead of guessing", () => {
    expect(() => calculateEtsyProfit({ country: "GB", item_price: 20 })).toThrow(/fx_rates/);
  });

  it("uses the international processing rate where Etsy publishes one", () => {
    const domestic = calculateEtsyProfit({ country: "CA", item_price: 100, fx_rates: { USD: 1.4 } });
    const international = calculateEtsyProfit({
      country: "CA",
      item_price: 100,
      order_type: "international",
      fx_rates: { USD: 1.4 },
    });
    expect(international.etsy_fees.payment_processing - domestic.etsy_fees.payment_processing).toBe(1);
  });

  it("accepts lowercase country codes and rejects unknown ones", () => {
    expect(calculateEtsyProfit({ country: "us", item_price: 10 }).country).toBe("US");
    expect(() => calculateEtsyProfit({ country: "ZZ", item_price: 10 })).toThrow(/No fee template/);
  });

  it("rejects invalid numbers", () => {
    expect(() => calculateEtsyProfit({ item_price: -1 })).toThrow();
    expect(() => calculateEtsyProfit({ item_price: 10, discount_percent: 120 })).toThrow();
  });

  it("handles a zero order total", () => {
    expect(calculateEtsyProfit({ item_price: 0, include_listing_fee: false }).margin_percent).toBe(0);
  });
});
