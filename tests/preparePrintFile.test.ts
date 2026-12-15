import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadAllPresets, loadBuiltInPresets } from "../src/presets.js";
import { preparePrintFile } from "../src/tools/preparePrintFile.js";

let dir: string;
let design: string;
let customPresets: string;

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "etsy-pod-mcp-"));
  // 400x300 white canvas with a 200x100 red design in the middle.
  design = join(dir, "design.png");
  await sharp({ create: { width: 400, height: 300, channels: 3, background: "#ffffff" } })
    .composite([{ input: { create: { width: 200, height: 100, channels: 3, background: "#cc0000" } }, left: 100, top: 100 }])
    .png()
    .toFile(design);
  customPresets = join(dir, "custom_presets.json");
  writeFileSync(
    customPresets,
    JSON.stringify({ presets: [{ id: "tiny-poster", name: "Tiny poster", width_px: 600, height_px: 800, dpi: 150 }] }),
  );
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const pixel = async (file: string, x: number, y: number) => {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const i = (y * info.width + x) * 4;
  return [data[i], data[i + 1], data[i + 2], data[i + 3]];
};

describe("presets", () => {
  it("built-in presets are valid, unique and carry sources", () => {
    const presets = loadBuiltInPresets();
    expect(presets.map((preset) => preset.id)).toEqual(
      expect.arrayContaining(["printify-apparel-front", "printful-apparel-front", "amazon-merch-tshirt"]),
    );
    expect(new Set(presets.map((preset) => preset.id)).size).toBe(presets.length);
    for (const preset of presets) expect(preset.sources.length).toBeGreaterThan(0);
  });

  it("custom presets are added and can override built-in ones", () => {
    const ids = loadAllPresets(customPresets).map((preset) => preset.id);
    expect(ids).toContain("tiny-poster");
    expect(ids).toContain("printify-apparel-front");
  });
});

describe("prepare_print_file", () => {
  it("writes an exact-size transparent PNG with 300 DPI for a built-in preset", async () => {
    const result = await preparePrintFile({ input_path: design, preset: "printify-apparel-front", output_path: join(dir, "full.png") });
    const meta = await sharp(result.output_path).metadata();
    expect([meta.width, meta.height, meta.density, meta.hasAlpha]).toEqual([4500, 5400, 300, true]);
    expect(result.preset.verified).toBe(true);
    expect((await pixel(result.output_path, 0, 0))[3]).toBe(0);
    expect((await pixel(result.output_path, 2250, 2700))[3]).toBe(255);
  }, 60000);

  it("removes the background, trims, and centres the design", async () => {
    const result = await preparePrintFile({
      input_path: design,
      preset: "tiny-poster",
      custom_presets_file: customPresets,
      remove_background: true,
      padding_percent: 10,
      output_path: join(dir, "clean.png"),
    });
    expect(result.background_color).toBe("#ffffff");
    expect(result.removed_percent).toBe(83.3);
    expect(result.placed).toEqual({ width_px: 480, height_px: 240, fit: "contain" });
    const meta = await sharp(result.output_path).metadata();
    expect([meta.width, meta.height, meta.density]).toEqual([600, 800, 150]);
    expect((await pixel(result.output_path, 5, 5))[3]).toBe(0);
    expect(await pixel(result.output_path, 300, 400)).toEqual([204, 0, 0, 255]);
    expect((await pixel(result.output_path, 300, 270))[3]).toBe(0);
  });

  it("creates the output folder when it does not exist", async () => {
    const result = await preparePrintFile({
      input_path: design,
      preset: "tiny-poster",
      custom_presets_file: customPresets,
      output_path: join(dir, "new", "sub", "folder.png"),
    });
    expect((await sharp(result.output_path).metadata()).width).toBe(600);
  });

  it("cover fills the whole canvas", async () => {
    const result = await preparePrintFile({
      input_path: design,
      preset: "tiny-poster",
      custom_presets_file: customPresets,
      fit: "cover",
      output_path: join(dir, "cover.png"),
    });
    expect((await pixel(result.output_path, 0, 0))[3]).toBe(255);
    expect((await pixel(result.output_path, 599, 799))[3]).toBe(255);
  });

  it("warns when a small source is enlarged a lot and when the preset is unconfirmed", async () => {
    const result = await preparePrintFile({
      input_path: design,
      preset: "amazon-merch-tshirt",
      output_path: join(dir, "amazon.png"),
    });
    expect(result.effective_dpi).toBeLessThan(150);
    expect(result.warnings.join(" ")).toMatch(/real resolution/);
    expect(result.warnings.join(" ")).toMatch(/not confirmed/);
  }, 60000);

  it("never overwrites silently or touches the source", async () => {
    const args = { input_path: design, preset: "tiny-poster", custom_presets_file: customPresets, output_path: join(dir, "clean.png") };
    await expect(preparePrintFile(args)).rejects.toThrow(/already exists/);
    await expect(preparePrintFile({ ...args, output_path: design })).rejects.toThrow(/differ/);
    await expect(preparePrintFile({ ...args, output_path: join(dir, "x.jpg") })).rejects.toThrow(/\.png/);
    await expect(preparePrintFile({ ...args, overwrite: true })).resolves.toBeDefined();
  });

  it("explains unknown presets and missing or broken inputs", async () => {
    await expect(preparePrintFile({ input_path: design, preset: "nope" })).rejects.toThrow(/Available: .*printify-apparel-front/);
    await expect(preparePrintFile({ input_path: join(dir, "missing.png"), preset: "tiny-poster", custom_presets_file: customPresets })).rejects.toThrow(/not found/);
    const text = join(dir, "notes.png");
    writeFileSync(text, "not an image");
    await expect(
      preparePrintFile({ input_path: text, preset: "tiny-poster", custom_presets_file: customPresets }),
    ).rejects.toThrow(/Cannot read/);
  });
});
