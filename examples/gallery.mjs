// Produce one self-contained contact sheet for a saved-world review.
import { generateFlagDesign, renderFlagSvg } from "../dist/index.js";
const seed = Number(process.argv[2] ?? 7621);
const keys = ["Caldera", "Orra", "Thistle", "Cairn", "Luma", "Sol", "Haven", "Sable"];
const cells = keys.map((name, index) => {
  const x = 18 + 244 * (index % 4), y = 18 + 168 * Math.floor(index / 4);
  const svg = renderFlagSvg(generateFlagDesign(seed, name));
  return svg.replace("<svg ", `<svg x="${x}" y="${y}" width="222" height="148" `);
});
console.log(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 990 352">
<title>Eight flags generated from seed ${seed}</title>
<rect width="990" height="352" fill="#101c16"/>
${cells.join("\n")}
</svg>`);
