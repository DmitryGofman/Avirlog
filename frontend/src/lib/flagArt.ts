// The flags' artwork as plain drawing steps, so the same picture can be drawn
// two ways: into a texture for the moving cloth (FlagRig, Skia) and as an SVG
// for previews and wherever Skia is not available (FlagArt).
import { darken, lighten } from "./customTheme.ts";
import type { ClothKind, Hue } from "./skins.ts";
import type { NostrilState } from "../theme/theme.ts";

export interface ArtPath {
  d: string;
  /** "cloth" is the top-to-hem gradient; "sheen" silk's pale vertical bands. */
  fill?: string;
  stroke?: string;
  width?: number;
  opacity?: number;
  dash?: [number, number];
  /** Kept inside the flag's outline. */
  clip?: boolean;
}
export interface ArtText {
  text: string;
  y: number;
  size: number;
  bold: boolean;
  color: string;
}
export interface Art {
  width: number;
  height: number;
  outline: string;
  paths: ArtPath[];
  texts: ArtText[];
}

const disc = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const n = (v: number) => Math.round(v * 100) / 100;

// Eight rays around (x, y): each a triangle from r0 to r1, `half` wide at its foot.
function rays(x: number, y: number, r0: number, r1: number, half: number): string {
  let d = "";
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const [s, c] = [Math.sin(a), Math.cos(a)];
    const at = (px: number, py: number) => `${n(x + px * c - py * s)} ${n(y + px * s + py * c)}`;
    d += `M${at(-half, -r0)}L${at(half, -r0)}L${at(0, -r1)}Z`;
  }
  return d;
}

function weave(width: number, height: number, odd: boolean): string {
  let d = "";
  for (let i = odd ? 2 : 0; i < width; i += 4) d += `M${i} 0V${height}`;
  for (let i = odd ? 14 : 12; i < height; i += 4) d += `M0 ${i}H${width}`;
  return d;
}

export function flagArt(side: NostrilState, cloth: ClothKind, hue: Hue): Art {
  const big = side !== "both";
  const width = big ? 146 : 48;
  const height = big ? 404 : 390;
  const mid = width / 2;
  const x0 = big ? 4 : 2;
  const x1 = width - x0;
  const body = big ? 360 : 350;
  const tip = big ? 396 : 386;
  const { ink } = hue;
  const outline =
    cloth === "linen"
      ? `M${x0} 12H${x1}V${body + 8}H${x0}Z`
      : cloth === "silk"
        ? `M${x0} 12H${x1}V${tip}L${mid} ${body - 22}L${x0} ${tip}Z`
        : `M${x0} 12H${x1}V${body}L${mid} ${tip}L${x0} ${body}Z`;
  const paths: ArtPath[] = [];
  const add = (d: string, o: Omit<ArtPath, "d">) => paths.push({ d, ...o });

  // The loops that hang it from the rod.
  for (const x of big ? [26, 73, 120] : [14, 34]) add(`M${x - 3} 0h6v16h-6z`, { fill: cloth === "stitched" ? "#4A3018" : hue.top });
  add(outline, { fill: "cloth" });
  if (cloth === "linen") {
    add(weave(width, height, false), { stroke: "#000000", width: 0.7, opacity: 0.07, clip: true });
    add(weave(width, height, true), { stroke: "#FFFFFF", width: 0.7, opacity: 0.07, clip: true });
    add(`M0 316h${width}v7H0zM0 330h${width}v3H0z`, { fill: ink, clip: true });
    let fringe = "";
    for (let x = x0 + 1.5; x < x1; x += 4) fringe += `M${x} ${body + 6}v${20 + ((x * 7) % 5)}`;
    add(fringe, { stroke: hue.hem, width: 1.8 });
  }
  if (cloth === "silk") add(`M0 0H${width}V${height}H0Z`, { fill: "sheen", opacity: 0.16, clip: true });
  if (cloth === "stitched") {
    add(outline, { stroke: hue.edge, width: 1.3 });
    add(big ? "M14 22H132V354L73 385L14 354Z" : "M8 20H40V345L24 374L8 345Z", { stroke: hue.edge, width: 1, dash: [4, 4], opacity: 0.5 });
  }

  // The emblem.
  const cy = cloth === "silk" ? 74 : 86;
  if (side === "left") {
    add(cloth === "linen" ? "M96 54a38 38 0 1 0 0 64a30 30 0 1 1 0 -64Z" : `M90 ${cy - 26}a27 27 0 1 0 12 48a21 21 0 1 1 -12 -48Z`, { fill: ink });
    if (cloth === "stitched") add(disc(48, 56, 2) + disc(42, 84, 1.6) + disc(108, 132, 1.8), { fill: ink, opacity: 0.8 });
  } else if (side === "right") {
    const bold = cloth === "linen";
    add(disc(73, cy, bold ? 25 : 22) + (bold ? rays(73, cy, 32, 44, 5) : rays(73, cy, 26, 37, 4)), { fill: ink });
  } else {
    add(disc(24, cy - 2, 13), { fill: ink });
    add(`M24 ${cy - 12.5}a10.5 10.5 0 0 1 0 21Z`, { fill: cloth === "stitched" ? darken(hue.hem, 0.15) : hue.top });
  }

  // Water under the moon, flame under the sun, the two strands on Both.
  const water = (y: number) => `M22 ${y}q17 -12 34 0t34 0 34 0`;
  const flame = (y: number) => `M24 ${y + 46}l14 -36 14 30 14 -42 16 42 16 -32 20 36`;
  const deep = darken(hue.hem, 0.05);
  const lit = lighten(hue.top, 0.42);
  if (cloth === "stitched") {
    if (side === "left") [lit, lighten(hue.top, 0.26), lighten(deep, 0.3)].forEach((stroke, i) => add(water(268 + 24 * i), { stroke, width: 5 }));
    if (side === "right") {
      add(flame(288), { stroke: lighten(hue.top, 0.12), width: 5 });
      add(flame(270), { stroke: lit, width: 5 });
    }
  } else if (cloth === "linen") {
    if (side === "left") [0.95, 0.6].forEach((opacity, i) => add(water(262 + 24 * i), { stroke: ink, width: 5, opacity }));
    if (side === "right") add(flame(250), { stroke: ink, width: 5 });
  }
  if (!big && cloth !== "silk") {
    add("M24 228Q16 252 24 276", { stroke: cloth === "linen" ? "#35568A" : "#8DB6E6", width: 3.5 });
    add("M24 324Q32 300 24 276", { stroke: cloth === "linen" ? "#B25534" : "#F09E54", width: 3.5 });
  }

  const texts: ArtText[] = [
    { text: side === "left" ? "Left" : side === "right" ? "Right" : "Both", y: 190, size: big ? 27 : 14, bold: true, color: ink },
  ];
  if (big) texts.push({ text: side === "left" ? "Ida · Calming" : "Pingala · Active", y: 213, size: 13, bold: false, color: ink });
  return { width, height, outline, paths, texts };
}
