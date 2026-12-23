// The pencil drawings of the app and the extension. Black with alpha: the app uses them as masks,
// so one drawing serves the light theme (graphite) and the dark one (chalk).
import { mouth, Pencil, pipe, round, spine, type P } from "./pencil";

type Ctx = CanvasRenderingContext2D;
const LANES = [-45, -15, 15, 45];

/** A box seen from its corner: `x`, `y` is the bottom of its front edge. */
function box(pc: Pencil, x: number, y: number, w1: number, w2: number, h: number, slope = 0.2) {
  const l: P = [x - w1, y - w1 * slope];
  const r: P = [x + w2, y - w2 * slope];
  const up = ([a, b]: P, k = 1): P => [a, b - h * k];
  const back: P = [x - w1 + w2, y - h - (w1 + w2) * slope];
  pc.erase([l, [x, y], r, up(r), back, up(l)]);
  return { left: [l, [x, y], up([x, y]), up(l)] as P[], right: [[x, y], r, up(r), up([x, y])] as P[], top: [up(l), up([x, y]), up(r), back] as P[] };
}

const mix = (a: P, b: P, k: number): P => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
function grass(pc: Pencil, x: number, y: number, s: number) {
  for (let i = 0; i < 5; i++) {
    const [dx, lean] = [(i - 2) * s * 0.28, (i - 2) * s * 0.2 + pc.j(s * 0.12)];
    pc.line([[x + dx, y], [x + dx + lean * 0.4, y - s * 0.55], [x + dx + lean, y - s * (0.8 + pc.r() * 0.5)]], { a: 0.7, w: 1, passes: 1, waver: 0.2, over: 0 });
  }
  pc.line([[x - s * 0.8, y + 1], [x + s * 0.9, y + 1]], { a: 0.35, w: 0.9, passes: 1 });
}

/** The border of a card, cut into nine by CSS. A border can't be a mask, so there is one per theme. */
const frame = (colour: string, a: number) => ({
  w: 360,
  h: 360,
  colour,
  dir: ["src/assets", "extension/art"],
  draw(c: Ctx) {
    const pc = new Pencil(c, 3);
    const [m, n, k] = [180, 357.5, 2.5];
    pc.line(round([[m, k], [n, k], [n, n], [k, n], [k, k], [m, k]], 15), { a, w: 1.3, waver: 0.45, over: 0 });
  },
});
export const frameInk = frame("#26221e", 0.95);
export const frameChalk = frame("#d9d2c5", 0.6);

/** Four pipes side by side, from top to bottom; `h` is long enough for the tallest window. */
const pipes = (w: number, h: number, seed: number) => ({
  w,
  h,
  draw(c: Ctx) {
    const pc = new Pencil(c, seed);
    const s = spine([[w / 2, -20], [w / 2, h + 20]]);
    for (const d of LANES) pipe(pc, s, { d, r: 11.5, ring: 112, first: 34 + pc.r() * 60 });
  },
});
export const pipesTall = { ...pipes(124, 900, 12), dir: ["src/assets"] };
export const pipesPopup = { ...pipes(124, 620, 14), dir: ["extension/art"], scale: 1.5 };

/** The empty list: the pipes end above a crate with nothing in it. */
export const crate = {
  w: 420,
  h: 250,
  draw(c: Ctx) {
    const pc = new Pencil(c, 31);
    const mid = 210;
    for (let i = 0; i < 46; i++) {
      const t = pc.r();
      const [x, y] = [pc.r() * 400, 178 + t * 60];
      pc.line([[x, y], [x + 5 + t * 14, y + pc.j(1)]], { a: 0.25 + t * 0.25, w: 0.9, passes: 1, over: 0 });
    }
    grass(pc, 62, 214, 13);
    grass(pc, 352, 200, 11);
    const [x, y, k, h, s] = [mid, 240, 96, 84, 0.24];
    pc.hatch([[x + 10, y + 2], [x + k, y - k * s], [x + k + 80, y - 14], [x + 70, y + 8]], { angle: 0.04, gap: 3.4, a: 0.45, w: 0.9, fade: 0.3 });
    const b = box(pc, x, y, k, k, h, s);
    const [tl, tf, tr, tb] = b.top;
    pc.tone(b.top, 0.16);
    pc.hatch([tl, tb, [tb[0], tb[1] + 36], tf], { angle: 1.5, gap: 4, a: 0.45 });
    pc.hatch([tb, tr, tf, [tb[0], tb[1] + 36]], { angle: 1.5, gap: 7, a: 0.3 });
    pc.line([tl, tb, tr], { a: 0.9, w: 1.4 });
    pc.line([tb, [tb[0], tb[1] + 40]], { a: 0.7, w: 1.1 });
    pc.hatch(b.right, { angle: 1.2, gap: 5, a: 0.34, w: 0.9 });
    const mix = (p: P, q: P, t: number): P => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    for (const f of [b.left, b.right]) {
      for (const v of [0.34, 0.67]) pc.line([mix(f[0], f[3], v), mix(f[1], f[2], v)], { a: 0.75, w: 1.1 });
      for (const u of [0.08, 0.92]) pc.line([mix(f[0], f[1], u), mix(f[3], f[2], u)], { a: 0.6, w: 1 });
      pc.shape(f, { a: 0.95, w: 1.5, over: 3 });
    }
    // the pipes, with their open ends over the crate
    const lanes = spine([[mid, -20], [mid, 62]]);
    for (const d of LANES) {
      pipe(pc, lanes, { d, r: 11.5, ring: 400, first: 46 });
      mouth(pc, mid - d, 62, 11.5);
    }
  },
};
