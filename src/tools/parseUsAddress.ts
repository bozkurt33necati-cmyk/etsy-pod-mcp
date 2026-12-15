import { z } from "zod";

export const parseUsAddressInput = z.object({
  address: z
    .string()
    .min(1)
    .max(1000)
    .describe("Raw US shipping address, multi-line or comma separated. Name, phone and country lines are optional."),
});

const STATES: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado",
  CT: "Connecticut", DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia",
  HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky",
  LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota",
  MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire",
  NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota",
  OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina",
  SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia",
  WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
  // Territories and military mail codes that US carriers and POD forms accept.
  AS: "American Samoa", GU: "Guam", MP: "Northern Mariana Islands", PR: "Puerto Rico",
  VI: "U.S. Virgin Islands", AA: "Armed Forces Americas", AE: "Armed Forces Europe", AP: "Armed Forces Pacific",
};

const STATE_BY_NAME = new Map(Object.entries(STATES).map(([code, name]) => [name.toLowerCase(), code]));
STATE_BY_NAME.set("virgin islands", "VI");
STATE_BY_NAME.set("washington dc", "DC");
STATE_BY_NAME.set("washington d.c.", "DC");

const STATE_PATTERN = [
  ...Object.keys(STATES),
  ...Array.from(STATE_BY_NAME.keys()).map((name) => name.replace(/[.]/g, "\\.")),
].join("|");
const STATE_ZIP = new RegExp(`^(?:(.*?)[,\\s]+)?(${STATE_PATTERN})\\.?,?\\s+(\\d{5})(?:[-\\s](\\d{4}))?$`, "i");
const COUNTRY = /^(usa|u\.s\.a\.?|us|u\.s\.|united states(?: of america)?)$/i;
const PHONE = /^(?:phone|tel|mobile|cell)?[:\s]*(\+?1?[\s.-]*\(?\d{3}\)?[\s.-]*\d{3}[\s.-]*\d{4})$/i;
const UNIT = /^(.*?)[,\s]+((?:apt|apartment|unit|suite|ste|bldg|building|floor|fl|rm|room|lot|trlr|#)\b\.?\s*#?\s*[\w-]+.*)$/i;

function splitSegments(raw: string): string[] {
  const lines = raw.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.length > 1) return lines;
  return (lines[0] ?? "").split(",").map((part) => part.trim()).filter(Boolean);
}

export function parseUsAddress(rawInput: z.input<typeof parseUsAddressInput>) {
  const { address } = parseUsAddressInput.parse(rawInput);
  const warnings: string[] = [];
  let segments = splitSegments(address);

  let phoneDigits: string | null = null;
  segments = segments.filter((segment) => {
    const match = PHONE.exec(segment);
    if (!match || !match[1]) return true;
    phoneDigits = match[1].replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
    return false;
  });
  segments = segments.filter((segment) => !COUNTRY.test(segment));

  const index = segments.findIndex((segment) => STATE_ZIP.test(segment));
  if (index === -1) {
    return {
      ok: false as const,
      error: 'Could not find a "State ZIP" part (for example "Springfield, IL 62704").',
      warnings,
    };
  }
  const match = STATE_ZIP.exec(segments[index] as string) as RegExpExecArray;
  const stateInput = (match[2] as string).toLowerCase().replace(/\.$/, "");
  const stateCode = (stateInput.length === 2 ? stateInput.toUpperCase() : STATE_BY_NAME.get(stateInput)) as string;

  let city = match[1]?.trim() ?? "";
  let before = segments.slice(0, index);
  if (!city) {
    city = before.pop() ?? "";
  }
  if (!city) warnings.push("Could not find the city.");

  let name: string | null = null;
  if (before.length >= 2) {
    name = before.shift() as string;
  } else if (before.length === 1 && !/\d/.test(before[0] as string)) {
    name = before.shift() as string;
    warnings.push("No street line found after the name.");
  }

  let street = before.shift() ?? "";
  let unit = before.join(", ");
  const inline = UNIT.exec(street);
  if (inline && inline[1] && inline[2]) {
    street = inline[1].trim();
    unit = [inline[2].trim(), unit].filter(Boolean).join(", ");
  }
  if (!street) warnings.push("Could not find the street address.");
  if (!name) warnings.push("Could not find the recipient name.");
  if (!phoneDigits) warnings.push("No phone number found.");
  else if ((phoneDigits as string).length !== 10) warnings.push("Phone number does not have 10 digits.");

  const zip = match[4] ? `${match[3]}-${match[4]}` : (match[3] as string);
  return {
    ok: true as const,
    fields: {
      "Full name": name ?? "",
      "Phone number": phoneDigits ?? "",
      Country: "United States",
      State: `${stateCode} - ${STATES[stateCode]}`,
      City: city,
      "Street Address": street,
      "APT/Suite/Other": unit,
      Zipcode: zip,
    },
    warnings,
  };
}
