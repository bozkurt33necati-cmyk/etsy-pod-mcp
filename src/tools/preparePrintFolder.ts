import { existsSync, readdirSync, statSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { z } from "zod";
import { getPreset } from "../presets.js";
import { preparePrintFile, preparePrintFileInput } from "./preparePrintFile.js";

export const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".tif", ".tiff"]);
export const MAX_FILES = 500;

export const preparePrintFolderInput = preparePrintFileInput
  .omit({ input_path: true, preset: true, output_path: true, overwrite: true })
  .extend({
    input_dir: z.string().min(1).describe("Folder with the design images. Sub-folders are not searched."),
    presets: z
      .array(z.string().min(1))
      .min(1)
      .max(10)
      .describe("One or more preset ids; every image is prepared once per preset."),
    output_dir: z
      .string()
      .optional()
      .describe("Where to save the PNGs. Default: a print-ready folder inside input_dir."),
    overwrite: z
      .boolean()
      .default(false)
      .describe("Replace existing outputs. When false they are skipped, so a run can be repeated safely."),
  });

export type PreparePrintFolderInput = z.input<typeof preparePrintFolderInput>;

interface Item {
  file: string;
  preset: string;
  status: "ok" | "skipped" | "error";
  output_path?: string;
  effective_dpi?: number;
  warnings?: string[];
  reason?: string;
}

export async function preparePrintFolder(rawInput: PreparePrintFolderInput) {
  const { input_dir, presets, output_dir, overwrite, ...options } = preparePrintFolderInput.parse(rawInput);
  const inputDir = resolve(input_dir);
  if (!existsSync(inputDir) || !statSync(inputDir).isDirectory()) throw new Error(`Input folder not found: ${inputDir}`);

  // Fail before touching any file when a preset id is wrong.
  const presetIds = [...new Set(presets.map((id) => getPreset(id, options.custom_presets_file).id))];
  const outputDir = resolve(output_dir ?? join(inputDir, "print-ready"));

  // Skip files this tool wrote earlier when the output folder is the input folder.
  const isOwnOutput = (name: string) => presetIds.some((id) => name.toLowerCase().endsWith(`-${id}.png`));
  const files = readdirSync(inputDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && IMAGE_EXTENSIONS.has(extname(entry.name).toLowerCase()) && !isOwnOutput(entry.name))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));
  if (files.length === 0) throw new Error(`No images (${[...IMAGE_EXTENSIONS].join(", ")}) found in ${inputDir}.`);
  if (files.length > MAX_FILES) throw new Error(`${files.length} images found; the limit is ${MAX_FILES} per run. Split the folder.`);

  const items: Item[] = [];
  // One at a time: print files are large, and parallel runs would exhaust memory on small computers.
  for (const file of files) {
    for (const preset of presetIds) {
      const outputPath = join(outputDir, `${basename(file, extname(file))}-${preset}.png`);
      if (existsSync(outputPath) && !overwrite) {
        items.push({ file, preset, status: "skipped", output_path: outputPath, reason: "output already exists" });
        continue;
      }
      try {
        const result = await preparePrintFile({
          ...options,
          input_path: join(inputDir, file),
          preset,
          output_path: outputPath,
          overwrite,
        });
        items.push({
          file,
          preset,
          status: "ok",
          output_path: result.output_path,
          effective_dpi: result.effective_dpi,
          ...(result.warnings.length > 0 ? { warnings: result.warnings } : {}),
        });
      } catch (error) {
        items.push({ file, preset, status: "error", reason: error instanceof Error ? error.message : String(error) });
      }
    }
  }

  const count = (status: Item["status"]) => items.filter((item) => item.status === status).length;
  return {
    input_dir: inputDir,
    output_dir: outputDir,
    images: files.length,
    presets: presetIds,
    summary: { ok: count("ok"), skipped: count("skipped"), failed: count("error") },
    items,
  };
}
