# Zugzwang Flags

Generate a fictional nation's flag from a world seed and a stable ID. The same inputs give the same design, even if you load the map in a different order. I made this for [Zugzwang](https://chaiistasty.online/zugzwang).

![Eight sample flags generated from world seed 7621](examples/gallery.svg)

### Make a flag

```sh
npm install https://github.com/chaiistasty/zugzwang-flags/releases/download/v1.0.0/chaiistasty-zugzwang-flags-1.0.0.tgz
```

```js
import { generateFlagDesign, renderFlagSvg, flagDesignUrl } from "@chaiistasty/zugzwang-flags";

const design = generateFlagDesign(7621, "Caldera", 0);
const svg = renderFlagSvg(design);    // Write to a .svg file
const src = flagDesignUrl(design);    // Use as an image source
```

Save the design object as JSON to preserve an exact flag across future generator changes. Increment the third argument for a new variant. Keep the nation ID stable if you want renames to leave the flag alone.

### What's in a design

- A rectangle or pennant, a compatible field layout and contrasting ink.
- Optional symbols and up to four letters drawn with original vector paths. The output works offline without an installed font.
- A description for the SVG title. Imported records pass through `FlagDesignSchema.parse` before rendering. Source references in the metadata never become external SVG resources.

This is a procedural generator. Different nations can share a design, and fictional flags can resemble existing ones. Review them before publication. The generator uses a 32-bit seed internally.

### Reproduce the gallery

```sh
npm ci
npm test
node examples/gallery.mjs 7621 > flags.svg
```

Use Node 24. The tests check deterministic output, palette contrast, layout distributions, path rendering and validation of imported records. Use `npm pack` to build the ESM package with TypeScript declarations.

[Contributing](CONTRIBUTING.md) · [MIT](LICENSE)
