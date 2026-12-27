import { describe, expect, it } from "vitest";
import {
  FlagDesignSchema,
  flagDesignUrl,
  generateFlagDesign,
  renderFlagSvg,
  type FlagDesign,
} from "../dist/index.js";

const layouts = [
  "vertical-tricolor",
  "vertical-bicolor",
  "horizontal-bicolor",
  "horizontal-tricolor",
  "solid",
];
function contrast(a: string, b: string) {
  const luminance = (hex: string) => {
    const rgb = [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
describe("deterministic flag design records", () => {
  it("reproduces a design from seed, nation identity and variant without shared mutable state", () => {
    const a = generateFlagDesign(104729, "FRA", 0),
      b = generateFlagDesign(104729, "FRA", 0);
    expect(a).toEqual(b);
    expect(FlagDesignSchema.parse(a)).toEqual(a);
    expect(generateFlagDesign(104729, "DEU", 0)).not.toEqual(a);
    expect(generateFlagDesign(104729, "FRA", 1)).not.toEqual(a);
    a.palette.colors[0] = "#000000";
    expect(generateFlagDesign(104729, "FRA", 0)).toEqual(b);
  });
  it("samples the requested 94/6 shape distribution and five equally likely rectangular layouts", () => {
    const counts = new Map<string, number>();
    let pennants = 0;
    for (let i = 0; i < 20000; i++) {
      const design = generateFlagDesign(7621, `nation-${i}`);
      if (design.shape === "pennant") pennants++;
      else counts.set(design.layout, (counts.get(design.layout) || 0) + 1);
    }
    expect(pennants / 20000).toBeGreaterThan(0.05);
    expect(pennants / 20000).toBeLessThan(0.07);
    expect([...counts.keys()].sort()).toEqual([...layouts].sort());
    for (const layout of layouts) {
      const proportion = (counts.get(layout) || 0) / (20000 - pennants);
      expect(proportion).toBeGreaterThan(0.18);
      expect(proportion).toBeLessThan(0.22);
    }
  });
  it("keeps symbols and angular letters separate, legible and structurally consistent", () => {
    let withBoth = 0,
      withPennantLetters = 0,
      withPennantSymbol = 0;
    for (let variant = 0; variant < 1500; variant++) {
      const design = generateFlagDesign(19, "KALPANA", variant);
      expect(FlagDesignSchema.safeParse(design).success).toBe(true);
      for (const color of design.palette.colors)
        expect(contrast(color, design.palette.ink)).toBeGreaterThanOrEqual(4.5);
      expect(design.letters.count).toBe(design.letters.text.length);
      if (design.letters.used) {
        expect(design.letters.text).toMatch(/^[A-Z]{1,4}$/);
        if (design.letters.position !== "center")
          expect(design.letters.count).toBe(1);
      }
      if (design.symbol.used && design.letters.used) {
        withBoth++;
        expect(design.symbol.position).not.toBe(design.letters.position);
      }
      if (design.shape === "pennant") {
        expect(["solid", "bordered-bicolor"]).toContain(design.layout);
        expect(design.symbol.used && design.letters.used).toBe(false);
        if (design.symbol.used) {
          withPennantSymbol++;
          expect(design.symbol.position).toBe("center");
        }
        if (design.letters.used) {
          withPennantLetters++;
          expect(design.letters.position).toBe("center");
        }
      }
    }
    expect(withBoth).toBeGreaterThan(0);
    expect(withPennantLetters).toBeGreaterThan(0);
    expect(withPennantSymbol).toBeGreaterThan(0);
  });
  it("rejects incompatible layouts, overlapping or corner-multiple letters and unsafe metadata", () => {
    const base = generateFlagDesign(11, "FRA");
    expect(
      FlagDesignSchema.safeParse({
        ...base,
        shape: "pennant",
        layout: "vertical-tricolor",
      }).success,
    ).toBe(false);
    const both = {
      ...base,
      shape: "rectangle",
      layout: "solid",
      palette: { ...base.palette, colors: [base.palette.colors[0]] },
      symbol: {
        used: true,
        type: "sun",
        reference: "https://symbolikon.com/",
        position: "center",
      },
      letters: { used: true, text: "AB", count: 2, position: "center" },
    };
    expect(FlagDesignSchema.safeParse(both).success).toBe(false);
    expect(
      FlagDesignSchema.safeParse({
        ...both,
        symbol: {
          used: false,
          type: "none",
          reference: null,
          position: "none",
        },
        letters: { used: true, text: "AB", count: 2, position: "top-left" },
      }).success,
    ).toBe(false);
    expect(
      FlagDesignSchema.safeParse({
        ...both,
        symbol: {
          used: false,
          type: "none",
          reference: null,
          position: "none",
        },
        letters: { used: true, text: "AB", count: 1, position: "center" },
      }).success,
    ).toBe(false);
    expect(
      FlagDesignSchema.safeParse({
        ...base,
        palette: { colors: ["url(https://bad.example/a)"], ink: "#ffffff" },
      }).success,
    ).toBe(false);
    expect(
      FlagDesignSchema.safeParse({
        ...base,
        font: {
          style: "original-angular-latin",
          reference: "https://bad.example/font",
        },
      }).success,
    ).toBe(false);
    expect(() => generateFlagDesign(Number.NaN, "FRA")).toThrow();
    expect(() => generateFlagDesign(1, "FRA", -1)).toThrow();
  });
});

describe("safe self-contained SVG flag renderer", () => {
  it("renders every layout and all original A-Z glyphs without external resources or fonts", () => {
    const all: FlagDesign[] = [];
    for (let i = 0; i < 300; i++) {
      const design = generateFlagDesign(1, "FLAGS", i);
      all.push(design);
      const svg = renderFlagSvg(design);
      expect(svg).toContain("<svg");
      expect(svg).toContain('viewBox="0 0 360 240"');
      expect(svg.replace('xmlns="http://www.w3.org/2000/svg"', "")).not.toMatch(
        /<script|<foreignObject|<image|<text|<style|href=|onload=|font-family|https?:/i,
      );
      expect(flagDesignUrl(design)).toBe(
        `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
      );
    }
    const base = all.find((d) => d.shape === "rectangle")!;
    for (const letter of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
      const design: FlagDesign = {
        ...base,
        letters: { used: true, text: letter, count: 1, position: "center" },
        symbol: {
          used: false,
          type: "none",
          reference: null,
          position: "none",
        },
      };
      const svg = renderFlagSvg(design);
      expect(svg).toContain("data-letter=");
      expect(svg).toContain("<path");
      expect(svg).not.toContain("<text");
    }
  });
  it("escapes title metadata, rejects executable letter input and leaves pennant corners transparent", () => {
    const base = generateFlagDesign(4, "SAFE");
    expect(
      renderFlagSvg({ ...base, summary: '<script>alert("x")</script>&' }),
    ).toContain("&lt;script&gt;");
    expect(
      renderFlagSvg({ ...base, summary: '<script>alert("x")</script>&' }),
    ).not.toContain("<script>");
    expect(() =>
      renderFlagSvg({
        ...base,
        letters: { used: true, text: "<svg", count: 4, position: "center" },
      } as FlagDesign),
    ).toThrow();
    let pennant = base;
    for (let i = 0; pennant.shape !== "pennant" && i < 1000; i++)
      pennant = generateFlagDesign(4, "SAFE", i);
    const svg = renderFlagSvg(pennant);
    expect(svg).toContain("360,120");
    expect(svg).not.toContain("<rect");
  });
});
