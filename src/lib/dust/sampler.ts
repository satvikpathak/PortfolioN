/* Ported from Northstar's landing-page particle engine (Satvik Pathak's own project), for the footer wordmark.
   Changed: coordinates are relative to an origin (the dust canvas), not the viewport; uppercase is applied; and each
   line is drawn at the width the browser gives its text (the canvas font has no percentage font-stretch, so a
   condensed display face is drawn at its nearest keyword width and scaled to match); the letters can be filled with a
   vertical gradient across the element's box (the silver), like CSS background-clip: text. */
/**
 * Text -> particle targets.
 *
 * The wordmark is real DOM text (an <h1> with one block <span> per line). To turn it into particles we redraw the
 * same lines, with the same computed font, size, tracking and baseline, onto an offscreen canvas at device
 * resolution, then walk that bitmap on a grid. Every grid cell with enough ink becomes one particle whose home
 * ("target") is the cell centre. The cell size (stride) grows until the particle count fits the budget.
 *
 * The bitmap itself is kept too: at rest the renderer draws it as one crisp textured quad, and only particles that
 * have been knocked off their home pixel are drawn as grains (see renderer.ts).
 */

export interface TextRaster {
  /** Device-pixel bitmap; only the alpha channel is used. */
  canvas: HTMLCanvasElement;
  /** Top-left of the bitmap in CSS px, viewport coordinates. */
  left: number;
  top: number;
  /** Bitmap size in device px. */
  width: number;
  height: number;
  dpr: number;
}

export interface Targets {
  count: number;
  /** Home position of each particle, CSS px, viewport coordinates. */
  x: Float32Array;
  y: Float32Array;
  /** Ink coverage 0..1 of the particle's cell (anti-aliased edges are < 1). */
  cov: Float32Array;
  /** Index of the particle's cell in the gridW x gridH mask. */
  cell: Uint32Array;
  gridW: number;
  gridH: number;
  /** Cell size in device px. */
  stride: number;
}

/** Bounding box of the ink in CSS px. */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const PAD = 4; // CSS px of padding around the text so anti-aliased edges are not clipped

/**
 * Rasterise the visible lines of `el`. Each direct child element is one line (display: block), drawn left-aligned
 * at its own box. Text is drawn white; callers tint it.
 */
export function rasterizeText(el: HTMLElement, dpr: number, origin: { left: number; top: number } = { left: 0, top: 0 }, stops?: readonly (readonly [number, string])[]): TextRaster {
  const lines = Array.from(el.children) as HTMLElement[];
  const shift = (r: DOMRect) => new DOMRect(r.left - origin.left, r.top - origin.top, r.width, r.height);
  const rects = lines.map((l) => shift(l.getBoundingClientRect()));
  const outer = shift(el.getBoundingClientRect());
  const left = Math.floor(Math.min(outer.left, ...rects.map((r) => r.left)) - PAD);
  const top = Math.floor(Math.min(outer.top, ...rects.map((r) => r.top)) - PAD);
  const right = Math.ceil(Math.max(outer.right, ...rects.map((r) => r.right)) + PAD);
  const bottom = Math.ceil(Math.max(outer.bottom, ...rects.map((r) => r.bottom)) + PAD);

  const width = Math.max(1, Math.round((right - left) * dpr));
  const height = Math.max(1, Math.round((bottom - top) * dpr));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("2D canvas unavailable");

  ctx.scale(dpr, dpr);
  if (stops?.length) {
    const g = ctx.createLinearGradient(0, outer.top - top, 0, outer.bottom - top);
    for (const [at, c] of stops) g.addColorStop(at, c);
    ctx.fillStyle = g;
  } else ctx.fillStyle = "#fff";
  ctx.textBaseline = "alphabetic";

  lines.forEach((line, i) => {
    const cs = getComputedStyle(line);
    const size = parseFloat(cs.fontSize);
    ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    // Canvas letterSpacing is supported in current Chromium, Firefox and Safari; older engines ignore it.
    (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = cs.letterSpacing === "normal" ? "0px" : cs.letterSpacing;
    const lh = cs.lineHeight === "normal" ? size * 1.2 : parseFloat(cs.lineHeight);
    const text = cs.textTransform === "uppercase" ? (line.textContent ?? "").toUpperCase() : (line.textContent ?? "");
    const c2 = ctx as unknown as { fontStretch?: string };
    const stretch = parseFloat(cs.fontStretch);
    if ("fontStretch" in c2 && Number.isFinite(stretch)) {
      const steps: [number, string][] = [[50, "ultra-condensed"], [62.5, "extra-condensed"], [75, "condensed"], [87.5, "semi-condensed"], [100, "normal"], [112.5, "semi-expanded"], [125, "expanded"]];
      c2.fontStretch = steps.reduce((a, b) => (Math.abs(b[0] - stretch) < Math.abs(a[0] - stretch) ? b : a))[1];
    }
    const m = ctx.measureText(text);
    const ascent = m.fontBoundingBoxAscent ?? size * 0.95;
    const descent = m.fontBoundingBoxDescent ?? size * 0.25;
    // CSS half-leading model: the content area (ascent + descent) is centred in the line box.
    const baseline = rects[i].top + (lh - (ascent + descent)) / 2 + ascent;
    // the text's own box (the line may be a wider block): the drawn letters are scaled to exactly its width
    const range = document.createRange();
    range.selectNodeContents(line);
    const tr = range.getBoundingClientRect();
    const sx = m.width > 0 && tr.width > 0 ? tr.width / m.width : 1;
    const x0 = tr.width > 0 ? tr.left - origin.left : rects[i].left;
    ctx.save();
    ctx.translate(x0 - left, 0);
    ctx.scale(sx, 1);
    ctx.fillText(text, 0, baseline - top);
    ctx.restore();
  });

  return { canvas, left, top, width, height, dpr };
}

/** Sample the raster on a grid sized so the particle count stays within `budget`. */
export function sampleTargets(r: TextRaster, budget: number): Targets {
  const ctx = r.canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("2D canvas unavailable");
  const data = ctx.getImageData(0, 0, r.width, r.height).data;

  let inked = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 24) inked++;
  const stride = Math.max(1, Math.ceil(Math.sqrt(inked / Math.max(1, budget))));

  const gridW = Math.ceil(r.width / stride);
  const gridH = Math.ceil(r.height / stride);
  const xs: number[] = [];
  const ys: number[] = [];
  const cs: number[] = [];
  const cells: number[] = [];
  const area = stride * stride;
  for (let gy = 0; gy < gridH; gy++) {
    for (let gx = 0; gx < gridW; gx++) {
      let sum = 0;
      const x0 = gx * stride;
      const y0 = gy * stride;
      for (let y = y0; y < Math.min(y0 + stride, r.height); y++) {
        let o = (y * r.width + x0) * 4 + 3;
        for (let x = x0; x < Math.min(x0 + stride, r.width); x++, o += 4) sum += data[o];
      }
      const cov = sum / (area * 255);
      if (cov < 0.06) continue;
      xs.push(r.left + (x0 + stride / 2) / r.dpr);
      ys.push(r.top + (y0 + stride / 2) / r.dpr);
      cs.push(Math.min(1, cov));
      cells.push(gy * gridW + gx);
    }
  }
  return {
    count: xs.length,
    x: Float32Array.from(xs),
    y: Float32Array.from(ys),
    cov: Float32Array.from(cs),
    cell: Uint32Array.from(cells),
    gridW,
    gridH,
    stride,
  };
}

export function boundsOf(t: Pick<Targets, "x" | "y" | "count">): Box {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (let i = 0; i < t.count; i++) {
    if (t.x[i] < left) left = t.x[i];
    if (t.x[i] > right) right = t.x[i];
    if (t.y[i] < top) top = t.y[i];
    if (t.y[i] > bottom) bottom = t.y[i];
  }
  return { left, top, right, bottom };
}
