import { existsSync, mkdirSync, statSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import sharp from "sharp";
import { z } from "zod";
import { getPreset } from "../presets.js";
import { opaqueBounds, parseHexColor, removeBackground } from "../image/removeBackground.js";

export const preparePrintFileInput = z.object({
  input_path: z.string().min(1).describe("Path to the source image (PNG, JPEG, WebP, TIFF...)."),
  preset: z.string().min(1).describe("Preset id, for example printify-apparel-front. Unknown ids return the list."),
  output_path: z
    .string()
    .optional()
    .describe("Where to save the PNG. Default: next to the input as <name>-<preset>.png."),
  fit: z
    .enum(["contain", "cover"])
    .default("contain")
    .describe("contain: scale the whole design into the print area. cover: fill the area and crop the overflow."),
  padding_percent: z
    .number()
    .min(0)
    .max(40)
    .default(0)
    .describe("Empty margin on every side when fit is contain, as a percentage of the print area."),
  remove_background: z
    .boolean()
    .default(false)
    .describe("Make a solid-colour background transparent and trim the empty border first. Does not work on photos."),
  background_color: z
    .string()
    .optional()
    .describe("Hex colour of the background to remove, e.g. #ffffff. Detected from the image corners when omitted."),
  tolerance: z.number().min(0).max(100).default(12).describe("How close to the background colour counts as background (0-100)."),
  overwrite: z.boolean().default(false).describe("Allow replacing an existing output file."),
  custom_presets_file: z
    .string()
    .optional()
    .describe("Path to your own presets JSON. Default: custom_presets.json in the working directory, if present."),
});

export type PreparePrintFileInput = z.input<typeof preparePrintFileInput>;

export async function preparePrintFile(rawInput: PreparePrintFileInput) {
  const input = preparePrintFileInput.parse(rawInput);
  const preset = getPreset(input.preset, input.custom_presets_file);

  const inputPath = resolve(input.input_path);
  if (!existsSync(inputPath) || !statSync(inputPath).isFile()) throw new Error(`Input file not found: ${inputPath}`);
  const outputPath = resolve(
    input.output_path ?? join(dirname(inputPath), `${basename(inputPath, extname(inputPath))}-${preset.id}.png`),
  );
  if (extname(outputPath).toLowerCase() !== ".png") throw new Error("output_path must end with .png (print files are PNG).");
  if (outputPath === inputPath) throw new Error("output_path must differ from input_path; the source is never overwritten.");
  if (existsSync(outputPath) && !input.overwrite) {
    throw new Error(`Output file already exists: ${outputPath}. Pass overwrite: true to replace it.`);
  }

  let decoded;
  try {
    decoded = await sharp(inputPath).rotate().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  } catch (error) {
    throw new Error(`Cannot read ${inputPath} as an image: ${error instanceof Error ? error.message : String(error)}`);
  }
  const { data, info } = decoded;
  const warnings: string[] = [];
  const pixels = new Uint8Array(data.buffer, data.byteOffset, data.length);

  let removedPercent = 0;
  let backgroundColor: string | null = null;
  let region = { left: 0, top: 0, width: info.width, height: info.height };
  if (input.remove_background) {
    const result = removeBackground(pixels, info.width, info.height, {
      color: input.background_color ? parseHexColor(input.background_color) : undefined,
      tolerance: input.tolerance,
    });
    if (result.color) {
      backgroundColor = "#" + result.color.map((value) => value.toString(16).padStart(2, "0")).join("");
    } else {
      warnings.push("The image already has a transparent background; nothing was removed.");
    }
    removedPercent = Math.round((result.removedPixels / (info.width * info.height)) * 1000) / 10;
    const bounds = opaqueBounds(pixels, info.width, info.height);
    if (!bounds) throw new Error("Nothing is left after removing the background; try a lower tolerance.");
    if (input.fit === "contain") region = bounds;
    if (removedPercent > 90) warnings.push(`${removedPercent}% of the image was removed; check that background_color is right.`);
  } else if (input.fit === "contain") {
    const bounds = opaqueBounds(pixels, info.width, info.height);
    if (bounds) region = bounds;
  }

  const canvasW = preset.width_px;
  const canvasH = preset.height_px;
  let placedW: number;
  let placedH: number;
  let scale: number;
  if (input.fit === "contain") {
    const margin = input.padding_percent / 100;
    const boxW = canvasW * (1 - 2 * margin);
    const boxH = canvasH * (1 - 2 * margin);
    scale = Math.min(boxW / region.width, boxH / region.height);
    placedW = Math.max(1, Math.min(canvasW, Math.round(region.width * scale)));
    placedH = Math.max(1, Math.min(canvasH, Math.round(region.height * scale)));
  } else {
    scale = Math.max(canvasW / region.width, canvasH / region.height);
    placedW = canvasW;
    placedH = canvasH;
  }

  const source = sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } });
  const piece = await (input.fit === "contain"
    ? source.extract(region).resize({ width: placedW, height: placedH, fit: "fill", kernel: "lanczos3" })
    : source.resize({ width: canvasW, height: canvasH, fit: "cover", position: "centre", kernel: "lanczos3" })
  )
    .png()
    .toBuffer();

  mkdirSync(dirname(outputPath), { recursive: true });
  await sharp({
    create: { width: canvasW, height: canvasH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: piece, left: Math.floor((canvasW - placedW) / 2), top: Math.floor((canvasH - placedH) / 2) }])
    .png({ compressionLevel: 9 })
    .withMetadata({ density: preset.dpi })
    .toFile(outputPath);

  const effectiveDpi = Math.round(preset.dpi / Math.max(scale, 1e-9));
  const upscaled = scale > 1;
  if (upscaled && effectiveDpi < 150) {
    warnings.push(`The design is enlarged ${scale.toFixed(2)}x, so its real resolution is about ${effectiveDpi} DPI. Many printers need at least 150 DPI; use a larger source.`);
  } else if (upscaled && effectiveDpi < preset.dpi) {
    warnings.push(`The design is enlarged ${scale.toFixed(2)}x (about ${effectiveDpi} DPI of real detail). It will print, but a larger source looks sharper.`);
  }
  if (!preset.verified) {
    warnings.push(`Preset "${preset.id}" is not confirmed by an official page. Check the size with the platform before uploading.`);
  }

  return {
    output_path: outputPath,
    preset: { id: preset.id, origin: preset.origin, verified: preset.verified, width_px: canvasW, height_px: canvasH, dpi: preset.dpi },
    source: { width_px: info.width, height_px: info.height },
    placed: { width_px: placedW, height_px: placedH, fit: input.fit },
    background_removed: input.remove_background && backgroundColor !== null,
    background_color: backgroundColor,
    removed_percent: removedPercent,
    effective_dpi: Math.min(effectiveDpi, preset.dpi),
    transparent_background: true,
    warnings,
  };
}
