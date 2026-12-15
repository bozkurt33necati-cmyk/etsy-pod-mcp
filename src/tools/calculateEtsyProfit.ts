import { z } from "zod";
import { getCountryFees, getGlobalFees } from "../fees.js";

const money = z.number().finite().min(0);

export const calculateEtsyProfitInput = z.object({
  country: z
    .string()
    .default("US")
    .describe("Seller's Etsy Payments country, ISO 3166-1 alpha-2 (e.g. US, GB, DE, TR)."),
  item_price: money.describe("Listed item price, before any sale discount."),
  discount_percent: z.number().finite().min(0).max(100).default(0).describe("Sale or coupon discount, e.g. 40."),
  shipping_charged: money.default(0).describe("Shipping the buyer pays you (not your cost)."),
  production_cost: money.default(0).describe("What the print-on-demand provider charges for the product."),
  shipping_cost: money.default(0).describe("What the print-on-demand provider charges you for shipping."),
  offsite_ads: z
    .enum(["none", "15", "12"])
    .default("none")
    .describe(
      'Etsy Offsite Ads fee on this order: "15" (shops under $10,000 in the past 365 days), "12" (at or above), or "none".',
    ),
  include_listing_fee: z
    .boolean()
    .default(true)
    .describe("Charge one $0.20 listing/renewal fee per sale."),
  order_type: z
    .enum(["domestic", "international"])
    .default("domestic")
    .describe("Matters only in countries with separate international payment processing rates (AU, CA, NZ)."),
  currency: z
    .string()
    .regex(/^[A-Za-z]{3}$/)
    .optional()
    .describe("Currency of every amount you pass in. Defaults to the country's usual currency."),
  fx_rates: z
    .record(z.string(), z.number().positive())
    .optional()
    .describe(
      'Needed only when a fee is published in another currency (the $0.20 listing fee and $100 Offsite Ads cap are in USD). ' +
        'Units of `currency` per 1 unit of the foreign currency, e.g. {"USD": 0.8} when currency is GBP.',
    ),
});

export type CalculateEtsyProfitInput = z.input<typeof calculateEtsyProfitInput>;

const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

function convert(amount: number, from: string, to: string, fx: Record<string, number> | undefined): number {
  if (from === to) return amount;
  const rate = fx?.[from];
  if (rate === undefined) {
    throw new Error(`A fee is published in ${from} but your amounts are in ${to}. Pass fx_rates: {"${from}": <${to} per 1 ${from}>}.`);
  }
  return amount * rate;
}

export function calculateEtsyProfit(rawInput: CalculateEtsyProfitInput) {
  const input = calculateEtsyProfitInput.parse(rawInput);
  const fees = getCountryFees(input.country);
  const global = getGlobalFees();
  const currency = (input.currency ?? fees.currency).toUpperCase();
  const fx = input.fx_rates
    ? Object.fromEntries(Object.entries(input.fx_rates).map(([code, rate]) => [code.toUpperCase(), rate]))
    : undefined;

  const salePrice = input.item_price * (1 - input.discount_percent / 100);
  const orderTotal = salePrice + input.shipping_charged;

  const processing =
    input.order_type === "international" && fees.paymentProcessingInternational
      ? fees.paymentProcessingInternational
      : fees.paymentProcessing;

  const listing = input.include_listing_fee ? convert(global.listingFeeUsd, "USD", currency, fx) : 0;
  const transaction = orderTotal * global.transactionFeeRate;
  const paymentProcessing = orderTotal * processing.rate + convert(processing.fixed, processing.currency, currency, fx);
  const regulatory = orderTotal * fees.regulatoryOperatingFeeRate;
  const offsiteRate = input.offsite_ads === "none" ? 0 : Number(input.offsite_ads) / 100;
  const offsite =
    offsiteRate === 0
      ? 0
      : Math.min(orderTotal * offsiteRate, convert(global.offsiteAds.capPerOrderUsd, "USD", currency, fx));

  const feeLines = {
    listing: round2(listing),
    transaction: round2(transaction),
    payment_processing: round2(paymentProcessing),
    regulatory_operating: round2(regulatory),
    offsite_ads: round2(offsite),
  };
  const totalFees = round2(Object.values(feeLines).reduce((sum, value) => sum + value, 0));
  const netProfit = round2(orderTotal - totalFees - input.production_cost - input.shipping_cost);

  return {
    country: fees.country,
    currency,
    sale_price: round2(salePrice),
    shipping_revenue: round2(input.shipping_charged),
    order_total: round2(orderTotal),
    etsy_fees: { ...feeLines, total: totalFees },
    costs: {
      production: round2(input.production_cost),
      shipping: round2(input.shipping_cost),
      total: round2(input.production_cost + input.shipping_cost),
    },
    net_profit: netProfit,
    margin_percent: orderTotal > 0 ? round2((netProfit / orderTotal) * 100) : 0,
    fee_data_verified: fees.lastVerified < global.lastVerified ? fees.lastVerified : global.lastVerified,
    notes: [
      "Margin is net profit divided by the order total (item after discount plus shipping charged).",
      "Not modeled: VAT on fees, the 2.5% currency conversion fee, sales tax collected by Etsy, deposit fees, Etsy Ads, shipping labels bought on Etsy.",
    ],
  };
}
