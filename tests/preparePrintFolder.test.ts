import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { preparePrintFolder } from "../src/tools/preparePrintFolder.js";

let dir: string;
let designs: string;
let customPresets: string;

const solid = (file: string, background: string) =>
  sharp({ create: { width: 200, height: 150, channels: 3, background } }).png().toFile(file);

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "etsy-pod-mcp-batch-"));
  designs = join(dir, "designs");
  mkdirSync(designs);
  await solid(join(designs, "a-red.png"), "#cc0000");
  await solid(join(designs, "b-blue.png"), "#0000cc");
  await sharp({ create: { width: 200, height: 150, channels: 3, background: "#00aa00" } }).jpeg().toFile(join(designs, "c-green.jpg"));
  writeFileSync(join(designs, "notes.txt"), "not an image");
  writeFileSync(join(designs, "broken.png"), "not really a png");
  mkdirSync(join(designs, "nested"));
  await solid(join(designs, "nested", "ignored.png"), "#000000");
  customPresets = join(dir, "custom_presets.json");
  writeFileSync(
    customPresets,
    JSON.stringify({
      presets: [
        { id: "tiny-a", name: "Tiny A", width_px: 300, height_px: 400 },
        { id: "tiny-b", name: "Tiny B", width_px: 150, height_px: 150, dpi: 150 },
      ],
    }),
  );
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("prepare_print_folder", () => {
  it("processes every image for every preset and reports failures without stopping", async () => {
    const result = await preparePrintFolder({
      input_dir: designs,
      presets: ["tiny-a", "tiny-b"],
      custom_presets_file: customPresets,
    });
    expect(result.images).toBe(4); // a-red, b-blue, broken, c-green; not notes.txt, not nested/
    expect(result.summary).toEqual({ ok: 6, skipped: 0, failed: 2 });
    const failed = result.items.filter((item) => item.status === "error");
    expect(failed.map((item) => item.file)).toEqual(["broken.png", "broken.png"]);
    expect(failed[0]?.reason).toMatch(/Cannot read/);

    const out = join(designs, "print-ready");
    expect(readdirSync(out).sort()).toEqual([
      "a-red-tiny-a.png",
      "a-red-tiny-b.png",
      "b-blue-tiny-a.png",
      "b-blue-tiny-b.png",
      "c-green-tiny-a.png",
      "c-green-tiny-b.png",
    ]);
    const meta = await sharp(join(out, "c-green-tiny-b.png")).metadata();
    expect([meta.width, meta.height, meta.density]).toEqual([150, 150, 150]);
  });

  it("skips existing outputs on a repeat run and replaces them with overwrite", async () => {
    const args = { input_dir: designs, presets: ["tiny-a"], custom_presets_file: customPresets };
    const again = await preparePrintFolder(args);
    expect(again.summary).toEqual({ ok: 0, skipped: 3, failed: 1 });
    const forced = await preparePrintFolder({ ...args, overwrite: true });
    expect(forced.summary).toEqual({ ok: 3, skipped: 0, failed: 1 });
  });

  it("uses a custom output folder and ignores its own earlier outputs", async () => {
    const out = join(dir, "same-folder");
    mkdirSync(out);
    await solid(join(out, "x.png"), "#ffaa00");
    const args = { input_dir: out, output_dir: out, presets: ["tiny-a"], custom_presets_file: customPresets };
    expect((await preparePrintFolder(args)).images).toBe(1);
    const second = await preparePrintFolder(args);
    expect(second.images).toBe(1); // x-tiny-a.png is not treated as a new design
    expect(second.summary.skipped).toBe(1);
    expect(existsSync(join(out, "x-tiny-a.png"))).toBe(true);
  });

  it("fails early with a helpful message", async () => {
    await expect(preparePrintFolder({ input_dir: join(dir, "nope"), presets: ["tiny-a"], custom_presets_file: customPresets })).rejects.toThrow(/not found/);
    await expect(preparePrintFolder({ input_dir: designs, presets: ["tiny-a", "wrong"], custom_presets_file: customPresets })).rejects.toThrow(/Unknown preset "wrong"/);
    const empty = join(dir, "empty");
    mkdirSync(empty);
    await expect(preparePrintFolder({ input_dir: empty, presets: ["tiny-a"], custom_presets_file: customPresets })).rejects.toThrow(/No images/);
  });
});
