import { describe, expect, it } from "vitest";
import { parseUsAddress } from "../src/tools/parseUsAddress.js";

function fieldsOf(address: string) {
  const result = parseUsAddress({ address });
  if (!result.ok) throw new Error(result.error);
  return result;
}

describe("parse_us_address", () => {
  it("parses a multi-line address with phone and country", () => {
    const { fields, warnings } = fieldsOf(
      "John Smith\n123 Main St Apt 4B\nSpringfield, IL 62704\nUnited States\n+1 (555) 123-4567",
    );
    expect(fields).toEqual({
      "Full name": "John Smith",
      "Phone number": "5551234567",
      Country: "United States",
      State: "IL - Illinois",
      City: "Springfield",
      "Street Address": "123 Main St",
      "APT/Suite/Other": "Apt 4B",
      Zipcode: "62704",
    });
    expect(warnings).toEqual([]);
  });

  it("parses a single comma-separated line", () => {
    const { fields } = fieldsOf("Jane Doe, 456 Oak Avenue, Suite 200, Austin, TX 78701, USA");
    expect(fields["Full name"]).toBe("Jane Doe");
    expect(fields["Street Address"]).toBe("456 Oak Avenue");
    expect(fields["APT/Suite/Other"]).toBe("Suite 200");
    expect(fields.City).toBe("Austin");
    expect(fields.State).toBe("TX - Texas");
  });

  it("keeps a second street line as the unit and handles ZIP+4", () => {
    const { fields } = fieldsOf("Maria Garcia\n789 Pine Rd\nBldg C, Unit 12\nMiami FL 33101-1234");
    expect(fields["APT/Suite/Other"]).toBe("Bldg C, Unit 12");
    expect(fields.City).toBe("Miami");
    expect(fields.Zipcode).toBe("33101-1234");
  });

  it("accepts full state names and '#' units", () => {
    const { fields } = fieldsOf("Bob Lee\n10 Elm St #5\nNew York, New York 10001");
    expect(fields.State).toBe("NY - New York");
    expect(fields["Street Address"]).toBe("10 Elm St");
    expect(fields["APT/Suite/Other"]).toBe("#5");
  });

  it("warns about missing parts instead of inventing them", () => {
    const { fields, warnings } = fieldsOf("123 Main St\nDenver, CO 80202");
    expect(fields["Full name"]).toBe("");
    expect(warnings).toContain("Could not find the recipient name.");
    expect(warnings).toContain("No phone number found.");
  });

  it("does not mistake a state code inside a street name for the state", () => {
    const { fields } = fieldsOf("Al Green\n1 Indiana Ave\nChicago, IL 60601");
    expect(fields.State).toBe("IL - Illinois");
    expect(fields["Street Address"]).toBe("1 Indiana Ave");
  });

  it("reports an error when there is no State ZIP part", () => {
    const result = parseUsAddress({ address: "just some text" });
    expect(result.ok).toBe(false);
  });
});
