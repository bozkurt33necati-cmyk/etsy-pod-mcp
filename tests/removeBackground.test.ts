import { describe, expect, it } from "vitest";
import { opaqueBounds, parseHexColor, removeBackground } from "../src/image/removeBackground.js";

function image(width: number, height: number, paint: (x: number, y: number) => [number, number, number]) {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b] = paint(x, y);
      data.set([r, g, b, 255], (y * width + x) * 4);
    }
  }
  return data;
}
const alphaAt = (data: Uint8Array, width: number, x: number, y: number) => data[(y * width + x) * 4 + 3];

describe("removeBackground", () => {
  // 12x12 white canvas, 6x6 black square at (3,3) with a white pixel enclosed at (6,6).
  const paint = (x: number, y: number): [number, number, number] => {
    if (x === 6 && y === 6) return [255, 255, 255];
    return x >= 3 && x < 9 && y >= 3 && y < 9 ? [0, 0, 0] : [255, 255, 255];
  };

  it("clears the outside background but keeps enclosed pixels of the same colour", () => {
    const data = image(12, 12, paint);
    const result = removeBackground(data, 12, 12, { tolerance: 12 });
    expect(result.color).toEqual([255, 255, 255]);
    expect(result.removedPixels).toBe(144 - 36);
    expect(alphaAt(data, 12, 0, 0)).toBe(0);
    expect(alphaAt(data, 12, 11, 11)).toBe(0);
    expect(alphaAt(data, 12, 4, 4)).toBe(255);
    expect(alphaAt(data, 12, 6, 6)).toBe(255);
  });

  it("reports the bounding box of what is left", () => {
    const data = image(12, 12, paint);
    removeBackground(data, 12, 12, { tolerance: 12 });
    expect(opaqueBounds(data, 12, 12)).toEqual({ left: 3, top: 3, width: 6, height: 6 });
  });

  it("accepts an explicit colour for non-white backgrounds", () => {
    const data = image(8, 8, (x, y) => (x >= 2 && x < 6 && y >= 2 && y < 6 ? [200, 30, 30] : [0, 255, 0]));
    removeBackground(data, 8, 8, { color: parseHexColor("#00ff00"), tolerance: 5 });
    expect(alphaAt(data, 8, 0, 0)).toBe(0);
    expect(alphaAt(data, 8, 3, 3)).toBe(255);
  });

  it("refuses to guess when the corners disagree", () => {
    const data = image(8, 8, (x, y) => (x < 4 ? [255, 255, 255] : y < 4 ? [255, 0, 0] : [0, 0, 255]));
    expect(() => removeBackground(data, 8, 8, { tolerance: 12 })).toThrow(/background_color/);
  });

  it("leaves an already transparent image alone", () => {
    const data = new Uint8Array(4 * 4 * 4);
    expect(removeBackground(data, 4, 4, { tolerance: 12 })).toEqual({ color: null, removedPixels: 0 });
  });

  it("returns null bounds for a fully transparent image and rejects bad colours", () => {
    expect(opaqueBounds(new Uint8Array(16), 2, 2)).toBeNull();
    expect(() => parseHexColor("green")).toThrow();
    expect(parseHexColor("#FFa500")).toEqual([255, 165, 0]);
  });
});
