# Adding a print-on-demand platform or product preset

A preset says what size a print file must have for one product. Presets live in `data/presets/<platform>.json`, one file per platform. No code changes are needed.

## 1. Find the print file size

Use the platform's own template or help page: the product's print area in pixels, or inches plus the required DPI (pixels = inches x DPI). Write down the page URL. Many platforms need a seller account to see their templates, which is fine; just do not copy numbers from blogs and call them official.

## 2. Create or extend the file

```json
{
  "platform": "gelato",
  "presets": [
    {
      "id": "gelato-poster-50x70",
      "name": "Gelato poster 50 x 70 cm",
      "width_px": 5906,
      "height_px": 8268,
      "dpi": 300,
      "verified": true,
      "sources": ["https://support.gelato.com/en/articles/..."],
      "notes": "Includes 3 mm bleed on every side."
    }
  ]
}
```

| Field | Rule |
| --- | --- |
| `id` | Lowercase letters, numbers and hyphens, starting with the platform name. Unique across all files. |
| `name` | What a person sees, ideally with the size. |
| `width_px`, `height_px` | Whole pixels of the finished print file. |
| `dpi` | Written into the PNG metadata. Defaults to 300. |
| `verified` | `true` only when an official page of the platform states this size. Third-party sources only: `false`, and say so in `notes`. The tool then warns users to double-check. |
| `sources` | At least one URL for built-in presets. |
| `notes` | Bleed, safe zone, anything a seller must know. |

Bleed and safe-zone margins are not modelled separately: put the final file size in `width_px` and `height_px`, and mention the margins in `notes`.

## 3. Check it

```bash
npm test
```

`tests/preparePrintFile.test.ts` checks that every built-in preset has valid fields, a unique id and at least one source. To see your preset work, run it on a real image:

```bash
npm run build
node -e "import('./dist/tools/preparePrintFile.js').then(m => m.preparePrintFile({ input_path: 'design.png', preset: 'gelato-poster-50x70' })).then(console.log)"
```

## Personal presets without a pull request

Sellers can keep products that only they use in a `custom_presets.json` in the folder where they run the server (or point to another file with `custom_presets_file`). It has the same fields, inside a top-level `{ "presets": [...] }`, and a preset there replaces a built-in one with the same `id`.

## Other things a platform may need

Background removal, trimming and fitting work the same for every platform. If a platform needs something else (a different file type, a colour profile, a different background), open an issue first so the option can be designed once and shared.
