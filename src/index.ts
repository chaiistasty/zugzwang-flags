import { z } from "zod";

const SYMBOL_REFERENCE = "https://symbolikon.com/";
const FONT_REFERENCE = "https://symbolikon.com/downloads/fontikon-all-fonts/";
const position = z.enum(["none", "top-left", "center", "top-right"]);
const hex = z.string().regex(/^#[0-9A-Fa-f]{6}$/);
const rectangularLayouts = [
  "vertical-tricolor",
  "vertical-bicolor",
  "horizontal-bicolor",
  "horizontal-tricolor",
  "solid",
] as const;

function luminance(hex: string): number {
  const values = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
}
function contrast(a: string, b: string): number {
  const hi = Math.max(luminance(a), luminance(b)),
    lo = Math.min(luminance(a), luminance(b));
  return (hi + 0.05) / (lo + 0.05);
}

/** Durable design data, never executable SVG or external font/image content. */
export const FlagDesignSchema = z
  .object({
    version: z.literal(1),
    shape: z.enum(["rectangle", "pennant"]),
    layout: z.enum([...rectangularLayouts, "bordered-bicolor"]),
    palette: z
      .object({ colors: z.array(hex).min(1).max(3), ink: hex })
      .strict(),
    symbol: z
      .object({
        used: z.boolean(),
        type: z.enum(["none", "sun", "crescent", "star", "tree"]),
        reference: z.literal(SYMBOL_REFERENCE).nullable(),
        position,
      })
      .strict(),
    letters: z
      .object({
        used: z.boolean(),
        text: z
          .string()
          .max(4)
          .regex(/^[A-Z]*$/),
        count: z.number().int().min(0).max(4),
        position,
      })
      .strict(),
    font: z
      .object({
        style: z.literal("original-angular-latin"),
        reference: z.literal(FONT_REFERENCE),
      })
      .strict(),
    summary: z.string().min(1).max(500),
  })
  .strict()
  .superRefine((design, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    const colors = design.layout.includes("tricolor")
      ? 3
      : design.layout.includes("bicolor")
        ? 2
        : 1;
    if (
      design.palette.colors.length !== colors ||
      new Set(design.palette.colors.map((c) => c.toLowerCase())).size !== colors
    )
      fail("The layout requires its exact number of distinct colors.");
    if (
      design.palette.colors.some(
        (color) => contrast(color, design.palette.ink) < 4.5,
      )
    )
      fail(
        "Letter and symbol ink must contrast with every field color by at least 4.5:1.",
      );
    if (
      (design.shape === "rectangle" && design.layout === "bordered-bicolor") ||
      (design.shape === "pennant" &&
        !["solid", "bordered-bicolor"].includes(design.layout))
    )
      fail("This layout does not belong to the selected shape.");
    if (
      design.symbol.used
        ? design.symbol.type === "none" ||
          design.symbol.position === "none" ||
          design.symbol.reference === null
        : design.symbol.type !== "none" ||
          design.symbol.position !== "none" ||
          design.symbol.reference !== null
    )
      fail("Symbol metadata must match its use.");
    if (
      design.letters.count !== design.letters.text.length ||
      (design.letters.used
        ? design.letters.count === 0 || design.letters.position === "none"
        : design.letters.count !== 0 || design.letters.position !== "none")
    )
      fail("Letter metadata must match its use.");
    if (
      design.letters.used &&
      design.letters.position !== "center" &&
      design.letters.count !== 1
    )
      fail("Top corners accept one letter only.");
    if (
      design.symbol.used &&
      design.letters.used &&
      design.symbol.position === design.letters.position
    )
      fail("Symbol and letters require separate locations.");
    if (
      design.shape === "pennant" &&
      ((design.symbol.used && design.letters.used) ||
        (design.symbol.used && design.symbol.position !== "center") ||
        (design.letters.used && design.letters.position !== "center"))
    )
      fail("Pennants allow one central symbol or central letters, never both.");
  });
export type FlagDesign = z.infer<typeof FlagDesignSchema>;

const palettes = [
  { colors: ["#17354B", "#8A2E3B", "#5D6F38"], ink: "#FFF4DC" },
  { colors: ["#522D47", "#843B2D", "#305362"], ink: "#FFF4DC" },
  { colors: ["#24496D", "#536930", "#804524"], ink: "#FFF4DC" },
  { colors: ["#263D32", "#6B3038", "#65502A"], ink: "#FFF4DC" },
  { colors: ["#E7D9AE", "#C5D8E0", "#D8B9BC"], ink: "#182B35" },
  { colors: ["#D3DBC0", "#E5C9A8", "#C2CBDD"], ink: "#182B35" },
  { colors: ["#3F365E", "#245C64", "#74412C"], ink: "#FFF4DC" },
  { colors: ["#F0DEB6", "#C1D9CE", "#D8BFCF"], ink: "#182B35" },
] as const;
function sample(
  seed: number,
  key: string,
  variant: number,
  channel: string,
): number {
  let n = (seed >>> 0) ^ 0x9e3779b9;
  for (const c of `${key}:${variant}:${channel}`)
    n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  n ^= n >>> 16;
  n = Math.imul(n, 0x7feb352d);
  n ^= n >>> 15;
  n = Math.imul(n, 0x846ca68b);
  n ^= n >>> 16;
  return (n >>> 0) / 4294967296;
}

/** Independent deterministic draws retain the 94/6 shape and 1/5 rectangle layout probabilities. */
export function generateFlagDesign(
  seed: number,
  key: string,
  variant = 0,
): FlagDesign {
  if (
    !Number.isSafeInteger(seed) ||
    seed < 0 ||
    typeof key !== "string" ||
    !key.trim() ||
    key.length > 200 ||
    !Number.isSafeInteger(variant) ||
    variant < 0
  )
    throw new Error(
      "Use a valid seed, nation identity and nonnegative design variant.",
    );
  const roll = (channel: string) => sample(seed, key, variant, channel);
  const shape = roll("shape") < 0.94 ? "rectangle" : "pennant";
  const layout =
    shape === "rectangle"
      ? rectangularLayouts[Math.floor(roll("layout") * 5)]
      : roll("layout") < 0.5
        ? "solid"
        : "bordered-bicolor";
  const count = layout.includes("tricolor")
    ? 3
    : layout.includes("bicolor")
      ? 2
      : 1;
  const selected = palettes[Math.floor(roll("palette") * palettes.length)];
  const palette = {
    colors: [...selected.colors.slice(0, count)],
    ink: selected.ink,
  };
  const locations = ["top-left", "center", "top-right"] as const;
  let symbolUsed = roll("symbol") < 0.65,
    lettersUsed = roll("letters") < 0.45;
  if (shape === "pennant") {
    symbolUsed = roll("decoration") < 0.6;
    lettersUsed = !symbolUsed && roll("letters") < 0.7;
  }
  const letterPosition = lettersUsed
    ? shape === "pennant"
      ? "center"
      : locations[Math.floor(roll("letter-position") * 3)]
    : "none";
  const symbolLocations = locations.filter((p) => p !== letterPosition);
  const symbolPosition = symbolUsed
    ? shape === "pennant"
      ? "center"
      : symbolLocations[
          Math.floor(roll("symbol-position") * symbolLocations.length)
        ]
    : "none";
  const letterCount = lettersUsed
    ? letterPosition === "center"
      ? 1 + Math.floor(roll("letter-count") * 4)
      : 1
    : 0;
  const initials = key.toUpperCase().replace(/[^A-Z]/g, "") || "Z";
  let text = "";
  for (let i = 0; i < letterCount; i++)
    text +=
      initials[
        (i + Math.floor(roll("initial-offset") * initials.length)) %
          initials.length
      ];
  const types = ["sun", "crescent", "star", "tree"] as const;
  const type = symbolUsed
    ? types[Math.floor(roll("symbol-type") * types.length)]
    : "none";
  return FlagDesignSchema.parse({
    version: 1,
    shape,
    layout,
    palette,
    symbol: {
      used: symbolUsed,
      type,
      reference: symbolUsed ? SYMBOL_REFERENCE : null,
      position: symbolPosition,
    },
    letters: {
      used: lettersUsed,
      text,
      count: letterCount,
      position: letterPosition,
    },
    font: { style: "original-angular-latin", reference: FONT_REFERENCE },
    summary: `${shape === "rectangle" ? "Rectangular flag" : "Horizontal triangular pennant"} with ${layout.replaceAll("-", " ")} fields${symbolUsed ? `, one ${type} at ${symbolPosition.replaceAll("-", " ")}` : ""}${lettersUsed ? `, ${text} at ${letterPosition.replaceAll("-", " ")}` : ""}. Original motifs and angular Latin lettering; no licensed symbol or font files used.`,
  });
}

// Original hand-drawn angular Latin stroke paths, not downloaded Fontikon glyphs or a system font.
const glyphs: Record<string, string> = {
  A: "M0 28 10 0 20 28M4 18H16",
  B: "M0 28V0H13L20 7 13 14H0M13 14 20 21 13 28H0",
  C: "M20 0H6L0 6V22L6 28H20",
  D: "M0 28V0H10L20 10V18L10 28Z",
  E: "M20 0H0V28H20M0 14H15",
  F: "M20 0H0V28M0 14H15",
  G: "M20 0H6L0 6V22L6 28H20V15H11",
  H: "M0 0V28M20 0V28M0 14H20",
  I: "M3 0H17M10 0V28M3 28H17",
  J: "M3 0H20V21L13 28H5L0 23",
  K: "M0 0V28M20 0 0 17M8 11 20 28",
  L: "M0 0V28H20",
  M: "M0 28V0L10 14 20 0V28",
  N: "M0 28V0L20 28V0",
  O: "M6 0H14L20 6V22L14 28H6L0 22V6Z",
  P: "M0 28V0H13L20 7 13 14H0",
  Q: "M6 0H14L20 6V22L14 28H6L0 22V6ZM12 18 23 30",
  R: "M0 28V0H13L20 7 13 14H0M10 14 21 28",
  S: "M20 0H6L0 7 6 14H14L20 21 14 28H0",
  T: "M0 0H20M10 0V28",
  U: "M0 0V22L6 28H14L20 22V0",
  V: "M0 0 10 28 20 0",
  W: "M0 0 4 28 10 14 16 28 20 0",
  X: "M0 0 20 28M20 0 0 28",
  Y: "M0 0 10 14 20 0M10 14V28",
  Z: "M0 0H20L0 28H20",
};
const escapeXml = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&apos;",
      })[c]!,
  );
const location = (
  design: FlagDesign,
  where: FlagDesign["letters"]["position"],
): [number, number] =>
  where === "top-left"
    ? [54, 48]
    : where === "top-right"
      ? [306, 48]
      : [design.shape === "pennant" ? 126 : 180, 120];

/** Validated, self-contained SVG; every external reference remains metadata, never SVG content. */
export function renderFlagSvg(input: FlagDesign): string {
  const design = FlagDesignSchema.parse(input),
    colors = design.palette.colors,
    ink = design.palette.ink;
  let fields = "";
  if (design.shape === "pennant") {
    fields = `<polygon points="0,0 360,120 0,240" fill="${colors[0]}"/>`;
    if (design.layout === "bordered-bicolor")
      fields += `<polygon points="12,18 330,120 12,222" fill="${colors[1]}"/>`;
  } else {
    const vertical = design.layout.startsWith("vertical");
    fields = colors
      .map(
        (color, i) =>
          `<rect x="${vertical ? (i * 360) / colors.length : 0}" y="${vertical ? 0 : (i * 240) / colors.length}" width="${vertical ? 360 / colors.length : 360}" height="${vertical ? 240 : 240 / colors.length}" fill="${color}"/>`,
      )
      .join("");
  }
  let symbol = "";
  if (design.symbol.used) {
    const [x, y] = location(design, design.symbol.position),
      scale = design.symbol.position === "center" ? 1 : 0.63;
    const motifs = {
      sun: '<circle r="19"/><path d="M-4-28 0-37 4-28ZM-4 28 0 37 4 28ZM28-4 37 0 28 4ZM-28-4-37 0-28 4ZM17-23 26-26 23-17ZM-17-23-26-26-23-17ZM17 23 26 26 23 17ZM-17 23-26 26-23 17Z"/>',
      crescent: '<path d="M14-26A29 29 0 1 0 14 26A23 23 0 0 1 14-26Z"/>',
      star: '<path d="M0-34 8-11 32-10 13 5 20 29 0 15-20 29-13 5-32-10-8-11Z"/>',
      tree: '<path d="M0-34 22-8H13L29 12H10V33H-10V12H-29L-13-8H-22Z"/>',
      none: "",
    };
    symbol = `<g data-symbol="${design.symbol.type}" transform="translate(${x} ${y}) scale(${scale})" fill="${ink}">${motifs[design.symbol.type]}</g>`;
  }
  let letters = "";
  if (design.letters.used) {
    const [x, y] = location(design, design.letters.position),
      scale =
        design.shape === "pennant"
          ? 1.3
          : design.letters.position === "center"
            ? 1.5
            : 1.15;
    const advance = 29,
      total = (design.letters.count - 1) * advance + 23;
    letters = `<g fill="none" stroke="${ink}" stroke-width="2.8" stroke-linecap="square" stroke-linejoin="miter" transform="translate(${x - (total * scale) / 2} ${y - 14 * scale}) scale(${scale})">${[...design.letters.text].map((letter, i) => `<path data-letter="${letter}" transform="translate(${i * advance} 0)" d="${glyphs[letter]}"/>`).join("")}</g>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 240" role="img"><title>${escapeXml(design.summary)}</title>${fields}${symbol}${letters}</svg>`;
}
export function flagDesignUrl(design: FlagDesign): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(renderFlagSvg(design))}`;
}
