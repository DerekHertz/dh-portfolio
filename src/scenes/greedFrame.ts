import type { ProjectCard } from "../content";

const W = 600;
const H = 925;
export const WIN = { x: 38, y: 120, w: 524, h: 556 };

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function chamferRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  c: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + c, y);
  ctx.lineTo(x + w - c, y);
  ctx.lineTo(x + w, y + c);
  ctx.lineTo(x + w, y + h - c);
  ctx.lineTo(x + w - c, y + h);
  ctx.lineTo(x + c, y + h);
  ctx.lineTo(x, y + h - c);
  ctx.lineTo(x, y + c);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawCatEarDH(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  stroke: string,
  fill: string,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  // Cat-ear shield silhouette
  ctx.beginPath();
  ctx.moveTo(-22, -6);
  ctx.lineTo(-24, -26);
  ctx.lineTo(-8, -14);
  ctx.lineTo(8, -14);
  ctx.lineTo(24, -26);
  ctx.lineTo(22, -6);
  ctx.quadraticCurveTo(22, 18, 0, 22);
  ctx.quadraticCurveTo(-22, 18, -22, -6);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // DH text mark
  ctx.fillStyle = stroke;
  ctx.font = '800 17px "Mona Sans Variable", system-ui, sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("DH", 0, 4);
  ctx.restore();
}

const fronts = new Map<string, HTMLCanvasElement>();
const backs = new Map<string, HTMLCanvasElement>();
// The unpremultiplied bitmap snapshot reads pixels back on every stage mount.
const bitmapOptions = { premultiplyAlpha: "none" } as const;

export function hasGreedFrames(card: ProjectCard) {
  return fronts.has(card.id) && backs.has(card.id);
}

export async function createGreedFrontBitmap(card: ProjectCard) {
  const cached = fronts.get(card.id);
  if (cached) return createImageBitmap(cached, bitmapOptions);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.clearRect(0, 0, W, H);

  // Outer brushed pearl-silver / warm champagne metallic plate
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, "#ede7dc");
  bgGrad.addColorStop(0.28, "#d4d8e2");
  bgGrad.addColorStop(0.55, "#f4efe6");
  bgGrad.addColorStop(0.82, "#c6cad8");
  bgGrad.addColorStop(1, "#e6dfd2");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle horizontal brushed-metal micro-lines on outer body
  ctx.save();
  ctx.globalAlpha = 0.08;
  for (let y = 0; y < H; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? "#ffffff" : "#2e2444";
    ctx.fillRect(0, y, W, 1);
  }
  ctx.restore();

  // Outer double-hairline ornamental border with corner notches
  chamferRectPath(ctx, 20, 20, W - 40, H - 40, 18);
  ctx.strokeStyle = "#3a294f";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  chamferRectPath(ctx, 27, 27, W - 54, H - 54, 14);
  ctx.strokeStyle = "rgba(130, 108, 152, 0.55)";
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Fine geometric border tick marks along left & right rails
  ctx.strokeStyle = "rgba(58, 41, 79, 0.35)";
  ctx.lineWidth = 1.4;
  for (let y = 148; y <= 624; y += 28) {
    ctx.beginPath();
    ctx.moveTo(28, y);
    ctx.lineTo(36, y);
    ctx.moveTo(W - 36, y);
    ctx.lineTo(W - 28, y);
    ctx.stroke();
  }

  // Chamfered corner accent diamonds
  for (const [dx, dy] of [
    [34, 34],
    [W - 34, 34],
    [34, H - 34],
    [W - 34, H - 34],
  ]) {
    ctx.save();
    ctx.translate(dx, dy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = "#5c4272";
    ctx.fillRect(-3.5, -3.5, 7, 7);
    ctx.restore();
  }

  // --- TOP HEADER BAR (y: 38..112) ---
  roundRectPath(ctx, 42, 38, 92, 74, 8);
  ctx.fillStyle = "#fbf6ec";
  ctx.fill();
  ctx.strokeStyle = "#2b193d";
  ctx.lineWidth = 2.4;
  ctx.stroke();
  roundRectPath(ctx, 46, 42, 84, 66, 5);
  ctx.strokeStyle = "rgba(92, 66, 114, 0.38)";
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = "#6c4f82";
  ctx.font = '700 13px "Martian Mono Variable", monospace';
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText("No.", 88, 49);

  ctx.fillStyle = "#1c1129";
  ctx.font = '800 31px "Martian Mono Variable", monospace';
  ctx.textBaseline = "middle";
  ctx.fillText(card.slotNo, 88, 84);

  const titleGrad = ctx.createLinearGradient(142, 38, 142, 112);
  titleGrad.addColorStop(0, "#fffdf8");
  titleGrad.addColorStop(1, "#ece5d8");
  roundRectPath(ctx, 142, 38, 300, 74, 8);
  ctx.fillStyle = titleGrad;
  ctx.fill();
  ctx.strokeStyle = "#2b193d";
  ctx.lineWidth = 2.4;
  ctx.stroke();

  roundRectPath(ctx, 146, 42, 292, 66, 5);
  ctx.strokeStyle = "rgba(92, 66, 114, 0.32)";
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = "#6c4f82";
  ctx.font = '700 10.5px "Martian Mono Variable", monospace';
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText("SPECIFIED SLOT", 292, 48);

  const upperTitle = card.name.toUpperCase();
  ctx.fillStyle = "#1b1026";
  ctx.font =
    upperTitle.length > 13
      ? '900 22px "Mona Sans Variable", system-ui, sans-serif'
      : '900 25px "Mona Sans Variable", system-ui, sans-serif';
  ctx.textBaseline = "middle";
  ctx.fillText(upperTitle, 292, 82, 276);

  const rc = card.rankColors;
  const rankGrad = ctx.createLinearGradient(450, 38, 558, 112);
  rankGrad.addColorStop(0, rc[0]);
  rankGrad.addColorStop(1, rc[1]);
  roundRectPath(ctx, 450, 38, 108, 74, 8);
  ctx.fillStyle = rankGrad;
  ctx.fill();
  ctx.strokeStyle = "#22102f";
  ctx.lineWidth = 2.4;
  ctx.stroke();

  roundRectPath(ctx, 455, 43, 98, 64, 5);
  ctx.strokeStyle = "rgba(255, 244, 214, 0.65)";
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = "rgba(255, 245, 224, 0.85)";
  ctx.font = '700 10px "Martian Mono Variable", monospace';
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText("RANK LIMIT", 504, 49);

  ctx.fillStyle = "#fffaf0";
  ctx.font = '900 28px "Martian Mono Variable", monospace';
  ctx.textBaseline = "middle";
  ctx.fillText(card.rank, 504, 83, 92);

  // Outer bevel lip around transparent cutout
  roundRectPath(ctx, WIN.x - 5, WIN.y - 5, WIN.w + 10, WIN.h + 10, 12);
  const bevGrad = ctx.createLinearGradient(
    WIN.x,
    WIN.y,
    WIN.x + WIN.w,
    WIN.y + WIN.h,
  );
  bevGrad.addColorStop(0, "#4d3866");
  bevGrad.addColorStop(0.5, "#f8f4ed");
  bevGrad.addColorStop(1, "#2a1b3d");
  ctx.fillStyle = bevGrad;
  ctx.fill();

  roundRectPath(ctx, WIN.x - 2, WIN.y - 2, WIN.w + 4, WIN.h + 4, 9);
  ctx.strokeStyle = "#1d112b";
  ctx.lineWidth = 2.6;
  ctx.stroke();

  ctx.save();
  roundRectPath(ctx, WIN.x, WIN.y, WIN.w, WIN.h, 8);
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = "#000000";
  ctx.fill();
  ctx.restore();

  const bx = 38,
    by = 690,
    bw = 524,
    bh = 196;
  const boxGrad = ctx.createLinearGradient(bx, by, bx, by + bh);
  boxGrad.addColorStop(0, "#fcf8ee");
  boxGrad.addColorStop(1, "#efe6d4");
  roundRectPath(ctx, bx, by, bw, bh, 10);
  ctx.fillStyle = boxGrad;
  ctx.fill();
  ctx.strokeStyle = "#2b193d";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Subtle graph paper grid clipped inside lore box
  ctx.save();
  roundRectPath(ctx, bx + 4, by + 4, bw - 8, bh - 8, 7);
  ctx.clip();
  ctx.strokeStyle = "rgba(88, 70, 118, 0.075)";
  ctx.lineWidth = 1;
  for (let gx = bx; gx <= bx + bw; gx += 18) {
    ctx.beginPath();
    ctx.moveTo(gx, by);
    ctx.lineTo(gx, by + bh);
    ctx.stroke();
  }
  for (let gy = by; gy <= by + bh; gy += 18) {
    ctx.beginPath();
    ctx.moveTo(bx, gy);
    ctx.lineTo(bx + bw, gy);
    ctx.stroke();
  }
  ctx.restore();

  // Notched double-hairline inner frame
  chamferRectPath(ctx, bx + 8, by + 8, bw - 16, bh - 16, 7);
  ctx.strokeStyle = "rgba(74, 48, 96, 0.36)";
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Top micro-bar inside description box
  const stackStr = card.stack.toUpperCase();
  ctx.fillStyle = "#5c3f73";
  ctx.font = '700 11px "Martian Mono Variable", monospace';
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(`SPECIFIED SLOT · ${stackStr}`, bx + 20, by + 16);

  ctx.fillStyle = rc[0];
  ctx.textAlign = "right";
  ctx.fillText(`${card.rank} · DH-2001`, bx + bw - 20, by + 16);

  ctx.strokeStyle = "rgba(43, 25, 61, 0.24)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(bx + 20, by + 34);
  ctx.lineTo(bx + bw - 20, by + 34);
  ctx.stroke();

  // Wrapped effect description text
  ctx.fillStyle = "#221436";
  ctx.font = '600 18px "Mona Sans Variable", system-ui, sans-serif';
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  const lines = wrapText(ctx, card.effectCopy, bw - 44);
  lines.slice(0, 4).forEach((ln, idx) => {
    ctx.fillText(ln, bx + 22, by + 46 + idx * 24);
  });

  // Bottom tag pills + geometric cat-ear DH stamp
  let tx = bx + 20;
  const ty = by + bh - 40;
  ctx.font = '700 10.5px "Martian Mono Variable", monospace';
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  for (const tag of card.tags) {
    const tw = ctx.measureText(tag).width + 18;
    roundRectPath(ctx, tx, ty, tw, 23, 11.5);
    ctx.fillStyle = "rgba(46, 26, 64, 0.08)";
    ctx.fill();
    ctx.strokeStyle = "rgba(46, 26, 64, 0.32)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = "#2e1a40";
    ctx.fillText(tag, tx + 9, ty + 12);
    tx += tw + 8;
  }

  drawCatEarDH(
    ctx,
    bx + bw - 42,
    by + bh - 31,
    0.58,
    "#3a2154",
    "rgba(255, 250, 240, 0.92)",
  );

  fronts.set(card.id, canvas);
  return createImageBitmap(canvas, bitmapOptions);
}

export async function createGreedBackBitmap(card: ProjectCard) {
  const cached = backs.get(card.id);
  if (cached) return createImageBitmap(cached, bitmapOptions);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.clearRect(0, 0, W, H);

  const gold = "#f3d89c";
  const silver = "#e4ebf8";

  ctx.save();
  roundRectPath(ctx, 22, 22, W - 44, H - 44, 18);
  ctx.strokeStyle = "rgba(243, 216, 156, 0.92)";
  ctx.lineWidth = 4;
  ctx.stroke();

  chamferRectPath(ctx, 36, 36, W - 72, H - 72, 16);
  ctx.strokeStyle = "rgba(228, 235, 248, 0.72)";
  ctx.lineWidth = 2;
  ctx.stroke();

  chamferRectPath(ctx, 48, 48, W - 96, H - 96, 12);
  ctx.strokeStyle = "rgba(243, 216, 156, 0.55)";
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.restore();

  // Diagonal lattice diamonds in outer field
  ctx.save();
  chamferRectPath(ctx, 56, 56, W - 112, H - 112, 10);
  ctx.clip();
  ctx.strokeStyle = "rgba(243, 216, 156, 0.16)";
  ctx.lineWidth = 1.2;
  for (let i = -H; i < W + H; i += 44) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + H, H);
    ctx.moveTo(i + H, 0);
    ctx.lineTo(i, H);
    ctx.stroke();
  }
  ctx.restore();

  // Ornate notched corner arcs & medallions
  for (const [cx, cy, sx, sy] of [
    [48, 48, 1, 1],
    [W - 48, 48, -1, 1],
    [48, H - 48, 1, -1],
    [W - 48, H - 48, -1, -1],
  ]) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sx, sy);
    ctx.strokeStyle = gold;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, 68);
    ctx.quadraticCurveTo(8, 8, 68, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(22, 22, 8, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(18, 22, 52, 0.65)";
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = silver;
    ctx.beginPath();
    ctx.arc(22, 22, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Symmetrical top and inverted-bottom engraved micro-banners
  const drawBanner = (flip: boolean) => {
    ctx.save();
    ctx.translate(W / 2, flip ? H - 102 : 102);
    if (flip) ctx.rotate(Math.PI);
    roundRectPath(ctx, -162, -20, 324, 40, 20);
    ctx.fillStyle = "rgba(10, 14, 38, 0.68)";
    ctx.fill();
    ctx.strokeStyle = gold;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.fillStyle = "#fff2d0";
    ctx.font = '700 13px "Martian Mono Variable", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("SPECIFIED SLOT  ·  DH-2001", 0, 1);
    ctx.restore();
  };
  drawBanner(false);
  drawBanner(true);

  // Central compass rings + 4-point star + cat-ear DH-2001 medallion crest
  const cx = W / 2;
  const cy = H / 2;
  ctx.save();
  ctx.translate(cx, cy);

  // Outer compass rings
  ctx.fillStyle = "rgba(10, 14, 38, 0.42)";
  ctx.beginPath();
  ctx.arc(0, 0, 178, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = gold;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, 178, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = silver;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, 162, 0, Math.PI * 2);
  ctx.stroke();

  // Compass tick marks
  for (let i = 0; i < 36; i++) {
    const a = (i * Math.PI * 2) / 36;
    const major = i % 3 === 0;
    const r0 = major ? 148 : 155;
    const r1 = 162;
    ctx.strokeStyle = major ? gold : "rgba(228, 235, 248, 0.6)";
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
    ctx.stroke();
  }

  // Tall diamond frame behind medallion
  ctx.strokeStyle = gold;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, -238);
  ctx.lineTo(132, 0);
  ctx.lineTo(0, 238);
  ctx.lineTo(-132, 0);
  ctx.closePath();
  ctx.stroke();

  // 4-point star flare
  ctx.fillStyle = "rgba(243, 216, 156, 0.88)";
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? 128 : 26;
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();

  // Inner seal circle
  ctx.fillStyle = "rgba(12, 16, 44, 0.86)";
  ctx.beginPath();
  ctx.arc(0, 0, 74, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = gold;
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // Cat-ear DH monogram in center
  drawCatEarDH(ctx, 0, -4, 1.55, gold, "rgba(20, 24, 58, 0.92)");

  ctx.fillStyle = silver;
  ctx.font = '700 12px "Martian Mono Variable", monospace';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`NO. ${card.slotNo}`, 0, 46);
  ctx.restore();

  backs.set(card.id, canvas);
  return createImageBitmap(canvas, bitmapOptions);
}
