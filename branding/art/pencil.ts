/**
 * A pencil for canvas: every drawing on the site is made with it. `art/render.mjs` draws the still
 * scenes into image files, `components/Lanes.tsx` draws the pipes in the browser, to fit the page.
 *
 * It draws in black with some transparency. The caller turns that into graphite or chalk
 * (`tint`) and rubs the paper's grain into it (`grain`).
 */
export type P = [number, number];
type Ctx = CanvasRenderingContext2D;

/** The same drawing every time: a seeded random number generator (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Points every `step` along a polyline. */
export function resample(pts: P[], step: number): P[] {
  const out: P[] = [pts[0]];
  let left = step;
  for (let i = 1; i < pts.length; i++) {
    let [ax, ay] = pts[i - 1];
    const [bx, by] = pts[i];
    let len = Math.hypot(bx - ax, by - ay);
    while (len >= left) {
      const k = left / len;
      ax += (bx - ax) * k;
      ay += (by - ay) * k;
      out.push([ax, ay]);
      len -= left;
      left = step;
    }
    left -= len;
  }
  const end = pts[pts.length - 1];
  const last = out[out.length - 1];
  if (Math.hypot(end[0] - last[0], end[1] - last[1]) > step * 0.3) out.push(end);
  return out;
}

/** A polyline with its corners rounded to at most radius `r`. */
export function round(pts: P[], r: number): P[] {
  const out: P[] = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const [p, c, n] = [pts[i - 1], pts[i], pts[i + 1]];
    const a = Math.hypot(p[0] - c[0], p[1] - c[1]);
    const b = Math.hypot(n[0] - c[0], n[1] - c[1]);
    const u: P = [(p[0] - c[0]) / a, (p[1] - c[1]) / a];
    const v: P = [(n[0] - c[0]) / b, (n[1] - c[1]) / b];
    const half = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1]))) / 2;
    if (half > 1.55) {
      out.push(c);
      continue;
    }
    const cut = Math.min(r / Math.tan(half), a / 2, b / 2);
    const rr = cut * Math.tan(half);
    const m: P = [u[0] + v[0], u[1] + v[1]];
    const ml = Math.hypot(...m);
    const d = rr / Math.sin(half);
    const o: P = [c[0] + (m[0] / ml) * d, c[1] + (m[1] / ml) * d];
    const from = Math.atan2(c[1] + u[1] * cut - o[1], c[0] + u[0] * cut - o[0]);
    let turn = Math.atan2(c[1] + v[1] * cut - o[1], c[0] + v[0] * cut - o[0]) - from;
    if (turn > Math.PI) turn -= 2 * Math.PI;
    if (turn < -Math.PI) turn += 2 * Math.PI;
    const steps = Math.max(4, Math.ceil((Math.abs(turn) * rr) / 5));
    for (let k = 0; k <= steps; k++) out.push([o[0] + rr * Math.cos(from + (turn * k) / steps), o[1] + rr * Math.sin(from + (turn * k) / steps)]);
  }
  out.push(pts[pts.length - 1]);
  return out;
}

export class Pencil {
  r: () => number;
  constructor(
    public c: Ctx,
    seed = 1,
  ) {
    this.r = rng(seed);
    c.lineCap = "round";
    c.lineJoin = "round";
  }

  /** -1 to 1 */
  j(k = 1) {
    return (this.r() * 2 - 1) * k;
  }

  /** One pencil line: it wavers, its weight changes under the hand, and it is gone over twice. */
  line(pts: P[], { w = 1.3, a = 0.8, waver = 0.7, passes = 2, over = 2 }: { w?: number; a?: number; waver?: number; passes?: number; over?: number } = {}) {
    const c = this.c;
    const s = resample(pts, 7);
    if (s.length < 2) return;
    for (let k = 0; k < passes; k++) {
      let [dx, dy] = [this.j(waver), this.j(waver)];
      let press = 0.75 + this.r() * 0.25;
      const q: P[] = s.map(([x, y]) => {
        dx = dx * 0.86 + this.j(waver * 0.36);
        dy = dy * 0.86 + this.j(waver * 0.36);
        return [x + dx, y + dy];
      });
      if (over) {
        const n = q.length - 1;
        const [o1, o2] = [this.r() * over, this.r() * over];
        const l1 = Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]) || 1;
        const l2 = Math.hypot(q[n][0] - q[n - 1][0], q[n][1] - q[n - 1][1]) || 1;
        q[0] = [q[0][0] + ((q[0][0] - q[1][0]) / l1) * o1, q[0][1] + ((q[0][1] - q[1][1]) / l1) * o1];
        q[n] = [q[n][0] + ((q[n][0] - q[n - 1][0]) / l2) * o2, q[n][1] + ((q[n][1] - q[n - 1][1]) / l2) * o2];
      }
      // in short runs, so the pressure can change along the way
      for (let i = 0; i < q.length - 1; i += 4) {
        press = Math.max(0.45, Math.min(1, press + this.j(0.16)));
        c.globalAlpha = a * press * (k ? 0.6 : 1);
        c.lineWidth = w * (0.75 + press * 0.4) * (k ? 0.8 : 1);
        c.beginPath();
        c.moveTo(q[i][0], q[i][1]);
        for (let m = i + 1; m <= Math.min(i + 4, q.length - 1); m++) c.lineTo(q[m][0], q[m][1]);
        c.stroke();
      }
    }
    c.globalAlpha = 1;
  }

  shape(pts: P[], o: Parameters<Pencil["line"]>[1] = {}) {
    for (let i = 0; i < pts.length; i++) this.line([pts[i], pts[(i + 1) % pts.length]], o);
  }

  path(pts: P[]) {
    this.c.beginPath();
    pts.forEach(([x, y], i) => (i ? this.c.lineTo(x, y) : this.c.moveTo(x, y)));
    this.c.closePath();
  }

  /** Rubs out what is behind a shape, so things can stand in front of each other. */
  erase(pts: P[]) {
    this.c.save();
    this.c.globalCompositeOperation = "destination-out";
    this.path(pts);
    this.c.fill();
    this.c.restore();
  }

  /** A flat, soft tone. */
  tone(pts: P[], a = 0.12) {
    this.c.save();
    this.c.globalAlpha = a;
    this.path(pts);
    this.c.fill();
    this.c.restore();
  }

  /** Parallel strokes inside a shape. */
  hatch(pts: P[], { angle = -0.9, gap = 6, a = 0.35, w = 1, fade = 0 }: { angle?: number; gap?: number; a?: number; w?: number; fade?: number } = {}) {
    const c = this.c;
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const [cx, cy] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
    const R = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2 + 4;
    const [ux, uy] = [Math.cos(angle), Math.sin(angle)];
    c.save();
    this.path(pts);
    c.clip();
    for (let d = -R; d < R; d += gap * (0.7 + this.r() * 0.6)) {
      const [ox, oy] = [cx - uy * d, cy + ux * d];
      const [l1, l2] = [R * (1 - this.r() * fade), R * (1 - this.r() * fade)];
      this.line([[ox - ux * l1, oy - uy * l1], [ox + ux * l2, oy + uy * l2]], { w, a: a * (0.7 + this.r() * 0.5), waver: 0.5, passes: 1, over: 0 });
    }
    c.restore();
  }
}

/** Where a pipe is at each point: its middle, the way it runs, and its size there. */
export interface Spine {
  p: P[];
  /** unit normals */
  n: P[];
  /** 1 is full size; less is farther away */
  k: number[];
  /** the length up to each point */
  at: number[];
}

/** `scale` gives the size at a length along the way. */
export function spine(pts: P[], scale: (at: number) => number = () => 1, step = 6): Spine {
  const p = resample(pts, step);
  const n: P[] = p.map((_, i) => {
    const [a, b] = [p[Math.max(0, i - 1)], p[Math.min(p.length - 1, i + 1)]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
  });
  const at = [0];
  for (let i = 1; i < p.length; i++) at.push(at[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  return { p, n, k: at.map(scale), at };
}

/** A stretch of a spine, as a spine of its own. */
export const cut = (s: Spine, from: number, to: number): Spine => ({ p: s.p.slice(from, to), n: s.n.slice(from, to), k: s.k.slice(from, to), at: s.at.slice(from, to).map((v) => v - s.at[from]) });

/** The line that runs `d` beside the middle. */
export const beside = (s: Spine, d: number, from = 0, to = s.p.length): P[] => s.p.slice(from, to).map(([x, y], i) => [x + s.n[i + from][0] * d * s.k[i + from], y + s.n[i + from][1] * d * s.k[i + from]]);

/**
 * One glass pipe: two walls, a shaded side, and rings where its pieces join.
 * `d` moves it sideways, so several share one spine and run as lanes.
 */
export function pipe(pc: Pencil, s: Spine, { d = 0, r = 12, ring = 118, first = 40, a = 0.85, w = 1.5 }: { d?: number; r?: number; ring?: number; first?: number; a?: number; w?: number } = {}) {
  const c = pc.c;
  const band = (d1: number, d2: number, i = 0, m = s.p.length): P[] => [...beside(s, d1, i, m), ...beside(s, d2, i, m).reverse()];
  pc.erase(band(d - r, d + r));
  // shade in short pieces, so that a long pipe isn't one flat tone
  for (let i = 0; i < s.p.length - 1; i += 9) {
    const m = Math.min(s.p.length, i + 10);
    pc.tone(band(d - r, d - r * 0.42, i, m), 0.13 + pc.r() * 0.07);
    pc.tone(band(d + r * 0.72, d + r, i, m), 0.07 + pc.r() * 0.05);
  }
  pc.line(beside(s, d - r), { a, w });
  pc.line(beside(s, d + r), { a: a * 0.95, w });
  pc.line(beside(s, d - r * 0.62), { a: a * 0.28, w: 0.9, passes: 1 });

  let next = first;
  for (let i = 1; i < s.p.length - 2; i++) {
    if (s.at[i] < next) continue;
    const k = s.k[i];
    next = s.at[i] + ring * k * (0.86 + pc.r() * 0.28);
    const [nx, ny] = s.n[i];
    const [tx, ty] = [ny, -nx]; // the way the pipe runs
    const arc = (along: number, bulge: number, over = 1.16): P[] =>
      Array.from({ length: 9 }, (_, q) => {
        const u = -1 + q / 4;
        const e = Math.sqrt(1 - u * u) * bulge;
        return [s.p[i][0] + (nx * (d + u * r * over) + tx * (along + e)) * k, s.p[i][1] + (ny * (d + u * r * over) + ty * (along + e)) * k];
      });
    const [a1, a2] = [arc(0, r * 0.34), arc(r * 0.5, r * 0.34)];
    const shape = [...a1, ...[...a2].reverse()];
    pc.erase(shape);
    pc.tone(shape, 0.24);
    pc.hatch(shape, { angle: Math.atan2(ty, tx), gap: 3.2 * Math.max(0.5, k), a: 0.4, w: 0.8 });
    pc.line(a1, { a, w: w * 0.95 * Math.max(0.6, k), waver: 0.4 });
    pc.line(a2, { a, w: w * 0.95 * Math.max(0.6, k), waver: 0.4 });
    pc.line([a1[0], a2[0]], { a, w: 1.1, waver: 0.2, passes: 1 });
    pc.line([a1[8], a2[8]], { a, w: 1.1, waver: 0.2, passes: 1 });
  }
  c.globalAlpha = 1;
}

/** The open end of a pipe, seen a little from the front. */
export function mouth(pc: Pencil, x: number, y: number, r: number) {
  const oval = (rx: number, ry: number): P[] => Array.from({ length: 25 }, (_, i) => [x + Math.cos((i / 24) * 6.283) * rx, y + Math.sin((i / 24) * 6.283) * ry]);
  pc.erase(oval(r * 1.22, r * 0.5));
  pc.tone(oval(r, r * 0.36), 0.5);
  pc.line(oval(r * 1.22, r * 0.5), { a: 0.9, w: 1.4, waver: 0.3 });
  pc.line(oval(r * 0.95, r * 0.34), { a: 0.7, w: 1, waver: 0.3, passes: 1 });
}

/** Where a pipe was torn off, pointing down: a jagged edge, cracks, and splinters below. */
export function broken(pc: Pencil, x: number, y: number, r: number) {
  const teeth: P[] = [-1.05, -0.62, -0.3, 0.08, 0.42, 0.7, 1.05].map((u, i) => [x + u * r, y + (i % 2 ? 13 : -7) + pc.j(5)]);
  pc.erase([...teeth, [x + r * 1.5, y + 40], [x - r * 1.5, y + 40]]);
  pc.line(teeth, { a: 0.95, w: 1.7, waver: 0.3 });
  pc.line(teeth.map(([a, b]) => [a, b - 5]), { a: 0.4, w: 1, passes: 1 });
  for (const u of [-0.4, 0.5]) pc.line([[x + u * r, y - 4], [x + u * r + pc.j(5), y - 18], [x + u * r + pc.j(7), y - 34]], { a: 0.6, w: 1 });
  for (let i = 0; i < 9; i++) {
    const [px, py, q] = [x + pc.j(r * 2.6), y + 26 + pc.r() * 62, 2.5 + pc.r() * 5];
    pc.shape([[px, py], [px + q, py + q * 0.5], [px + q * 0.3, py + q * 1.3]], { a: 0.75, w: 1.1, waver: 0.2, over: 0, passes: 1 });
  }
}

/** Turns what is drawn into one colour. */
export function tint(c: Ctx, colour: string, x: number, y: number, w: number, h: number) {
  c.save();
  c.globalCompositeOperation = "source-atop";
  c.fillStyle = colour;
  c.fillRect(x, y, w, h);
  c.restore();
}

/** A square of paper: how much of the pencil each spot refuses. Repeats without a seam. */
export function paper(make: (w: number, h: number) => HTMLCanvasElement, size = 256): HTMLCanvasElement {
  const el = make(size, size);
  const c = el.getContext("2d")!;
  const img = c.createImageData(size, size);
  const r = rng(77);
  const layer = (cell: number) => {
    const n = size / cell;
    const g = Float32Array.from({ length: n * n }, () => r());
    return (x: number, y: number) => {
      const [fx, fy] = [x / cell, y / cell];
      const [x0, y0] = [Math.floor(fx), Math.floor(fy)];
      const [u, v] = [fx - x0, fy - y0];
      const q = (i: number, j: number) => g[(j % n) * n + (i % n)];
      return (q(x0, y0) * (1 - u) + q(x0 + 1, y0) * u) * (1 - v) + (q(x0, y0 + 1) * (1 - u) + q(x0 + 1, y0 + 1) * u) * v;
    };
  };
  const [fine, mid, wide] = [layer(1), layer(2), layer(16)];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const v = fine(x, y) * 0.5 + mid(x, y) * 0.38 + wide(x, y) * 0.12;
      img.data[(y * size + x) * 4 + 3] = Math.max(0, Math.min(1, (v - 0.44) * 2.9)) * 205;
    }
  c.putImageData(img, 0, 0);
  return el;
}

export function grain(c: Ctx, tile: HTMLCanvasElement, w: number, h: number) {
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = "destination-out";
  c.fillStyle = c.createPattern(tile, "repeat")!;
  c.fillRect(0, 0, w, h);
  c.restore();
}
