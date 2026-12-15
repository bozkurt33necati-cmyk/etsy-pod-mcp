import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { z } from "zod";

export const presetSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "use lowercase letters, numbers and hyphens"),
  name: z.string().min(1),
  width_px: z.number().int().positive().max(20000),
  height_px: z.number().int().positive().max(20000),
  dpi: z.number().int().min(1).max(1200).default(300),
  /** false when no official page confirms the size (third-party sources only, or a personal preset). */
  verified: z.boolean().default(false),
  sources: z.array(z.string().url()).default([]),
  notes: z.string().default(""),
});

const presetFileSchema = z.object({ platform: z.string().optional(), presets: z.array(presetSchema).min(1) });

export type Preset = z.infer<typeof presetSchema> & { origin: "built-in" | "custom" };

const PRESET_DIR = new URL("../data/presets/", import.meta.url);

function readPresetFile(url: URL | string, label: string): z.infer<typeof presetFileSchema> {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(url, "utf8"));
  } catch (error) {
    throw new Error(`Cannot read ${label}: ${error instanceof Error ? error.message : String(error)}`);
  }
  const parsed = presetFileSchema.safeParse(raw);
  if (!parsed.success) throw new Error(`Invalid ${label}: ${parsed.error.message}`);
  return parsed.data;
}

export function loadBuiltInPresets(): Preset[] {
  return readdirSync(PRESET_DIR)
    .filter((file) => file.endsWith(".json"))
    .sort()
    .flatMap((file) =>
      readPresetFile(new URL(file, PRESET_DIR), `data/presets/${file}`).presets.map((preset) => ({
        ...preset,
        origin: "built-in" as const,
      })),
    );
}

/** Uses `customFile` if given, else `custom_presets.json` in the working directory when it exists. */
export function loadAllPresets(customFile?: string): Preset[] {
  const byId = new Map<string, Preset>();
  for (const preset of loadBuiltInPresets()) byId.set(preset.id, preset);

  const customPath = customFile ? resolve(customFile) : join(process.cwd(), "custom_presets.json");
  if (customFile && !existsSync(customPath)) throw new Error(`Custom presets file not found: ${customPath}`);
  if (existsSync(customPath)) {
    for (const preset of readPresetFile(customPath, customPath).presets) {
      byId.set(preset.id, { ...preset, origin: "custom" });
    }
  }
  return [...byId.values()];
}

export function getPreset(id: string, customFile?: string): Preset {
  const presets = loadAllPresets(customFile);
  const found = presets.find((preset) => preset.id === id.trim().toLowerCase());
  if (!found) {
    throw new Error(`Unknown preset "${id}". Available: ${presets.map((preset) => preset.id).join(", ")}. See CONTRIBUTING.md to add one.`);
  }
  return found;
}
